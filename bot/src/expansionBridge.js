const { buildRegistryLookup } = require("./commandRegistry");
const { expansionStore } = require("./expansionStore");
const { executeExpansionCommand } = require("./expansionHandler");
const { downloadMediaFromMsg } = require("./mediaAndCommandsHelper");

function normalizeJidDigits(jid = "") {
  return String(jid || "").split(":")[0].split("@")[0].replace(/[^0-9]/g, "");
}

function getAllExistingCommandNames({
  all100Commands = [],
  shortAliases = {},
  workingMenuCommands = [],
  priorityCommands = new Set(),
  ownerOnlyCommands = new Set(),
} = {}) {
  const set = new Set();

  for (const c of all100Commands) {
    if (c) set.add(String(c).toLowerCase().trim());
  }
  for (const k of Object.keys(shortAliases || {})) {
    set.add(String(k).toLowerCase().trim());
  }
  for (const v of Object.values(shortAliases || {})) {
    if (v) set.add(String(v).toLowerCase().trim());
  }
  for (const c of workingMenuCommands) {
    if (c) set.add(String(c).toLowerCase().trim());
  }
  for (const c of priorityCommands) {
    if (c) set.add(String(c).toLowerCase().trim());
  }
  for (const c of ownerOnlyCommands) {
    if (c) set.add(String(c).toLowerCase().trim());
  }

  return set;
}

function getAvailableExpansionCommands(existingSet = new Set()) {
  const lookup = buildRegistryLookup(existingSet);
  return lookup.list || [];
}

async function runExpansionFromIndex({
  sock,
  chatId,
  msg,
  parsed,
  senderId,
  senderNum,
  isGroup = false,
  isOwner = false,
  isAdmin = false,
  groupMeta = {},
  quotedMsg = null,
  startTime = Date.now(),
  existingCommandSet = new Set(),
}) {
  if (!parsed || !parsed.command) return false;

  const lookup = buildRegistryLookup(existingCommandSet);
  const cmdKey = String(parsed.command || "").toLowerCase().trim();
  if (!lookup.aliasToCanonical.has(cmdKey)) {
    return false;
  }

  const res = await executeExpansionCommand({
    command: cmdKey,
    args: parsed.args || [],
    rawArgs: parsed.rawArgs || "",
    chatId,
    senderId,
    senderNum: senderNum || normalizeJidDigits(senderId),
    isGroup,
    isOwner: Boolean(isOwner),
    isAdmin: Boolean(isAdmin || isOwner),
    groupMeta: groupMeta || {},
    quotedMsg,
    sock,
    startTime,
    existingCommandSet,
    downloadQuotedMedia: async (qMsg) => {
      const targetObj = qMsg?.rawQuotedMessage || qMsg?.message || qMsg;
      if (!targetObj) return null;
      return await downloadMediaFromMsg(targetObj, qMsg?.key || msg?.key);
    },
  });

  if (!res || !res.handled) return false;

  if (Buffer.isBuffer(res.imageBuffer) && res.imageBuffer.length > 0) {
    await sock.sendMessage(
      chatId,
      {
        image: res.imageBuffer,
        caption: res.text || "",
      },
      { quoted: msg }
    );
    return true;
  }

  if (res.text) {
    await sock.sendMessage(
      chatId,
      {
        text: res.text,
        ...(Array.isArray(res.mentions) && res.mentions.length > 0
          ? { mentions: res.mentions }
          : {}),
      },
      { quoted: msg }
    );
    return true;
  }

  return true;
}

module.exports = {
  getAllExistingCommandNames,
  getAvailableExpansionCommands,
  runExpansionFromIndex,
  expansionStore,
};
