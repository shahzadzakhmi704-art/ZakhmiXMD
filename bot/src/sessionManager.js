function normalizePhone(input) {
  return String(input || "").replace(/[^0-9]/g, "");
}

class SessionManager {
  constructor() {
    this.sockets = new Map();
    this.connected = new Set();
    this.statuses = new Map();
    this.locks = new Map();
  }

  setStatus(phone, status, extra = {}) {
    const clean = normalizePhone(phone);
    const prev = this.statuses.get(clean) || {
      phone: clean,
      status: "disconnected",
      connected: false,
      lastError: null,
      updatedAt: Date.now(),
    };
    const next = {
      ...prev,
      phone: clean,
      status,
      connected: status === "open",
      lastError: extra.lastError !== undefined ? extra.lastError : prev.lastError,
      updatedAt: Date.now(),
    };
    this.statuses.set(clean, next);
    if (next.connected) {
      this.connected.add(clean);
    } else {
      this.connected.delete(clean);
    }
    return next;
  }

  getStatus(phone) {
    const clean = normalizePhone(phone);
    return (
      this.statuses.get(clean) || {
        phone: clean,
        status: "disconnected",
        connected: false,
        lastError: null,
        updatedAt: Date.now(),
      }
    );
  }

  getConnectedCount() {
    return this.connected.size;
  }

  getConnectedList() {
    return Array.from(this.connected);
  }

  runWithLock(phone, fn) {
    const clean = normalizePhone(phone);
    const prev = this.locks.get(clean) || Promise.resolve();
    const next = prev.then(fn, fn);
    this.locks.set(
      clean,
      next.catch(() => {})
    );
    return next;
  }
}

const sessionManager = new SessionManager();

module.exports = {
  SessionManager,
  sessionManager,
  normalizePhone,
};
