const VALID_MODES = ["PUBLIC", "PRIVATE"];

async function handleModeCommand({ command, args = [], chatId, senderId, userSettings = {} }) {
  const cmd = (command || "").toLowerCase();
  const sub = (args[0] || "").toLowerCase();

  if (cmd === "mode") {
    const requested = sub.toUpperCase();
    if (!VALID_MODES.includes(requested)) {
      return {
        handled: true,
        type: "text",
        to: chatId,
        text: "🔐 استعمال کا طریقہ: `.mode public` یا `.mode private`",
      };
    }

    return {
      handled: true,
      type: "setting_update",
      to: chatId,
      senderId,
      settingKey: "mode",
      settingValue: requested,
      text: `🔐 بوٹ کا موڈ **${requested}** سیٹ کر دیا گیا ہے۔`,
    };
  }

  const targetUser = (args[0] || "").replace(/[^0-9@a-zA-Z._-]/g, "").trim();

  if (cmd === "allow" || cmd === "disallow" || cmd === "blockuser" || cmd === "unblockuser") {
    if (!targetUser) {
      return {
        handled: true,
        type: "text",
        to: chatId,
        text: `👑 استعمال کا طریقہ: \`.${cmd} <number/id>\``,
      };
    }

    const actionMap = {
      allow: { status: "ALLOWED", msg: `✅ یوزر **${targetUser}** کو اجازت دے دی گئی ہے۔` },
      disallow: { status: "DISALLOWED", msg: `⛔ یوزر **${targetUser}** کی اجازت ختم کر دی گئی ہے۔` },
      blockuser: { status: "BLOCKED", msg: `🚫 یوزر **${targetUser}** کو بلاک کر دیا گیا ہے۔` },
      unblockuser: { status: "ALLOWED", msg: `🔓 یوزر **${targetUser}** کو ان بلاک کر دیا گیا ہے۔` },
    };

    const chosen = actionMap[cmd];
    return {
      handled: true,
      type: "permission_update",
      to: chatId,
      senderId,
      targetUser,
      accessStatus: chosen.status,
      text: chosen.msg,
    };
  }

  if (cmd === "users") {
    const allowedList = Array.isArray(userSettings.allowedUsers) ? userSettings.allowedUsers : [];
    const blockedList = Array.isArray(userSettings.blockedUsers) ? userSettings.blockedUsers : [];

    return {
      handled: true,
      type: "text",
      to: chatId,
      text: [
        "👑 **یوزرز کی فہرست**",
        `✅ Allowed (${allowedList.length}): ${allowedList.length ? allowedList.join(", ") : "کوئی نہیں"}`,
        `🚫 Blocked (${blockedList.length}): ${blockedList.length ? blockedList.join(", ") : "کوئی نہیں"}`,
      ].join("\n"),
    };
  }

  return { handled: false };
}

module.exports = {
  handleModeCommand,
};
