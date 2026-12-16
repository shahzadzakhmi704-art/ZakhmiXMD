const fs = require("fs");
const path = require("path");

const SETTINGS_FILE = path.join(process.cwd(), "bot_settings_data.json");

const DEFAULT_SETTINGS = {
  prefix: ".",
  mode: "PUBLIC", // PUBLIC | PRIVATE
  theme: "neon", // neon | royal | dark
  autoReact: true,
  antiLinkDefault: true,
  antiLinkDisabledGroups: [],
  welcomeEnabled: true,
  goodbyeEnabled: true,
  groupConfigs: {}, // { [chatId]: { antiLink, welcomeText, goodbyeText, rulesText } }
  userConfigs: {},  // { [phone]: { theme, autoReact } }
};

function normalizePhone(input) {
  return String(input || "").replace(/[^0-9]/g, "");
}

class SettingsManager {
  constructor(filePath = SETTINGS_FILE) {
    this.filePath = filePath;
    this.data = this.load();
  }

  load() {
    try {
      if (fs.existsSync(this.filePath)) {
        const raw = fs.readFileSync(this.filePath, "utf8");
        const parsed = JSON.parse(raw);
        return {
          ...DEFAULT_SETTINGS,
          ...parsed,
          antiLinkDisabledGroups: Array.isArray(parsed.antiLinkDisabledGroups)
            ? parsed.antiLinkDisabledGroups
            : [],
          groupConfigs:
            parsed.groupConfigs && typeof parsed.groupConfigs === "object"
              ? parsed.groupConfigs
              : {},
          userConfigs:
            parsed.userConfigs && typeof parsed.userConfigs === "object"
              ? parsed.userConfigs
              : {},
        };
      }
    } catch {}
    const initial = { ...DEFAULT_SETTINGS };
    this.save(initial);
    return initial;
  }

  save(nextData = this.data) {
    this.data = nextData;
    try {
      fs.writeFileSync(this.filePath, JSON.stringify(this.data, null, 2), "utf8");
    } catch {}
    return this.data;
  }

  getAll() {
    return this.data;
  }

  setPrefix(nextPrefix) {
    const p = String(nextPrefix || ".").trim().slice(0, 4) || ".";
    return this.save({ ...this.data, prefix: p }).prefix;
  }

  getPrefix() {
    return this.data.prefix || ".";
  }

  setMode(nextMode) {
    const m = String(nextMode || "").toUpperCase() === "PRIVATE" ? "PRIVATE" : "PUBLIC";
    return this.save({ ...this.data, mode: m }).mode;
  }

  getMode() {
    return String(this.data.mode || "PUBLIC").toUpperCase() === "PRIVATE"
      ? "PRIVATE"
      : "PUBLIC";
  }

  setTheme(nextTheme, phone = "") {
    const t = ["neon", "royal", "dark"].includes(String(nextTheme || "").toLowerCase())
      ? String(nextTheme).toLowerCase()
      : "neon";
    const cleanPhone = normalizePhone(phone);
    if (cleanPhone) {
      const userConfigs = {
        ...this.data.userConfigs,
        [cleanPhone]: { ...(this.data.userConfigs[cleanPhone] || {}), theme: t },
      };
      this.save({ ...this.data, userConfigs });
    }
    return this.save({ ...this.data, theme: t }).theme;
  }

  getTheme(phone = "") {
    const cleanPhone = normalizePhone(phone);
    if (cleanPhone && this.data.userConfigs?.[cleanPhone]?.theme) {
      return this.data.userConfigs[cleanPhone].theme;
    }
    return this.data.theme || "neon";
  }

  setAutoReact(enabled, phone = "") {
    const val = Boolean(enabled);
    const cleanPhone = normalizePhone(phone);
    if (cleanPhone) {
      const userConfigs = {
        ...this.data.userConfigs,
        [cleanPhone]: { ...(this.data.userConfigs[cleanPhone] || {}), autoReact: val },
      };
      this.save({ ...this.data, userConfigs });
    }
    return this.save({ ...this.data, autoReact: val }).autoReact;
  }

  isAutoReactOn(phone = "") {
    const cleanPhone = normalizePhone(phone);
    if (
      cleanPhone &&
      this.data.userConfigs?.[cleanPhone] &&
      typeof this.data.userConfigs[cleanPhone].autoReact === "boolean"
    ) {
      return this.data.userConfigs[cleanPhone].autoReact;
    }
    return Boolean(this.data.autoReact);
  }

  setGroupAntiLink(chatId, enabled) {
    if (!chatId) return false;
    const disabledSet = new Set(this.data.antiLinkDisabledGroups || []);
    if (enabled) {
      disabledSet.delete(chatId);
    } else {
      disabledSet.add(chatId);
    }
    const groupConfigs = {
      ...this.data.groupConfigs,
      [chatId]: { ...(this.data.groupConfigs[chatId] || {}), antiLink: Boolean(enabled) },
    };
    this.save({
      ...this.data,
      antiLinkDisabledGroups: Array.from(disabledSet),
      groupConfigs,
    });
    return Boolean(enabled);
  }

  isGroupAntiLinkOn(chatId) {
    if (!chatId || !chatId.endsWith("@g.us")) return false;
    const disabledSet = new Set(this.data.antiLinkDisabledGroups || []);
    if (disabledSet.has(chatId)) return false;
    if (
      this.data.groupConfigs?.[chatId] &&
      typeof this.data.groupConfigs[chatId].antiLink === "boolean"
    ) {
      return this.data.groupConfigs[chatId].antiLink;
    }
    return Boolean(this.data.antiLinkDefault);
  }

  setGroupText(chatId, key, text) {
    if (!chatId || !key) return "";
    const groupConfigs = {
      ...this.data.groupConfigs,
      [chatId]: { ...(this.data.groupConfigs[chatId] || {}), [key]: String(text || "") },
    };
    this.save({ ...this.data, groupConfigs });
    return String(text || "");
  }

  getGroupText(chatId, key, fallback = "") {
    if (!chatId || !key) return fallback;
    const val = this.data.groupConfigs?.[chatId]?.[key];
    return typeof val === "string" && val.trim() ? val : fallback;
  }
}

const settingsManager = new SettingsManager();

module.exports = {
  SettingsManager,
  settingsManager,
  DEFAULT_SETTINGS,
};
