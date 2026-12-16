const EMOJI_SETS = {
  funny: ["😂", "🤣", "😹", "😜", "🤪", "🤡", "🤭", "😝"],
  sad: ["😢", "😭", "💔", "😔", "😞", "🥺", "🥀", "🖤"],
  love: ["❤️", "💘", "💖", "💕", "😍", "😘", "🌹", "💞"],
  fire: ["🔥", "⚡", "💥", "🚀", "🌋", "💣", "✨", "🌟"],
  dark: ["🖤", "💀", "🦇", "🌑", "🕷️", "🗡️", "🕶️", "😈"],
  heavy: ["🔥", "⚡", "👑", "💀", "💣", "🚀", "💎", "😈"],
};

const ALL_EMOJIS = Array.from(new Set(Object.values(EMOJI_SETS).flat()));

function pickEmojiForReact(rawInput = "") {
  const cleaned = String(rawInput || "").trim();
  if (!cleaned) {
    return ALL_EMOJIS[Math.floor(Math.random() * ALL_EMOJIS.length)];
  }
  const lower = cleaned.toLowerCase();
  if (EMOJI_SETS[lower]) {
    const arr = EMOJI_SETS[lower];
    return arr[Math.floor(Math.random() * arr.length)];
  }
  const match = cleaned.match(/(\p{Extended_Pictographic}|\p{Emoji})/u);
  if (match?.[0]) return match[0];
  return ALL_EMOJIS[Math.floor(Math.random() * ALL_EMOJIS.length)];
}

function buildReactCardText(emoji) {
  return [
    "⚡ *COMMAND LOCKED & LOADED* ⚡",
    "",
    `🎯 *Reaction:* ${emoji}`,
    `🎭 *Moods:* funny | sad | love | fire | dark | heavy`,
    `👑 *Engine:* SHAHZAD ZAKHMI 007`,
    `🔥 *Status:* Full power active — zero mercy on lag!`,
  ].join("\n");
}

function generatePassword(length = 12) {
  const safeLen = Math.max(6, Math.min(32, Number(length) || 12));
  const chars = "ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789!@#$%*";
  let out = "";
  for (let i = 0; i < safeLen; i += 1) {
    out += chars[Math.floor(Math.random() * chars.length)];
  }
  return out;
}

module.exports = {
  EMOJI_SETS,
  ALL_EMOJIS,
  pickEmojiForReact,
  buildReactCardText,
  generatePassword,
};
