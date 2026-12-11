const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");

const { PersistentStore } = require("../src/store");
const {
  ALL_100_COMMANDS,
  execute100Command,
  buildMenuText,
} = require("../src/commands100");
const { parseCommand, handleIncomingMessage } = require("../src/index");

function makeTempStore() {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "shahzad-bot-test-"));
  return new PersistentStore(path.join(tmpDir, "state.json"));
}

test("Exact 100 unique commands exist in registry", () => {
  assert.equal(ALL_100_COMMANDS.length, 100);
  assert.equal(new Set(ALL_100_COMMANDS).size, 100);
});

test("Command parser extracts command, args, and rawArgs", () => {
  const parsed = parseCommand("  .calc 10 + 20  ", ".");
  assert.deepEqual(parsed, {
    command: "calc",
    args: ["10", "+", "20"],
    rawArgs: "10 + 20",
    raw: ".calc 10 + 20",
  });
  assert.equal(parseCommand("hello world", "."), null);
});

test("Menu includes SHAHZAD ZAKHMI 007 and all 100 commands", () => {
  const menu = buildMenuText({
    botName: "Shahzad Zakhmi 007",
    ownerName: "Shahzad MD",
    prefix: ".",
    mode: "PUBLIC",
    uptimeMs: 120000,
    connectedSessions: 2,
    socketConnected: true,
  });
  assert.ok(menu.includes("SHAHZAD ZAKHMI 007"));
  for (const cmd of ALL_100_COMMANDS) {
    assert.ok(menu.includes(`.${cmd}`), `Missing .${cmd} in menu`);
  }
});

test("All 100 commands execute with real handlers", async () => {
  const store = makeTempStore();
  for (const cmd of ALL_100_COMMANDS) {
    const res = await execute100Command({
      command: cmd,
      args: ["test", "arg"],
      rawArgs: "test arg",
      chatId: "123456789@g.us",
      senderId: "923001234567@s.whatsapp.net",
      senderNum: "923001234567",
      isGroup: true,
      isOwner: true,
      isAdmin: true,
      groupMeta: {
        subject: "Test Group",
        participants: [{ id: "923001234567@s.whatsapp.net", admin: "superadmin" }],
      },
      quotedMsg: { key: { remoteJid: "123456789@g.us", id: "MSG1" }, message: { conversation: "sample" } },
      hasMedia: true,
      mediaType: "image",
      store,
      runtime: { startTime: Date.now() - 5000 },
    });
    assert.equal(res.handled, true, `Command .${cmd} should be handled`);
  }
});

test("PRIVATE mode blocks non-owner users and persists across reload", async () => {
  const store = makeTempStore();
  store.setMode("PRIVATE");

  const reloaded = new PersistentStore(store.filePath);
  assert.equal(reloaded.getState().mode, "PRIVATE");

  const blockedRes = await handleIncomingMessage({
    text: ".ping",
    senderId: "923009999999@s.whatsapp.net",
    chatId: "923009999999@s.whatsapp.net",
    isGroup: false,
    isOwner: false,
    isAdmin: false,
  });
  assert.equal(blockedRes.handled, true);
  assert.ok(blockedRes.text.includes("PRIVATE"));
});
