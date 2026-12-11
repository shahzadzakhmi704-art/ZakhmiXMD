const fs = require("fs");
const path = require("path");
const config = require("./config");

const DATA_DIR = path.join(process.cwd(), "data");
const STORE_FILE = path.join(DATA_DIR, "bot_state.json");

function createDefaultState() {
  return {
    mode: config.defaultMode || "PUBLIC",
    prefix: config.prefix || ".",
    botName: config.botName || "Shahzad Zakhmi 007",
    ownerName: config.ownerName || "Shahzad MD",
    allowedUsers: [],
    blockedUsers: [],
    toggles: {
      welcome: false,
      goodbye: false,
      autoreact: false,
      autoread: false,
      autoreply: false,
      antidelete: true,
      antiview: false,
      autosticker: false,
      autotyping: false,
      autobio: false,
      antilink: false,
      antibadword: false,
      antispam: false,
      antiflood: false,
      antivirus: true,
      antifake: false,
    },
    badWords: [],
    allowedLinks: ["whatsapp.com/channel/0029VbEKCPj0gcfIJkc5XE3Z"],
    warnings: {},
    groups: {},
    commandCounts: {},
    reports: [],
  };
}

class PersistentStore {
  constructor(filePath = STORE_FILE) {
    this.filePath = filePath;
    this.state = createDefaultState();
    this.load();
  }

  load() {
    try {
      fs.mkdirSync(path.dirname(this.filePath), { recursive: true });
      if (fs.existsSync(this.filePath)) {
        const raw = fs.readFileSync(this.filePath, "utf8");
        const parsed = JSON.parse(raw);
        const def = createDefaultState();
        this.state = {
          ...def,
          ...parsed,
          toggles: { ...def.toggles, ...(parsed.toggles || {}) },
          warnings: parsed.warnings || {},
          groups: parsed.groups || {},
          commandCounts: parsed.commandCounts || {},
          allowedUsers: Array.isArray(parsed.allowedUsers) ? parsed.allowedUsers : [],
          blockedUsers: Array.isArray(parsed.blockedUsers) ? parsed.blockedUsers : [],
          badWords: Array.isArray(parsed.badWords) ? parsed.badWords : [],
          allowedLinks: Array.isArray(parsed.allowedLinks) ? parsed.allowedLinks : def.allowedLinks,
          reports: Array.isArray(parsed.reports) ? parsed.reports : [],
        };
      } else {
        this.save();
      }
    } catch {
      this.state = createDefaultState();
    }
  }

  save() {
    try {
      fs.mkdirSync(path.dirname(this.filePath), { recursive: true });
      fs.writeFileSync(this.filePath, JSON.stringify(this.state, null, 2), "utf8");
    } catch (err) {
      console.error("[Store] Failed to persist state:", err.message);
    }
  }

  getState() {
    return this.state;
  }

  setMode(mode) {
    const upper = String(mode || "").toUpperCase();
    if (upper !== "PUBLIC" && upper !== "PRIVATE") {
      throw new Error("Invalid mode. Use PUBLIC or PRIVATE.");
    }
    this.state.mode = upper;
    this.save();
    return this.state.mode;
  }

  setPrefix(prefix) {
    const clean = String(prefix || "").trim();
    if (!clean || clean.length > 5) {
      throw new Error("Prefix must be 1 to 5 characters.");
    }
    this.state.prefix = clean;
    this.save();
    return this.state.prefix;
  }

  setBotName(name) {
    const clean = String(name || "").trim();
    if (!clean) throw new Error("Bot name cannot be empty.");
    this.state.botName = clean;
    this.save();
    return this.state.botName;
  }

  setOwnerName(name) {
    const clean = String(name || "").trim();
    if (!clean) throw new Error("Owner name cannot be empty.");
    this.state.ownerName = clean;
    this.save();
    return this.state.ownerName;
  }

