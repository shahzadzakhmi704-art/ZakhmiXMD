// bot/src/expansionStore.js
// Persistent store for users, groups, member-add counts, channel votes, reminders, and audit logs
// Uses atomic file writes to a persistent directory (supports Railway Volume via PERSISTENT_DATA_DIR)

const fs = require("fs");
const path = require("path");

function resolveStoreFilePath() {
  if (process.env.EXPANSION_STORE_PATH) return process.env.EXPANSION_STORE_PATH;
  const baseDir = process.env.PERSISTENT_DATA_DIR || path.join(process.cwd(), "sessions");
  return path.join(baseDir, "zakhmi_expansion_store.json");
}

function defaultExpansionData() {
  return {
    version: 1,
    users: {},
    groups: {},
    channel: {
      jid: "",
      autoReact: false,
      reactionEmojis: ["🔥", "❤️", "⚡"],
      reactionMode: "random",
      votes: {},
    },
    auditLogs: [],
  };
}

class ExpansionStore {
  constructor(filePath = resolveStoreFilePath()) {
    this.filePath = filePath;
    this.data = this._load();
  }

  _load() {
    const base = defaultExpansionData();
    try {
      if (fs.existsSync(this.filePath)) {
        const parsed = JSON.parse(fs.readFileSync(this.filePath, "utf8"));
        if (parsed && typeof parsed === "object") {
          return {
            ...base,
            ...parsed,
            users: parsed.users && typeof parsed.users === "object" ? parsed.users : {},
            groups: parsed.groups && typeof parsed.groups === "object" ? parsed.groups : {},
            channel: {
              ...base.channel,
              ...(parsed.channel && typeof parsed.channel === "object" ? parsed.channel : {}),
              votes: parsed.channel?.votes && typeof parsed.channel.votes === "object" ? parsed.channel.votes : {},
            },
            auditLogs: Array.isArray(parsed.auditLogs) ? parsed.auditLogs.slice(-200) : [],
          };
        }
      }
    } catch (err) {
      console.error("[ExpansionStore] Load error:", err?.message || err);
    }
    this._save(base);
    return base;
  }

  _save(nextData = this.data) {
    this.data = nextData;
    try {
      fs.mkdirSync(path.dirname(this.filePath), { recursive: true });
      const tmpFile = `${this.filePath}.tmp`;
      fs.writeFileSync(tmpFile, JSON.stringify(this.data, null, 2), "utf8");
      fs.renameSync(tmpFile, this.filePath);
    } catch (err) {
      console.error("[ExpansionStore] Save error:", err?.message || err);
    }
    return this.data;
  }

  getUser(userId) {
    const key = String(userId || "unknown").trim();
    if (!this.data.users[key]) {
      this.data.users[key] = {
        language: "en",
        timezone: "Asia/Karachi",
        dpStyle: "black-gold",
        disabledFeatures: [],
        reminders: [],
        cmdCount: 0,
        lastSeen: null,
      };
      this._save();
    }
    return this.data.users[key];
  }

  resetUser(userId) {
    const key = String(userId || "unknown").trim();
    delete this.data.users[key];
    this._save();
    return this.getUser(key);
  }

  getGroup(groupId) {
    const key = String(groupId || "unknown").trim();
    if (!this.data.groups[key]) {
      this.data.groups[key] = {
        welcomeEnabled: true,
        goodbyeEnabled: true,
        welcomeTemplate: "Welcome @{name} to *{group}*! Members: {count}",
        goodbyeTemplate: "Goodbye @{name} from *{group}*. Members: {count}",
        rulesText: "1. Be respectful.\n2. No spam or unauthorized links.",
        noticeText: "",
        events: [],
        trackingEnabled: false,
        trackingSince: null,
        memberAdds: {},
        activeUsers: {},
        linkAllow: [],
        linkBlock: [],
        badWords: [],
        warnLimit: 3,
        slowmodeSec: 0,
        adminProtect: true,
        ownerProtect: true,
        disabledFeatures: [],
      };
      this._save();
    }
    return this.data.groups[key];
  }

  recordMemberAdd(groupId, adderId, ts = Date.now()) {
    const g = this.getGroup(groupId);
    if (!g.trackingEnabled) return false;
    if (!g.trackingSince) g.trackingSince = ts;
    const key = String(adderId || "").trim();
    if (!key) return false;
    const prev = g.memberAdds[key] || { count: 0, lastAddedAt: null };
    g.memberAdds[key] = {
      count: Number(prev.count || 0) + 1,
      lastAddedAt: ts,
    };
    this._save();
    return true;
  }

  recordGroupActivity(groupId, userId) {
    if (!groupId || !userId) return;
    const g = this.getGroup(groupId);
    const key = String(userId).trim();
    g.activeUsers[key] = Number(g.activeUsers[key] || 0) + 1;
    this._save();
  }

  addAuditLog({ actor = "system", action = "", target = "", detail = "" }) {
    const entry = {
      ts: new Date().toISOString(),
      actor: String(actor).slice(0, 64),
      action: String(action).slice(0, 64),
      target: String(target).slice(0, 80),
      detail: String(detail).slice(0, 240),
    };
    this.data.auditLogs.push(entry);
    if (this.data.auditLogs.length > 200) {
      this.data.auditLogs = this.data.auditLogs.slice(-200);
    }
    this._save();
    return entry;
  }
}

const expansionStore = new ExpansionStore();

module.exports = {
  ExpansionStore,
  expansionStore,
  resolveStoreFilePath,
};
