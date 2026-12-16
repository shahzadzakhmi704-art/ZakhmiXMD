const linkRegex =
  /(https?:\/\/|www\.|chat\.whatsapp\.com\/|whatsapp\.com\/channel\/|t\.me\/|discord\.gg\/|youtube\.com\/|youtu\.be\/|instagram\.com\/|tiktok\.com\/|facebook\.com\/)/i;

function hasLink(text = "") {
  return Boolean(text && linkRegex.test(String(text)));
}

function normalizeJidUser(jid = "") {
  return String(jid).split(":")[0].split("@")[0].replace(/[^0-9]/g, "");
}

async function isGroupAdmin(sock, chatId, userJid, userNum = "") {
  if (!chatId || !chatId.endsWith("@g.us") || typeof sock?.groupMetadata !== "function") {
    return false;
  }
  try {
    const meta = await sock.groupMetadata(chatId);
    const participants = Array.isArray(meta?.participants) ? meta.participants : [];
    const targetNum = normalizeJidUser(userJid) || String(userNum || "").replace(/[^0-9]/g, "");
    if (!targetNum) return false;
    return participants.some((p) => {
      const adminFlag = Boolean(p?.admin || p?.isAdmin || p?.isSuperAdmin);
      if (!adminFlag) return false;
      const pNum = normalizeJidUser(p?.id || p?.jid || p?.lid);
      return pNum && pNum === targetNum;
    });
  } catch {
    return false;
  }
}

async function enforceAntiLink({
  sock,
  chatId,
  msg,
  senderId,
  senderNum,
  text,
  isOwnerOrSelf = false,
  isAntiLinkActive = false,
  strikesMap,
  sessionKey = "default",
}) {
  if (!chatId || !chatId.endsWith("@g.us")) return false;
  if (!isAntiLinkActive || !hasLink(text)) return false;
  if (isOwnerOrSelf) return false;

  const adminBypass = await isGroupAdmin(sock, chatId, senderId, senderNum);
  if (adminBypass) return false;

  if (typeof sock?.sendMessage === "function" && msg?.key) {
    await sock.sendMessage(chatId, { delete: msg.key }).catch(() => {});
  }

  const key = `${sessionKey}:${chatId}:${senderNum || senderId}`;
  const current = (strikesMap?.get(key) || 0) + 1;
  strikesMap?.set(key, current);

  const mentionJid = senderId || (senderNum ? `${senderNum}@s.whatsapp.net` : "");
  const label = senderNum ? `@${senderNum}` : "Member";

  if (current === 1) {
    await sock.sendMessage(chatId, {
      text: [
        "*WARNING (1/2) — LINKS NOT ALLOWED*",
        `*User:* ${label}`,
        "*Action:* Link deleted. Sending another link will remove you.",
      ].join("\n"),
      mentions: mentionJid ? [mentionJid] : [],
    });
    return true;
  }

  strikesMap?.set(key, 0);
  let removed = false;
  if (mentionJid && typeof sock?.groupParticipantsUpdate === "function") {
    try {
      await sock.groupParticipantsUpdate(chatId, [mentionJid], "remove");
      removed = true;
    } catch {
      removed = false;
    }
  }

  await sock.sendMessage(chatId, {
    text: removed
      ? [
          "*FINAL WARNING (2/2) — MEMBER REMOVED*",
          `*User:* ${label}`,
          "*Action:* Link deleted and user removed.",
        ].join("\n")
      : [
          "*FINAL WARNING (2/2) — LINK VIOLATION*",
          `*User:* ${label}`,
          "*Action:* Link deleted. Bot needs Admin permission to remove members.",
        ].join("\n"),
    mentions: mentionJid ? [mentionJid] : [],
  });

  return true;
}

module.exports = {
  hasLink,
  isGroupAdmin,
  enforceAntiLink,
};