  allowUser(userId) {
    const clean = String(userId || "").replace(/[^0-9]/g, "");
    if (!clean) throw new Error("Valid user number is required.");
    this.state.blockedUsers = this.state.blockedUsers.filter((u) => u !== clean);
    if (!this.state.allowedUsers.includes(clean)) {
      this.state.allowedUsers.push(clean);
    }
    this.save();
    return clean;
  }

  disallowUser(userId) {
    const clean = String(userId || "").replace(/[^0-9]/g, "");
    if (!clean) throw new Error("Valid user number is required.");
    this.state.allowedUsers = this.state.allowedUsers.filter((u) => u !== clean);
    this.save();
    return clean;
  }

  blockUser(userId) {
    const clean = String(userId || "").replace(/[^0-9]/g, "");
    if (!clean) throw new Error("Valid user number is required.");
    this.state.allowedUsers = this.state.allowedUsers.filter((u) => u !== clean);
    if (!this.state.blockedUsers.includes(clean)) {
      this.state.blockedUsers.push(clean);
    }
    this.save();
    return clean;
  }

  unblockUser(userId) {
    const clean = String(userId || "").replace(/[^0-9]/g, "");
    if (!clean) throw new Error("Valid user number is required.");
    this.state.blockedUsers = this.state.blockedUsers.filter((u) => u !== clean);
    this.save();
    return clean;
  }

  setToggle(key, enabled) {
    if (!Object.prototype.hasOwnProperty.call(this.state.toggles, key)) {
      throw new Error(`Unknown toggle feature: ${key}`);
    }
    this.state.toggles[key] = Boolean(enabled);
    this.save();
    return this.state.toggles[key];
  }

  addBadWord(word) {
    const w = String(word || "").trim().toLowerCase();
    if (!w) throw new Error("Word is required.");
    if (!this.state.badWords.includes(w)) {
      this.state.badWords.push(w);
      this.save();
    }
    return w;
  }

  delBadWord(word) {
    const w = String(word || "").trim().toLowerCase();
    if (!w) throw new Error("Word is required.");
    this.state.badWords = this.state.badWords.filter((item) => item !== w);
    this.save();
    return w;
  }

  addAllowedLink(pattern) {
    const p = String(pattern || "").trim().toLowerCase();
    if (!p) throw new Error("Domain or link is required.");
    if (!this.state.allowedLinks.includes(p)) {
      this.state.allowedLinks.push(p);
      this.save();
    }
    return p;
  }

  addWarning(chatId, userId, limit = 3) {
    if (!this.state.warnings[chatId]) this.state.warnings[chatId] = {};
    const next = (this.state.warnings[chatId][userId] || 0) + 1;
    this.state.warnings[chatId][userId] = next;
    this.save();
    return { count: next, limit, exceeded: next >= limit };
  }

  resetWarnings(chatId, userId = "") {
    if (!this.state.warnings[chatId]) return;
    if (userId) {
      delete this.state.warnings[chatId][userId];
    } else {
      this.state.warnings[chatId] = {};
    }
    this.save();
  }

  getGroupConfig(chatId) {
    if (!this.state.groups[chatId]) {
      this.state.groups[chatId] = {
        rules: "",
        welcomeMsg: "",
        goodbyeMsg: "",
        muted: false,
      };
    }
    return this.state.groups[chatId];
  }

  updateGroupConfig(chatId, patch = {}) {
    const current = this.getGroupConfig(chatId);
    this.state.groups[chatId] = { ...current, ...patch };
    this.save();
    return this.state.groups[chatId];
  }

  incrementCommandCount(cmdName) {
    const k = String(cmdName || "").toLowerCase();
    this.state.commandCounts[k] = (this.state.commandCounts[k] || 0) + 1;
    this.save();
  }

  addReport(report) {
    this.state.reports.unshift({
      ...report,
      createdAt: new Date().toISOString(),
    });
    this.state.reports = this.state.reports.slice(0, 100);
    this.save();
  }
}

module.exports = {
  PersistentStore,
  createDefaultState,
};
