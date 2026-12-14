const EXTRA_REACTIONS = {
  qr: "📱",
  password: "🔑",
  flip: "🙃",
  define: "📖",
};

const FLIP_MAP = {
  a: "ɐ", b: "q", c: "ɔ", d: "p", e: "ǝ", f: "ɟ", g: "ƃ", h: "ɥ",
  i: "ᴉ", j: "ɾ", k: "ʞ", l: "l", m: "ɯ", n: "u", o: "o", p: "d",
  q: "b", r: "ɹ", s: "s", t: "ʇ", u: "n", v: "ʌ", w: "ʍ", x: "x",
  y: "ʎ", z: "z",
  A: "∀", B: "𐐒", C: "Ɔ", D: "ᗡ", E: "Ǝ", F: "Ⅎ", G: "פ", H: "H",
  I: "I", J: "ſ", K: "ʞ", L: "˥", M: "W", N: "N", O: "O", P: "Ԁ",
  Q: "Q", R: "ᴚ", S: "S", T: "┴", U: "∩", V: "Λ", W: "M", X: "X",
  Y: "⅄", Z: "Z",
  "1": "Ɩ", "2": "ᄅ", "3": "Ɛ", "4": "ㄣ", "5": "ϛ",
  "6": "9", "7": "ㄥ", "8": "8", "9": "6", "0": "0",
  ".": "˙", ",": "'", "?": "¿", "!": "¡",
};

function flipText(str) {
  return Array.from(String(str || ""))
    .reverse()
    .map((ch) => FLIP_MAP[ch] || ch)
    .join("");
}

async function runExtraToolsIfMatched(sock, chatId, msg, text, prefix = ".") {
  const trimmed = String(text || "").trim();
  if (!trimmed.startsWith(prefix)) return false;

  const body = trimmed.slice(prefix.length).trim();
  if (!body) return false;

  const parts = body.split(/\s+/);
  const cmd = String(parts[0] || "").toLowerCase();
  const args = parts.slice(1);
  const rawArgs = body.slice(parts[0].length).trim();

  if (cmd !== "qr" && cmd !== "password" && cmd !== "flip" && cmd !== "define") {
    return false;
  }

  if (typeof sock.sendMessage === "function" && msg?.key) {
    await sock.sendMessage(chatId, { react: { text: EXTRA_REACTIONS[cmd] || "⚡", key: msg.key } }).catch(() => {});
  }

  if (cmd === "qr") {
    if (!rawArgs) {
      await sock.sendMessage(chatId, { text: "❌ لکھیں: `.qr https://zakhmixmd-production.up.railway.app/`" }, { quoted: msg });
      return true;
    }
    const qrUrl = `https://api.qrserver.com/v1/create-qr-code/?size=512x512&data=${encodeURIComponent(rawArgs)}`;
    await sock.sendMessage(
      chatId,
      { image: { url: qrUrl }, caption: `📱 *QR CODE GENERATED*\n📌 ${rawArgs}` },
      { quoted: msg }
    );
    return true;
  }

  if (cmd === "password") {
    const len = Math.max(6, Math.min(32, Number(args[0]) || 12));
    const chars = "ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789@#$%&*!";
    let pass = "";
    for (let i = 0; i < len; i += 1) {
      pass += chars[Math.floor(Math.random() * chars.length)];
    }
    await sock.sendMessage(
      chatId,
      { text: `🔑 *STRONG PASSWORD (${len} chars)*\n\n\`${pass}\`` },
      { quoted: msg }
    );
    return true;
  }

  if (cmd === "flip") {
    if (!rawArgs) {
      await sock.sendMessage(chatId, { text: "❌ لکھیں: `.flip Shahzad MD`" }, { quoted: msg });
      return true;
    }
    await sock.sendMessage(chatId, { text: `🙃 *FLIPPED TEXT:*\n${flipText(rawArgs)}` }, { quoted: msg });
    return true;
  }

  if (cmd === "define") {
    const word = String(args[0] || "").trim();
    if (!word) {
      await sock.sendMessage(chatId, { text: "❌ لفظ لکھیں: `.define success`" }, { quoted: msg });
      return true;
    }
    try {
      const r = await fetch(`https://api.dictionaryapi.dev/api/v2/entries/en/${encodeURIComponent(word)}`);
      const data = await r.json();
      const meaning = data?.[0]?.meanings?.[0]?.definitions?.[0]?.definition;
      if (!meaning) throw new Error("Not found");
      await sock.sendMessage(
        chatId,
        { text: `📖 *DICTIONARY — ${word.toUpperCase()}*\n\n• *Meaning:* ${meaning}` },
        { quoted: msg }
      );
    } catch {
      await sock.sendMessage(chatId, { text: `❌ "${word}" کی تعریف نہیں مل سکی۔` }, { quoted: msg });
    }
    return true;
  }

  return false;
}

module.exports = {
  runExtraToolsIfMatched,
};
