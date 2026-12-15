const fs = require("fs");
const os = require("os");
const path = require("path");
const { execFile } = require("child_process");
const { promisify } = require("util");

const execFileAsync = promisify(execFile);
const WORK_ROOT = path.join(os.tmpdir(), "shahzad-sound-sticker");
fs.mkdirSync(WORK_ROOT, { recursive: true });

async function videoToWebpSticker(inFile, outWebp, maxSec = 10, fps = 10) {
  const safeSec = Math.min(30, Math.max(1, Number(maxSec) || 10));
  const safeFps = Math.min(12, Math.max(6, Number(fps) || 10));

  await execFileAsync(
    "ffmpeg",
    [
      "-y",
      "-i",
      inFile,
      "-t",
      String(safeSec),
      "-vf",
      `fps=${safeFps},scale=512:512:force_original_aspect_ratio=decrease,pad=512:512:(ow-iw)/2:(oh-ih)/2:color=0x00000000,format=rgba`,
      "-vcodec",
      "libwebp",
      "-loop",
      "0",
      "-preset",
      "default",
      "-an",
      "-vsync",
      "0",
      outWebp,
    ],
    { timeout: 60000 }
  );

  if (fs.existsSync(outWebp) && fs.statSync(outWebp).size > 300) {
    return fs.readFileSync(outWebp);
  }
  return null;
}

async function imageToWebpSticker(inFile, outWebp) {
  await execFileAsync(
    "ffmpeg",
    [
      "-y",
      "-i",
      inFile,
      "-vf",
      "scale=512:512:force_original_aspect_ratio=decrease,pad=512:512:(ow-iw)/2:(oh-ih)/2:color=0x00000000,format=rgba",
      "-vcodec",
      "libwebp",
      outWebp,
    ],
    { timeout: 30000 }
  );

  if (fs.existsSync(outWebp) && fs.statSync(outWebp).size > 200) {
    return fs.readFileSync(outWebp);
  }
  return null;
}

async function mediaToVoiceNote(inFile, outOgg, isVideo = false, maxSec = 30) {
  const safeSec = Math.min(40, Math.max(1, Number(maxSec) || 30));
  const args = ["-y", "-i", inFile];
  if (isVideo) args.push("-vn");
  args.push(
    "-t",
    String(safeSec),
    "-c:a",
    "libopus",
    "-ac",
    "1",
    "-ar",
    "48000",
    "-b:a",
    "64k",
    outOgg
  );

  await execFileAsync("ffmpeg", args, { timeout: 45000 });
  if (fs.existsSync(outOgg) && fs.statSync(outOgg).size > 200) {
    return fs.readFileSync(outOgg);
  }
  return null;
}

async function createAndSendSoundSticker({
  sock,
  chatId,
  msg,
  mediaBuffer,
  kind = "video",
  extraAudioBuffer = null,
  packName = "SHAHZAD ZAKHMI 007",
  authorName = "SHAHZAD MD",
}) {
  if (!mediaBuffer || !Buffer.isBuffer(mediaBuffer) || mediaBuffer.length < 32) {
    return false;
  }

  const dir = fs.mkdtempSync(path.join(WORK_ROOT, "job-"));
  const inFile = path.join(dir, "input.bin");
  const outWebp = path.join(dir, "sticker.webp");
  const outOgg = path.join(dir, "voice.ogg");
  const audioSrc = path.join(dir, "audio_src.bin");

  try {
    fs.writeFileSync(inFile, mediaBuffer);

    let stickerBuf = null;
    if (kind === "sticker") {
      stickerBuf = mediaBuffer;
    } else if (kind === "image") {
      stickerBuf = await imageToWebpSticker(inFile, outWebp).catch(() => null);
    } else if (kind === "video") {
      stickerBuf = await videoToWebpSticker(inFile, outWebp, 10, 10).catch(() => null);
    }

    let voiceBuf = null;
    if (extraAudioBuffer && Buffer.isBuffer(extraAudioBuffer) && extraAudioBuffer.length > 32) {
      fs.writeFileSync(audioSrc, extraAudioBuffer);
      voiceBuf = await mediaToVoiceNote(audioSrc, outOgg, false, 30).catch(() => null);
    } else if (kind === "video" || kind === "audio") {
      voiceBuf = await mediaToVoiceNote(inFile, outOgg, kind === "video", 30).catch(() => null);
    }

    let sentAny = false;
    if (stickerBuf) {
      const okSticker = await sock
        .sendMessage(
          chatId,
          {
            sticker: stickerBuf,
            mimetype: "image/webp",
            packname: packName,
            author: authorName,
          },
          { quoted: msg }
        )
        .then(() => true)
        .catch(() => false);
      if (okSticker) sentAny = true;
    }

    if (voiceBuf) {
      const okVoice = await sock
        .sendMessage(
          chatId,
          {
            audio: voiceBuf,
            mimetype: "audio/ogg; codecs=opus",
            ptt: true,
          },
          { quoted: msg }
        )
        .then(() => true)
        .catch(() => false);
      if (okVoice) sentAny = true;
    }

    return sentAny;
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
}

module.exports = {
  videoToWebpSticker,
  imageToWebpSticker,
  mediaToVoiceNote,
  createAndSendSoundSticker,
};
