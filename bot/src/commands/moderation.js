const config = require("../config");

const pendingKickAll = new Map();

function normalizeWord(w) {
  return String(w || "")
    .trim()
    .toLowerCase();
}

function extractUrls(text = "") {
  const matches = String(text).match(/https?:\/\/[^\s]+|www\.[^\s]+|chat\.whatsapp\.com\/[^\s]+|whatsapp\.com\/channel\/[^\s]+/gi);
  return matches ? matches.map((u) => u.trim()) : [];
}

function isDisallowedLink(url, { allowedLinks = [], blockedLinks = [] }) {
  const lower = url.toLowerCase();
  const isAllowed = allowedLinks.some((item) => lower.includes(normalizeWord(item)));
  if (isAllowed) return false;

  if (blockedLinks.length > 0) {
    return blockedLinks.some((item) => lower.includes(normalizeWord(item)));
  }

  return true;
}

async function handleModerationCommand({
  command,
  args = [],
  chatId,
  senderId,
  isGroup = false,
  isOwner = false,
  isAdmin = false,
  groupMeta = {},
  modSettings = {},
}) {
  const cmd = (command || "").toLowerCase();

  // Anti Bad Word management commands
  if (cmd === "addbadword" || cmd === "delbadword") {
    const word = normalizeWord(args.join(" "));
    if (!word) {
      return {
        handled: true,
        type: "text",
        to: chatId,
        text: `🛡️ استعمال کا طریقہ: \`.${cmd} <word>\``,
      };
    }

    return {
      handled: true,
      type: "badword_update",
      action: cmd === "addbadword" ? "add" : "remove",
      scopeId: chatId,
      word,
      to: chatId,
      text:
        cmd === "addbadword"
          ? `✅ لفظ **"${word}"** Bad Word لسٹ میں شامل کر دیا گیا۔`
          : `🗑️ لفظ **"${word}"** Bad Word لسٹ سے ہٹا دیا گیا۔`,
    };
  }

  if (cmd === "badwordlist") {
    const list = Array.isArray(modSettings.badWords) ? modSettings.badWords : [];
    return {
      handled: true,
      type: "text",
      to: chatId,
      text: `🛡️ **Bad Word List (${list.length}):**\n${list.length ? list.join("\n• ") : "ابھی کوئی لفظ شامل نہیں ہے۔"}`,
    };
  }

  if (cmd === "warnlist") {
    const warns = modSettings.warnings || {};
    const entries = Object.entries(warns);
    return {
      handled: true,
      type: "text",
      to: chatId,
      text: `⚠️ **Warnings List:**\n${
        entries.length
          ? entries.map(([member, count]) => `• ${member}: ${count}`).join("\n")
          : "کوئی وارننگ ریکارڈ موجود نہیں ہے۔"
      }`,
    };
  }

  if (cmd === "resetwarn") {
    const target = (args[0] || "").trim();
    return {
      handled: true,
      type: "warn_reset",
      scopeId: chatId,
      target: target || "ALL",
      to: chatId,
      text: target
        ? `♻️ **${target}** کی وارننگز ری سیٹ کر دی گئی ہیں۔`
        : "♻️ اس چیٹ کی تمام وارننگز ری سیٹ کر دی گئی ہیں۔",
    };
  }

  // Anti Link commands
  if (cmd === "linkwarn" || cmd === "linkkick") {
    const state = (args[0] || "").toLowerCase();
    if (state !== "on" && state !== "off") {
      return {
        handled: true,
        type: "text",
        to: chatId,
        text: `🔗 استعمال کریں: \`.${cmd} on\` یا \`.${cmd} off\``,
      };
    }
    return {
      handled: true,
      type: "setting_update",
      to: chatId,
      settingKey: cmd,
      settingValue: state === "on",
      text: `🔗 **.${cmd}** اب **${state.toUpperCase()}** ہے۔`,
    };
  }

  if (cmd === "allowlink" || cmd === "blocklink") {
    const linkPattern = (args[0] || "").trim();
    if (!linkPattern) {
      return {
        handled: true,
        type: "text",
        to: chatId,
        text: `🔗 استعمال کا طریقہ: \`.${cmd} <domain/link>\``,
      };
    }
    return {
      handled: true,
      type: "link_rule_update",
      ruleType: cmd === "allowlink" ? "allow" : "block",
      pattern: linkPattern,
      scopeId: chatId,
      to: chatId,
      text:
        cmd === "allowlink"
          ? `✅ لنک **"${linkPattern}"** اجازت والی فہرست میں شامل کر دیا گیا۔`
          : `🚫 لنک **"${linkPattern}"** بلاک فہرست میں شامل کر دیا گیا۔`,
    };
  }

  if (cmd === "linklist") {
    const allowed = modSettings.allowedLinks || [];
    const blocked = modSettings.blockedLinks || [];
    return {
      handled: true,
      type: "text",
      to: chatId,
      text: [
        "🔗 **Link Rules**",
        `✅ Allowed: ${allowed.length ? allowed.join(", ") : "کوئی نہیں"}`,
        `🚫 Blocked: ${blocked.length ? blocked.join(", ") : "کوئی نہیں"}`,
      ].join("\n"),
    };
  }

  // Group & Tag All commands
  if (cmd === "setrules") {
    const rulesText = args.join(" ").trim();
    if (!rulesText) {
      return {
        handled: true,
        type: "text",
        to: chatId,
        text: "📜 استعمال کا طریقہ: `.setrules <گروپ کے اصول>`",
      };
    }
    return {
      handled: true,
      type: "group_rules_update",
      groupId: chatId,
      rulesText,
      to: chatId,
      text: "✅ گروپ کے اصول سیو کر دیے گئے ہیں۔",
    };
  }

  if (cmd === "rules") {
    return {
      handled: true,
      type: "text",
      to: chatId,
      text: `📜 **گروپ کے اصول:**\n${groupMeta.rules || "ابھی کوئی اصول سیٹ نہیں کیے گئے۔"}`,
    };
  }

  if (cmd === "groupinfo") {
    const members = Array.isArray(groupMeta.participants) ? groupMeta.participants : [];
    return {
      handled: true,
      type: "text",
      to: chatId,
      text: [
        "👥 **گروپ معلومات**",
        `📌 نام: ${groupMeta.subject || "WhatsApp Group"}`,
        `👤 کل ممبران: ${members.length}`,
      ].join("\n"),
    };
  }

  if (cmd === "tagall" || cmd === "hidetag") {
    if (!isGroup) {
      return {
        handled: true,
        type: "text",
        to: chatId,
        text: "⚠️ یہ کمانڈ صرف گروپ میں استعمال ہو سکتی ہے۔",
      };
    }
    const members = Array.isArray(groupMeta.participants) ? groupMeta.participants : [];
    const customMsg = args.join(" ").trim();
    const groupName = groupMeta.subject || "Group";

    const header = [
      "╭━━━ 🌹 W SEVEN FAMILY 🌹 ━━━╮",
      `👑 ${config.botName} 👑`,
      `📌 Group: ${groupName}`,
      "💜 Attention Everyone!",
      customMsg ? `💬 ${customMsg}` : "🌸 گروپ کے تمام ممبران سے گزارش ہے کہ توجہ فرمائیں۔",
      "╰━━━━━━━━━━━━━━━━━━━━╯",
      `👑 Owner: ${config.ownerName}`,
    ].join("\n");

    const mentions = members.map((m) => (typeof m === "string" ? m : m.id)).filter(Boolean);
    const mentionLines =
      cmd === "hidetag" ? "" : `\n\n${mentions.map((id) => `@${id.split("@")[0]}`).join(" ")}`;

    return {
      handled: true,
      type: "tagall",
      to: chatId,
      text: `${header}${mentionLines}`,
      mentions,
      sendVoice: Boolean(modSettings.tagvoice),
      voicePayload: modSettings.tagvoice
        ? {
            text: customMsg || `${groupName} کے تمام ممبران توجہ فرمائیں۔`,
            language: modSettings.tagvoiceLang || "ur-PK",
          }
        : null,
    };
  }

  // Admin actions
  if (["promote", "demote", "kick", "warn", "mute", "unmute", "lock", "unlock", "grouplink"].includes(cmd)) {
    if (!isAdmin && !isOwner) {
      return {
        handled: true,
        type: "text",
        to: chatId,
        text: "⛔ اس کمانڈ کے لیے ایڈمن یا اونر اجازت ضروری ہے۔",
      };
    }

    return {
      handled: true,
      type: "group_action",
      action: cmd,
      args,
      chatId,
      senderId,
      to: chatId,
      text: `⚙️ گروپ ایکشن **.${cmd}** پروسیس کے لیے تیار ہے۔`,
    };
  }

  // Kick All with confirmation & admin/owner protection
  if (cmd === "kickall") {
    if (!isOwner) {
      return {
        handled: true,
        type: "text",
        to: chatId,
        text: "🚨 **.kickall** صرف بوٹ اونر استعمال کر سکتا ہے۔",
      };
    }

    if (!isGroup) {
      return {
        handled: true,
        type: "text",
        to: chatId,
        text: "⚠️ یہ کمانڈ صرف گروپ کے لیے ہے۔",
      };
    }

    const participants = Array.isArray(groupMeta.participants) ? groupMeta.participants : [];
    const safeTargets = participants.filter((p) => {
      const id = typeof p === "string" ? p : p.id;
      const adminFlag = typeof p === "object" && (p.admin || p.isAdmin);
      return id && !adminFlag && id !== senderId;
    });

    const confirmWord = (args[0] || "").toLowerCase();
    const existing = pendingKickAll.get(chatId);

    if (confirmWord === "confirm" && existing) {
      pendingKickAll.delete(chatId);
      return {
        handled: true,
        type: "kickall_confirmed",
        to: chatId,
        targets: existing.targets,
        text: `🚨 تصدیق موصول ہوئی۔ **${existing.targets.length}** عام ممبران (ایڈمنز اور اونر کو محفوظ رکھتے ہوئے) کو ہٹانے کا عمل شروع کیا جا رہا ہے۔`,
      };
    }

    if (confirmWord === "cancel" && existing) {
      pendingKickAll.delete(chatId);
      return {
        handled: true,
        type: "text",
        to: chatId,
        text: "✅ **.kickall** منسوخ کر دیا گیا ہے۔ کسی ممبر کو نہیں ہٹایا گیا۔",
      };
    }

    pendingKickAll.set(chatId, {
      targets: safeTargets.map((p) => (typeof p === "string" ? p : p.id)),
      createdAt: Date.now(),
    });

    return {
      handled: true,
      type: "kickall_preview",
      to: chatId,
      text: [
        "🚨 **KICK ALL PREVIEW**",
        `👥 متاثر ہونے والے عام ممبران: **${safeTargets.length}**`,
        "🛡️ Group Admins اور Owner مکمل طور پر محفوظ رہیں گے۔",
        "تصدیق کے لیے لکھیں: `.kickall confirm`",
        "منسوخ کرنے کے لیے لکھیں: `.kickall cancel`",
      ].join("\n"),
    };
  }

  return { handled: false };
}

module.exports = {
  handleModerationCommand,
  extractUrls,
  isDisallowedLink,
};
