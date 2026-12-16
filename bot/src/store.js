const fs = require("fs");
const path = require("path");
const config = require("./config");

const DEFAULT_STATE = Object.freeze({
  mode: config.defaultMode,
  prefix: config.prefix,
  botName: config.botName,
  ownerName: config.ownerName,
  groups: {},
  warnings: {},
  toggles: {},
  updatedAt: Date.now(),
});

class PersistentStore {
  constructor(filePath = path.join(config.dataDir, "state.json")) {
    this.filePath = path.resolve(filePath);
    fs.mkdirSync(path.dirname(this.filePath), { recursive: true });
    this.state = this._loadFromDisk();
  }

  _loadFromDisk() {
    try {
      if (!fs.existsSync(this.filePath)) {
        const fresh = {
          ...DEFAULT_STATE,
          groups: {},
          warnings: {},
          toggles: {},
          updatedAt: Date.now(),
        };
        this._writeToDisk(fresh);
        return fresh;
      }
      const raw = fs.readFileSync(this.filePath, "utf8");
      if (!raw || !raw.trim()) {
        return {
          ...DEFAULT_STATE,
          groups: {},
          warnings: {},
          toggles: {},
          updatedAt: Date.now(),
        };
      }
      const parsed = JSON.parse(raw);
      return {
        ...DEFAULT_STATE,
        ...parsed,
        mode: parsed?.mode === "PRIVATE" ? "PRIVATE" : "PUBLIC",
        prefix: typeof parsed?.prefix === "string" && parsed.prefix.trim() ? parsed.prefix.trim() : config.prefix,
        botName: typeof parsed?.botName === "string" && parsed.botName.trim() ? parsed.botName.trim() : config.botName,
        ownerName:
          typeof parsed?.ownerName === "string" && parsed.ownerName.trim() ? parsed.ownerName.trim() : config.ownerName,
        groups: parsed?.groups && typeof parsed.groups === "object" ? parsed.groups : {},
        warnings: parsed?.warnings && typeof parsed.warnings === "object" ? parsed.warnings : {},
        toggles: parsed?.toggles && typeof parsed.toggles === "object" ? parsed.toggles : {},
      };
    } catch {
      return {
        ...DEFAULT_STATE,
        groups: {},
        warnings: {},
        toggles: {},
        updatedAt: Date.now(),
      };
    }
  }

  _writeToDisk(nextState) {
    fs.mkdirSync(path.dirname(this.filePath), { recursive: true });
    const tmpFile = `${this.filePath}.${process.pid}.${Date.now()}.tmp`;
    fs.writeFileSync(tmpFile, JSON.stringify(nextState, null, 2), "utf8");
    fs.renameSync(tmpFile, this.filePath);
  }

  getState() {
    return {
      ...this.state,
      groups: { ...this.state.groups },
      warnings: { ...this.state.warnings },
      toggles: { ...this.state.toggles },
    };
  }

  setMode(mode) {
    const normalized = String(mode || "").trim().toUpperCase() === "PRIVATE" ? "PRIVATE" : "PUBLIC";
    this.state = {
      ...this.state,
      mode: normalized,
      updatedAt: Date.now(),
    };
    this._writeToDisk(this.state);
    return this.state.mode;
  }

  setPrefix(prefix) {
    const clean = String(prefix || "").trim();
    if (!clean) return this.state.prefix;
    this.state = {
      ...this.state,
      prefix: clean,
      updatedAt: Date.now(),
    };
    this._writeToDisk(this.state);
    return this.state.prefix;
  }

  getGroup(groupId) {
    return this.state.groups[groupId] || { rules: "", antilink: false, badwords: [] };
  }

  setGroup(groupId, patch) {
    const current = this.getGroup(groupId);
    this.state = {
      ...this.state,
      groups: {
        ...this.state.groups,
        [groupId]: { ...current, ...patch },
      },
      updatedAt: Date.now(),
    };
    this._writeToDisk(this.state);
    return this.state.groups[groupId];
  }

  addWarning(scopeId, memberId, limit = 2) {
    const key = `${scopeId}::${memberId}`;
    const current = this.state.warnings[key] || { count: 0, limit };
    const nextCount = current.count + 1;
    this.state = {
      ...this.state,
      warnings: {
        ...this.state.warnings,
        [key]: { count: nextCount, limit: current.limit || limit },
      },
      updatedAt: Date.now(),
    };
    this._writeToDisk(this.state);
    return this.state.warnings[key];
  }

  resetWarnings(scopeId, memberId) {
    const key = `${scopeId}::${memberId}`;
    const nextWarnings = { ...this.state.warnings };
    delete nextWarnings[key];
    this.state = {
      ...this.state,
      warnings: nextWarnings,
      updatedAt: Date.now(),
    };
    this._writeToDisk(this.state);
  }
}

module.exports = { PersistentStore };
