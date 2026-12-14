const fs = require("fs");
const os = require("os");
const path = require("path");
const { execFile } = require("child_process");
const { promisify } = require("util");

const execFileAsync = promisify(execFile);
const MAX_STICKER_BYTES = 1024 * 1024; // 1MB safety cap

function isValidWebpBuffer(buf) {
  return Boolean(
    buf &&
      Buffer.isBuffer(buf) &&
      buf.length >= 16 &&
      buf.subarray(0, 4).toString("ascii") === "RIFF" &&
      buf.subarray(8, 12).toString("ascii") === "WEBP"
  );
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

    await execFileAsync("ffmpeg", ffmpegArgs, { timeout: 30000 });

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
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
}

module.exports = {
  buildStickerBuffer,
  isValidWebpBuffer,
};
