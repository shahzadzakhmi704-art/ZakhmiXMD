const fs = require("fs");
const os = require("os");
const path = require("path");
const { execFile } = require("child_process");
const { promisify } = require("util");

const execFileAsync = promisify(execFile);
const TEMP_DIR = path.join(os.tmpdir(), "shahzad-media-engine");
fs.mkdirSync(TEMP_DIR, { recursive: true });

async function convertVideoBufferToMp3(videoBuffer) {
  if (!videoBuffer || !Buffer.isBuffer(videoBuffer) || videoBuffer.length < 100) {
    throw new Error("Valid video buffer is required.");
  }

  const workDir = fs.mkdtempSync(path.join(TEMP_DIR, "mp3-"));
  const inFile = path.join(workDir, "input.mp4");
  const outFile = path.join(workDir, "output.mp3");

  try {
    fs.writeFileSync(inFile, videoBuffer);
    await execFileAsync(
      "ffmpeg",
      ["-y", "-i", inFile, "-vn", "-acodec", "libmp3lame", "-ab", "128k", outFile],
      { timeout: 45000 }
    );
    if (!fs.existsSync(outFile)) {
      throw new Error("MP3 file was not generated.");
    }
    const mp3Buf = fs.readFileSync(outFile);
    if (!mp3Buf || mp3Buf.length < 512) {
      throw new Error("Generated MP3 is too small.");
    }
    return mp3Buf;
  } finally {
    fs.rmSync(workDir, { recursive: true, force: true });
  }
}

module.exports = {
  convertVideoBufferToMp3,
};
