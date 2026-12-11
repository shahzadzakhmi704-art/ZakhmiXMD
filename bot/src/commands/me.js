const config = require("../config");

const SHAYARI_LIST = [
  "🌹 خاموشی بھی اک زبان ہے، جو دل کی بات کہہ جاتی ہے\n👑 شہزاد زخمی کے انداز میں اپنی الگ ہی شان پائی جاتی ہے۔",
  "✨ ہم نے خود کو بدلا نہیں، بس وقت نے سب کچھ سکھا دیا\n💜 شہزاد زخمی نے ہر مشکل میں بھی مسکرانا اپنا لیا۔",
  "🌙 اندھیروں سے ڈرنے والے نہیں ہم، چراغ خود بن جاتے ہیں\n👑 شہزاد زخمی جہاں قدم رکھیں، وہاں نئے رنگ بکھر جاتے ہیں۔",
  "🔥 باتوں سے نہیں، عمل سے پہچان بنتی ہے\n🌹 شہزاد زخمی کی سادگی ہی اس کی سب سے بڑی شان بنتی ہے۔",
  "💫 ٹوٹ کر بھی جو سنبھل جائے، وہی اصل کھلاڑی ہوتا ہے\n👑 شہزاد زخمی کا ہر لفظ بھی دلوں پر بھاری ہوتا ہے۔",
  "🌸 دنیا کی بھیڑ میں کھو جانا ہمیں منظور نہیں\n💜 شہزاد زخمی کا اپنا مقام ہے، کسی کا قرضدار نہیں۔"
];

let lastShayariIndex = -1;

function pickNextShayari() {
  if (SHAYARI_LIST.length === 1) return SHAYARI_LIST[0];
  let idx = Math.floor(Math.random() * SHAYARI_LIST.length);
  if (idx === lastShayariIndex) {
    idx = (idx + 1) % SHAYARI_LIST.length;
  }
  lastShayariIndex = idx;
  return SHAYARI_LIST[idx];
}

function getUserMeSettings(userSettings = {}) {
  return {
    enabled: userSettings.meEnabled !== undefined ? Boolean(userSettings.meEnabled) : true,
    voiceEnabled:
      userSettings.meVoiceEnabled !== undefined ? Boolean(userSettings.meVoiceEnabled) : true,
    voiceLang: userSettings.meVoiceLang || "ur-PK",
  };
}

async function handleMeCommand({ args = [], userSettings = {}, chatId, senderId }) {
  const sub = (args[0] || "").toLowerCase();
  const current = getUserMeSettings(userSettings);

  if (sub === "on") {
    return {
      handled: true,
      type: "setting_update",
      to: chatId,
      senderId,
      settingKey: "meEnabled",
      settingValue: true,
      text: `✅ **${config.botName}** میں **.me** کمانڈ **ON** کر دی گئی ہے۔`,
    };
  }

  if (sub === "off") {
    return {
      handled: true,
      type: "setting_update",
      to: chatId,
      senderId,
      settingKey: "meEnabled",
      settingValue: false,
      text: `⛔ **${config.botName}** میں **.me** کمانڈ **OFF** کر دی گئی ہے۔`,
    };
  }

  if (sub === "voice") {
    const mode = (args[1] || "").toLowerCase();
    if (mode === "on" || mode === "off") {
      const enabled = mode === "on";
      return {
        handled: true,
        type: "setting_update",
        to: chatId,
        senderId,
        settingKey: "meVoiceEnabled",
        settingValue: enabled,
        text: `🎙️ **.me** کے ساتھ وائس میسج **${enabled ? "ON" : "OFF"}** کر دیا گیا ہے۔`,
      };
    }
  }

  if (sub === "setvoice") {
    const lang = (args[1] || "").trim();
    if (!lang) {
      return {
        handled: true,
        type: "text",
        to: chatId,
        text: "🎙️ استعمال کا طریقہ: `.me setvoice ur-PK` (یا `hi-IN`, `en-US`)",
      };
    }
    return {
      handled: true,
      type: "setting_update",
      to: chatId,
      senderId,
      settingKey: "meVoiceLang",
      settingValue: lang,
      text: `🎙️ **.me** وائس زبان بدل کر **${lang}** کر دی گئی ہے۔`,
    };
  }

  if (!current.enabled) {
    return {
      handled: true,
      type: "text",
      to: chatId,
      text: "⛔ اس وقت **.me** کمانڈ بند ہے۔ اسے چلانے کے لیے `.me on` لکھیں۔",
    };
  }

  const shayari = pickNextShayari();
  const plainTextForVoice = shayari.replace(/[🌹👑✨💜🌙🔥💫🌸]/g, "").trim();

  return {
    handled: true,
    type: "me_shayari",
    to: chatId,
    senderId,
    text: shayari,
    sendVoice: current.voiceEnabled,
    voicePayload: current.voiceEnabled
      ? {
          text: plainTextForVoice,
          language: current.voiceLang,
        }
      : null,
  };
}

module.exports = {
  handleMeCommand,
  pickNextShayari,
  getUserMeSettings,
};
