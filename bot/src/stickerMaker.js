const fs = require("fs");
const os = require("os");
const path = require("path");
const { execFile } = require("child_process");
const { promisify } = require("util");

const execFileAsync = promisify(execFile);
const STICKER_TEMP_ROOT = path.join(os.tmpdir(), "shahzad-007-stickers");
fs.mkdirSync(STICKER_TEMP_ROOT, { recursive: true });

function isValidWebp(buf) {
  return Boolean(
    buf &&
      Buffer.isBuffer(buf) &&
      buf.length >= 24 &&
      buf.subarray(0, 4).toString("ascii") === "RIFF" &&
      buf.subarray(8, 12).toString("ascii") === "WEBP"
  );
}

async function buildStickerBuffer(mediaBuffer, mediaKind = "image") {
  if (!mediaBuffer || !Buffer.isBuffer(mediaBuffer) || mediaBuffer.length < 32) {
    throw new Error("Empty or invalid media buffer");
  }

  const id = `${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
  const inExt = mediaKind === "video" ? "mp4" : "jpg";
  const inPath = path.join(STICKER_TEMP_ROOT, `in_${id}.${inExt}`);
  const outPath = path.join(STICKER_TEMP_ROOT, `out_${id}.webp`);

  fs.writeFileSync(inPath, mediaBuffer);

  const vfFilter =
    mediaKind === "video"
      ? "fps=12,scale=512:512:force_original_aspect_ratio=decrease,pad=512:512:(ow-iw)/2:(oh-ih)/2:color=0x00000000"
      : "scale=512:512:force_original_aspect_ratio=decrease,pad=512:512:(ow-iw)/2:(oh-ih)/2:color=0x00000000";

  const args =
    mediaKind === "video"
      ? [
          "-y",
          "-i",
          inPath,
          "-t",
          "5",
          "-vf",
          vfFilter,
          "-vcodec",
          "libwebp",
          "-lossless",
          "0",
          "-compression_level",
          "4",
          "-q:v",
          "75",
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
          vfFilter,
          "-vcodec",
          "libwebp",
          "-lossless",
          "0",
          "-compression_level",
          "4",
          "-q:v",
          "85",
          "-loop",
          "0",
          "-preset",
          "picture",
          "-an",
          "-vsync",
          "0",
          outPath,
        ];

  try {
    await execFileAsync("ffmpeg", args, { timeout: 30000 });
    if (!fs.existsSync(outPath)) throw new Error("Sticker file not created");
    const outBuf = fs.readFileSync(outPath);
    if (!isValidWebp(outBuf)) throw new Error("Generated WebP is invalid");
    return outBuf;
  } finally {
    fs.rmSync(inPath, { force: true });
    fs.rmSync(outPath, { force: true });
  }
}

module.exports = { buildStickerBuffer };
