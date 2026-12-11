const TOGGLE_COMMANDS = {
  welcome: "welcome",
  goodbye: "goodbye",
  react: "react",
  autoreact: "autoreact",
  antilink: "antilink",
  antibadword: "antibadword",
  antispam: "antispam",
  antiflood: "antiflood",
  antidelete: "antidelete",
  antiview: "antiview",
  autoreply: "autoreply",
  autoread: "autoread",
  autovoice: "autovoice",
  mevoice: "meVoiceEnabled",
  tagall: "tagall",
  tagvoice: "tagvoice",
};

async function handleToggleCommand({ command, args = [], chatId, senderId }) {
  const cleanCmd = (command || "").toLowerCase();

  if (cleanCmd === "setmevoice") {
    const lang = (args[0] || "").trim();
    if (!lang) {
      return {
        handled: true,
        type: "text",
        to: chatId,
        text: "🎙️ कृपया भाषा कोड लिखें, जैसे: `.setmevoice ur-PK` या `.setmevoice hi-IN`",
      };
    }
    return {
      handled: true,
      type: "setting_update",
      to: chatId,
      senderId,
      settingKey: "meVoiceLang",
      settingValue: lang,
      text: `✅ **.me** वॉइस की भाषा **${lang}** सेट कर दी गई है।`,
    };
  }

  const featureKey = TOGGLE_COMMANDS[cleanCmd];
  if (!featureKey) {
    return { handled: false };
  }

  const state = (args[0] || "").toLowerCase();
  if (state !== "on" && state !== "off") {
    return {
      handled: true,
      type: "text",
      to: chatId,
      text: `⚙️ इस्तेमाल करें: \`.${cleanCmd} on\` या \`.${cleanCmd} off\``,
    };
  }

  const isEnabled = state === "on";

  return {
    handled: true,
    type: "setting_update",
    to: chatId,
    senderId,
    settingKey: featureKey,
    settingValue: isEnabled,
    text: `⚙️ **.${cleanCmd}** अब **${isEnabled ? "ON" : "OFF"}** है।`,
  };
}

module.exports = {
  TOGGLE_COMMANDS,
  handleToggleCommand,
};
