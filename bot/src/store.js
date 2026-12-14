const fs = require("fs");
const path = require("path");
const config = require("./config");

class PersistentStore {
  constructor(filePath) {
    this.filePath =
      filePath ||
      process.env.STORE_FILE_PATH ||
      path.join(process.cwd(), "sessions", "store.json");

    fs.mkdirSync(path.dirname(this.filePath), { recursive: true });
    this.state = this._loadInitialState();
  }

  _defaultState() {
    return {
      botName: config.botName || "Shahzad Zakhmi 007",
      ownerName: config.ownerName || "Shahzad MD",
      ownerNumber: String(config.ownerNumber || process.env.OWNER_NUMBER || "").replace(/[^0-9]/g, ""),
      prefix: config.prefix || ".",
      mode: "PUBLIC",
      allowedUsers: [],
      blockedUsers: [],
      toggles: {
        antilink: false,
        antidelete: false,
        autoviewonce: false,
      },
    };
  }

  _loadInitialState() {
    const base = this._defaultState();
    try {
      if (fs.existsSync(this.filePath)) {
        const raw = JSON.parse(fs.readFileSync(this.filePath, "utf8"));
        if (raw && typeof raw === "object") {
          return {
            ...base,
            ...raw,
            allowedUsers: Array.isArray(raw.allowedUsers) ? raw.allowedUsers : base.allowedUsers,
            blockedUsers: Array.isArray(raw.blockedUsers) ? raw.blockedUsers : base.blockedUsers,
            toggles: {
              ...base.toggles,
              ...(raw.toggles && typeof raw.toggles === "object" ? raw.toggles : {}),
            },
          };
        }
      }
    } catch {
      // Fall back to clean default state if file is unreadable
    }
    this._persist(base);
    return base;
  }

  _persist(nextState = this.state) {
    const tmpPath = `${this.filePath}.tmp`;
    fs.writeFileSync(tmpPath, JSON.stringify(nextState, null, 2), "utf8");
    fs.renameSync(tmpPath, this.filePath);
  }

  getState() {
    return {
      ...this.state,
      allowedUsers: [...this.state.allowedUsers],
      blockedUsers: [...this.state.blockedUsers],
      toggles: { ...this.state.toggles },
    };
  }

  updateState(patch = {}) {
    if (!patch || typeof patch !== "object") {
      return this.getState();
    }
    this.state = {
      ...this.state,
      ...patch,
      allowedUsers: Array.isArray(patch.allowedUsers)
        ? [...patch.allowedUsers]
        : this.state.allowedUsers,
      blockedUsers: Array.isArray(patch.blockedUsers)
        ? [...patch.blockedUsers]
        : this.state.blockedUsers,
      toggles: {
        ...this.state.toggles,
        ...(patch.toggles && typeof patch.toggles === "object" ? patch.toggles : {}),
      },
    };
    this._persist(this.state);
    return this.getState();
  }

  setMode(mode) {
    const normalized = String(mode || "").toUpperCase() === "PRIVATE" ? "PRIVATE" : "PUBLIC";
    return this.updateState({ mode: normalized }).mode;
  }

  setPrefix(prefix) {
    const clean = String(prefix || ".").trim() || ".";
    return this.updateState({ prefix: clean }).prefix;
  }

  setToggle(name, value) {
    const key = String(name || "").toLowerCase();
    return this.updateState({
      toggles: {
        ...this.state.toggles,
        [key]: Boolean(value),
      },
    }).toggles;
  }

  allowUser(num) {
    const clean = String(num || "").replace(/[^0-9]/g, "");
    if (!clean) return this.getState().allowedUsers;
    const set = new Set(this.state.allowedUsers);
    set.add(clean);
    return this.updateState({ allowedUsers: Array.from(set) }).allowedUsers;
  }

  disallowUser(num) {
    const clean = String(num || "").replace(/[^0-9]/g, "");
    const next = this.state.allowedUsers.filter((x) => x !== clean);
    return this.updateState({ allowedUsers: next }).allowedUsers;
  }

  blockUser(num) {
    const clean = String(num || "").replace(/[^0-9]/g, "");
    if (!clean) return this.getState().blockedUsers;
    const set = new Set(this.state.blockedUsers);
    set.add(clean);
    return this.updateState({ blockedUsers: Array.from(set) }).blockedUsers;
  }

  unblockUser(num) {
    const clean = String(num || "").replace(/[^0-9]/g, "");
    const next = this.state.blockedUsers.filter((x) => x !== clean);
    return this.updateState({ blockedUsers: next }).blockedUsers;
  }
}

module.exports = { PersistentStore };
