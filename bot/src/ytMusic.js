const fs = require("fs");
const os = require("os");
const path = require("path");
const { execFile } = require("child_process");
const { promisify } = require("util");

const execFileAsync = promisify(execFile);
const TMP_MUSIC = path.join(os.tmpdir(), "shahzad-ytmusic");
fs.mkdirSync(TMP_MUSIC, { recursive: true });

async function fetchBufferWithTimeout(url, timeoutMs = 20000) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(url, {
      signal: controller.signal,
      headers: {
        "User-Agent":
          "Mozilla/5.0 (Linux; Android 13) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0 Mobile Safari/537.36",
      },
    });
    if (!res.ok) return null;
    const arrBuf = await res.arrayBuffer();
    const buf = Buffer.from(arrBuf);
    return buf.byteLength > 8192 ? buf : null;
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

async function searchJioSaavnTrack(query) {
  const endpoints = [
    `https://saavn.dev/api/search/songs?query=${encodeURIComponent(query)}&limit=1`,
    `https://jiosaavn-api-privatecvc2.vercel.app/search/songs?query=${encodeURIComponent(query)}&limit=1`,
  ];

  for (const apiUrl of endpoints) {
    try {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 10000);
      const res = await fetch(apiUrl, { signal: controller.signal });
      clearTimeout(timer);
      if (!res.ok) continue;

      const data = await res.json();
      const song = data?.data?.results?.[0] || data?.results?.[0];
      if (!song) continue;

      const downloads = Array.isArray(song.downloadUrl) ? song.downloadUrl : [];
      const bestAudio =
        downloads.find((d) => d.quality === "320kbps") ||
        downloads.find((d) => d.quality === "160kbps") ||
        downloads[downloads.length - 1];

      const audioUrl = bestAudio?.url || bestAudio?.link;
      if (!audioUrl) continue;

      const buf = await fetchBufferWithTimeout(audioUrl, 25000);
      if (buf) {
        const title = song.name || song.title || query;
        const artist =
          song.artists?.primary?.map((a) => a.name).join(", ") ||
          song.primaryArtists ||
          "Unknown Artist";
        return {
          title,
          artist,
          duration: song.duration ? `${song.duration}s` : "N/A",
          audioBuffer: buf,
          audioMimetype: "audio/mp4",
        };
      }
    } catch {}
  }
  return null;
}

async function searchAudiusTrack(query) {
  try {
    const hostRes = await fetch("https://api.audius.co");
    if (!hostRes.ok) return null;
    const hostJson = await hostRes.json();
    const host = Array.isArray(hostJson?.data) ? hostJson.data[0] : null;
    if (!host) return null;

    const searchUrl = `${host}/v1/tracks/search?query=${encodeURIComponent(query)}&app_name=SHAHZADXMD`;
    const sRes = await fetch(searchUrl);
    if (!sRes.ok) return null;
    const sJson = await sRes.json();
    const track = Array.isArray(sJson?.data) ? sJson.data[0] : null;
    if (!track?.id) return null;

    const streamUrl = `${host}/v1/tracks/${track.id}/stream?app_name=SHAHZADXMD`;
    const buf = await fetchBufferWithTimeout(streamUrl, 25000);
    if (!buf) return null;

    return {
      title: track.title || query,
      artist: track.user?.name || "Artist",
      duration: track.duration ? `${track.duration}s` : "N/A",
      audioBuffer: buf,
      audioMimetype: "audio/mpeg",
    };
  } catch {
    return null;
  }
}

async function searchItunesPreviewTrack(query) {
  try {
    const url = `https://itunes.apple.com/search?term=${encodeURIComponent(query)}&media=music&limit=1`;
    const res = await fetch(url);
    if (!res.ok) return null;
    const data = await res.json();
    const item = Array.isArray(data?.results) ? data.results[0] : null;
    if (!item?.previewUrl) return null;

    const buf = await fetchBufferWithTimeout(item.previewUrl, 15000);
    if (!buf) return null;

    return {
      title: item.trackName || query,
      artist: item.artistName || "Artist",
      duration: "Preview",
      audioBuffer: buf,
      audioMimetype: "audio/mp4",
    };
  } catch {
    return null;
  }
}

async function tryYtDlpWithAndroidClient(query) {
  const dir = fs.mkdtempSync(path.join(TMP_MUSIC, "yt-"));
  const outTpl = path.join(dir, "%(title)s.%(ext)s");
  try {
    await execFileAsync(
      "yt-dlp",
      [
        "--no-playlist",
        "--no-warnings",
        "--extractor-args",
        "youtube:player_client=android,web",
        "-x",
        "--audio-format",
        "mp3",
        "--audio-quality",
        "128K",
        "-o",
        outTpl,
        `ytsearch1:${query}`,
      ],
      { timeout: 35000 }
    );
    const files = fs.readdirSync(dir).filter((f) => f.endsWith(".mp3"));
    if (files.length > 0) {
      const full = path.join(dir, files[0]);
      const buf = fs.readFileSync(full);
      if (buf.byteLength > 8192) {
        return {
          title: files[0].replace(/\.mp3$/i, ""),
          artist: "YouTube Audio",
          duration: "Full",
          audioBuffer: buf,
          audioMimetype: "audio/mpeg",
        };
      }
    }
  } catch {} finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
  return null;
}

async function getSongTrack(query) {
  const cleanQuery = String(query || "").trim();
  if (!cleanQuery) {
    throw new Error("گانے کا نام لکھیں۔");
  }

  const found =
    (await searchJioSaavnTrack(cleanQuery)) ||
    (await searchAudiusTrack(cleanQuery)) ||
    (await tryYtDlpWithAndroidClient(cleanQuery)) ||
    (await searchItunesPreviewTrack(cleanQuery));

  if (!found || !found.audioBuffer) {
    return {
      text: [
        `🎵 *SONG SEARCH: ${cleanQuery}*`,
        "• *Status:* آڈیو فائل نہیں مل سکی، کسی اور نام یا گلوکار کے نام کے ساتھ لکھیں۔",
      ].join("\n"),
      audioBuffer: null,
    };
  }

  return {
    text: [
      `🎶 *NOW PLAYING — ${found.title}*`,
      `• *Artist:* ${found.artist}`,
      `• *Duration:* ${found.duration}`,
      "• *Status:* آڈیو بھیجی جا رہی ہے...",
    ].join("\n"),
    audioBuffer: found.audioBuffer,
    audioMimetype: found.audioMimetype || "audio/mpeg",
  };
}

module.exports = {
  getSongTrack,
};
