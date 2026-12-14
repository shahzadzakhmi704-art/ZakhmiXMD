const fs = require("fs");
const os = require("os");
const path = require("path");
const { execFile } = require("child_process");
const { promisify } = require("util");

const execFileAsync = promisify(execFile);
const MAX_STICKER_BYTES = 1024 * 1024; // 1MB safety cap
const MAX_SOUND_BYTES = 950 * 1024; // ~950KB safety cap for sound sticker
const MAX_SOUND_SECONDS = 28; // Under 30s limit

function isValidWebpBuffer(buf) {
  return Boolean(
    buf &&
      Buffer.isBuffer(buf) &&
      buf.length >= 16 &&
      buf.subarray(0, 4).toString("ascii") === "RIFF" &&
      buf.subarray(8, 12).toString("ascii") === "WEBP"
  );
}

async function runFfmpeg(args, timeoutMs = 40000) {
  await execFileAsync("ffmpeg", args, { timeout: timeoutMs });
}

async function renderWebpToFile(inPath, outPath, isAnimated) {
  const ffmpegArgs = isAnimated
    ? [
        "-y",
        "-i",
        inPath,
        "-t",
        "5",
        "-vf",
        "fps=12,scale=512:512:force_original_aspect_ratio=decrease,pad=512:512:(ow-iw)/2:(oh-ih)/2:color=0x00000000",
        "-vcodec",
        "libwebp",
        "-lossless",
        "0",
        "-compression_level",
        "4",
        "-q:v",
        "70",
        "-loop",
        "0",
        "-preset",
        "default",
        "-an",
        "-vsync",
        "0",
        outPath,
      ]
    : [
        "-y",
        "-i",
        inPath,
        "-vf",
        "scale=512:512:force_original_aspect_ratio=decrease,pad=512:512:(ow-iw)/2:(oh-ih)/2:color=0x00000000",
        "-vcodec",
        "libwebp",
        "-lossless",
        "0",
        "-compression_level",
        "4",
        "-q:v",
        "80",
        "-loop",
        "0",
        "-preset",
        "default",
        "-an",
        "-vsync",
        "0",
        outPath,
      ];

  await runFfmpeg(ffmpegArgs, 35000);

  if (!fs.existsSync(outPath)) {
    throw new Error("FFmpeg did not generate output.webp.");
  }

  const outBuf = fs.readFileSync(outPath);
  if (!isValidWebpBuffer(outBuf)) {
    throw new Error("Generated file is not a valid WebP image.");
  }
  if (outBuf.length > MAX_STICKER_BYTES) {
    throw new Error("Generated sticker exceeds maximum size limit.");
  }

  return outBuf;
}

async function extractSoundBuffer(inPath, outOggPath) {
  await runFfmpeg(
    [
      "-y",
      "-i",
      inPath,
      "-t",
      String(MAX_SOUND_SECONDS),
      "-vn",
      "-ac",
      "1",
      "-ar",
      "48000",
      "-c:a",
      "libopus",
      "-b:a",
      "32k",
      "-avoid_negative_ts",
      "make_zero",
      outOggPath,
    ],
    40000
  );

  if (!fs.existsSync(outOggPath)) return null;
  let buf = fs.readFileSync(outOggPath);
  if (!buf || buf.byteLength < 256) return null;

  if (buf.byteLength > MAX_SOUND_BYTES) {
    const lowPath = `${outOggPath}.low.ogg`;
    await runFfmpeg(
      [
        "-y",
        "-i",
        inPath,
        "-t",
        "20",
        "-vn",
        "-ac",
        "1",
        "-ar",
        "24000",
        "-c:a",
        "libopus",
        "-b:a",
        "20k",
        "-avoid_negative_ts",
        "make_zero",
        lowPath,
      ],
      40000
    );
    if (fs.existsSync(lowPath)) {
      buf = fs.readFileSync(lowPath);
    }
  }

  if (!buf || buf.byteLength > MAX_SOUND_BYTES) return null;
  return {
    buffer: buf,
    mimetype: "audio/ogg; codecs=opus",
  };
}

async function buildStickerBuffer(inputBuffer, mediaKind = "image") {
  if (!inputBuffer || !Buffer.isBuffer(inputBuffer) || inputBuffer.length < 32) {
    throw new Error("Media buffer is empty or invalid.");
  }

  if (isValidWebpBuffer(inputBuffer) && inputBuffer.length <= MAX_STICKER_BYTES) {
    return inputBuffer;
  }

  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "sticker-"));
  const isAnimated = mediaKind === "video" || mediaKind === "gif";
  const inPath = path.join(tmpDir, isAnimated ? "input.mp4" : "input.img");
  const outPath = path.join(tmpDir, "output.webp");

  try {
    fs.writeFileSync(inPath, inputBuffer);
    return await renderWebpToFile(inPath, outPath, isAnimated);
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
}

async function buildSoundStickerPack(inputBuffer, mediaKind = "video", wantSound = true) {
  if (!inputBuffer || !Buffer.isBuffer(inputBuffer) || inputBuffer.length < 32) {
    throw new Error("Media buffer is empty or invalid.");
  }

  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "sound-sticker-"));
  const ext = mediaKind === "video" || mediaKind === "gif" ? ".mp4" : mediaKind === "audio" ? ".mp3" : ".img";
  const inPath = path.join(tmpDir, `input${ext}`);
  const outWebp = path.join(tmpDir, "output.webp");
  const outOgg = path.join(tmpDir, "sound.ogg");

  try {
    fs.writeFileSync(inPath, inputBuffer);

    let stickerBuffer;
    if (mediaKind === "audio") {
      await runFfmpeg(
        [
          "-y",
          "-f",
          "lavfi",
          "-i",
          "color=c=#0f172a:s=512x512:d=1",
          "-vcodec",
          "libwebp",
          "-q:v",
          "75",
          outWebp,
        ],
        25000
      );
      stickerBuffer = fs.readFileSync(outWebp);
    } else if (isValidWebpBuffer(inputBuffer) && inputBuffer.length <= MAX_STICKER_BYTES) {
      stickerBuffer = inputBuffer;
    } else {
      stickerBuffer = await renderWebpToFile(
        inPath,
        outWebp,
        mediaKind === "video" || mediaKind === "gif"
      );
    }

    let soundInfo = null;
    if (wantSound) {
      try {
        soundInfo = await extractSoundBuffer(inPath, outOgg);
      } catch {
        soundInfo = null;
      }
    }

    return {
      stickerBuffer,
      soundBuffer: soundInfo?.buffer || null,
      soundMimetype: soundInfo?.mimetype || "audio/ogg; codecs=opus",
    };
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
}

module.exports = {
  buildStickerBuffer,
  buildSoundStickerPack,
  isValidWebpBuffer,
};
