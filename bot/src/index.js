const express = require("express");
const cors = require("cors");
const fs = require("fs");
const path = require("path");
const os = require("os");
const config = require("./config");
const meCmd = require("./commands/me");
const togglesCmd = require("./commands/toggles");
const modeCmd = require("./commands/mode");
const moderationCmd = require("./commands/moderation");

const startTime = Date.now();
let totalCommandsExecuted = 0;

const activeSockets = new Map();
const sentActiveNotice = new Set();

const SESSIONS_ROOT = path.join(process.cwd(), "sessions");
fs.mkdirSync(SESSIONS_ROOT, { recursive: true });

function countStoredSessions() {
  try {
    if (!fs.existsSync(SESSIONS_ROOT)) return 0;
    return fs
      .readdirSync(SESSIONS_ROOT, { withFileTypes: true })
      .filter((entry) => entry.isDirectory()).length;
  } catch {
    return 0;
  }
}

function formatUptime(ms) {
  const totalSeconds = Math.floor(ms / 1000);
  const days = Math.floor(totalSeconds / 86400);
  const hours = Math.floor((totalSeconds % 86400) / 3600);
  const minutes = Math.floor((totalSeconds % 3600) / 60);
  const seconds = totalSeconds % 60;
  return `${days}d ${hours}h ${minutes}m ${seconds}s`;
}

function formatRamUsage() {
  const usedMb = (process.memoryUsage().rss / (1024 * 1024)).toFixed(2);
  const totalGb = (os.totalmem() / (1024 * 1024 * 1024)).toFixed(2);
  return `${usedMb} MB / ${totalGb} GB`;
}

const MENU_SECTIONS = [
  {
    title: "ᴍᴀɪɴ ᴍᴇɴᴜ",
    items: ["ᴏᴡɴᴇʀ", "ɢɪᴛʜᴜʙsᴛᴀʟᴋ", "ᴀʟɪᴠᴇ", "ᴍᴇɴᴜ", "ᴘɪɴɢ", "ʀᴇᴘᴏ", "ʙᴏᴍʙᴇʀ", "ғᴇᴛᴄʜ"],
  },
  {
    title: "ᴏᴡɴᴇʀ ᴍᴇɴᴜ",
    items: [
      "ᴠᴠ",
      "ᴠᴠ2",
      "ᴛᴏᴄʜᴀɴɴᴇʟ",
      "ᴄʜᴊɪᴅ",
      "ғᴜʟʟᴘᴘ",
      "ʟᴇᴀᴠᴇ",
      "ɪᴋ",
      "ɢᴄʙᴀɴ",
      "ʙʟᴏᴄᴋ",
      "ᴜɴʙʟᴏᴄᴋ",
      "ᴍsɢ",
      "ᴀᴜᴛᴏᴄʜʀᴇᴀᴄᴛ",
      "sᴛᴀᴛᴜs",
      "ᴘᴀɪʀ",
      "ᴘᴀʏᴍsɢ",
      "ғᴏʀᴡᴀʀᴅ",
      "ᴄᴏᴜɴᴛx",
      "ᴄᴏᴜɴᴛ",
      "ᴜᴘᴅᴀᴛᴇ",
    ],
  },
  {
    title: "ᴅᴏᴡɴʟᴏᴀᴅ ᴍᴇɴᴜ",
    items: [
      "ᴘʟᴀʏ",
      "ɪsʟᴀᴍɪᴄ",
      "ᴛᴇsᴛɪᴄᴋᴇʀ",
      "ᴀᴘᴋ",
      "ᴄᴀᴘᴄᴜᴛ",
      "ᴅʀᴀᴍᴀ",
      "ғʙ",
      "ɪɢᴅʟ",
      "ᴍᴇᴅɪᴀғɪʀᴇ",
      "ᴍᴇɢᴀᴅʟ",
      "ᴘɪɴᴛᴇʀᴇsᴛ",
      "ᴛᴛᴍᴘ3",
      "ɪɢᴍᴘ3",
      "ᴛɪᴋᴛᴏᴋ",
      "ᴛɪᴋᴛᴏᴋ2",
      "ᴛɪᴋᴛᴏᴋ3",
      "ʏᴛᴘᴏsᴛ",
      "ᴅʀᴀᴍᴀ",
      "ɢɪᴛᴄʟᴏɴᴇ",
      "ᴍᴏᴠɪᴇ",
      "ɴᴀᴀᴛ",
      "ᴘɪɴᴠɪᴅᴇᴏ",
      "sᴘᴏᴛɪғʏ",
      "ᴛsᴛɪᴄᴋᴇʀ",
      "ᴛsᴛɪᴄᴋᴇʀ",
      "ᴛɪᴋᴛᴏᴋsᴇᴀʀᴄʜ",
      "ᴛɪᴋᴛᴏᴋsᴇᴀʀᴄʜ2",
      "ᴛᴛs",
    ],
  },
  {
    title: "ɢʀᴏᴜᴘ ᴍᴇɴᴜ",
    items: [
      "ᴀɴᴛɪʙᴏᴛ",
      "ʙᴏᴛʟɪsᴛ",
      "ᴋɪᴄᴋʙᴏᴛ",
      "ᴀɴᴛɪʙᴏᴛʜᴇʟᴘ",
      "ᴅᴇʟᴇᴛᴇ",
      "ᴅɪsᴍɪssᴀʟʟ",
      "ᴅᴇʟɢᴄsᴛᴀᴛᴜs",
      "ᴜɴᴍᴜᴛᴇ",
      "ᴍᴜᴛᴇ",
      "ᴛᴀɢᴀʟʟ",
      "ᴋɪᴄᴋ",
      "ᴘʀᴏᴍᴏᴛᴇ",
      "ᴅᴇᴍᴏᴛᴇ",
      "ɢᴄᴘᴘ",
      "ʀᴇᴠᴏᴋᴇ",
      "ʟɪɴᴋ",
      "ɢɪɴғᴏ",
      "ᴜᴘᴅᴀᴛᴇɢᴅᴇsᴄ",
      "ᴜᴘᴅᴀᴛᴇɢɴᴀᴍᴇ",
      "ᴘᴏʟʟ",
      "ᴏᴜᴛ",
      "ɴᴇᴡɢᴄ",
      "ᴇɴᴅ",
      "ᴊᴏɪɴ",
      "ɪɴᴠɪᴛᴇ",
      "ᴀᴄᴄᴇᴘᴛᴀʟʟ",
      "ʀᴇᴊᴇᴄᴛᴀʟʟ",
      "ʀᴇǫᴜᴇsᴛs",
      "ᴀᴄᴄᴇᴘᴛ",
      "ʀᴇᴊᴇᴄᴛ",
      "ᴀᴅᴅ",
      "ɢᴄsᴛᴀᴛᴜs",
      "ʜɪᴅᴇᴛᴀɢ",
      "ᴄʜʀᴇᴀᴄᴛ",
      "ᴠᴏᴛᴇ",
      "ᴛᴀɢᴀᴅᴍɪɴs",
      "ʙʀᴏᴀᴅᴄᴀsᴛ",
    ],
  },
  {
    title: "ᴜᴛɪʟɪᴛʏ ᴍᴇɴᴜ",
    items: [
      "ʙᴏᴏᴍ",
      "ᴜᴘᴛɪᴍᴇ",
      "ᴡᴇᴀᴛʜᴇʀ",
      "ᴄᴏɴᴠᴇʀᴛ",
      "sɪᴍᴅᴀᴛᴀ",
      "ʀᴀᴡ",
      "ᴅᴇғɪɴᴇ",
      "ɢᴇᴛɪᴍᴀɢᴇ",
      "ɴᴇᴡs",
      "ᴍᴏᴠɪᴇɪɴғᴏ",
      "ғɪɴᴅ",
      "ᴘʀᴀʏᴛɪᴍᴇ",
      "ᴄᴀᴘᴛɪᴏɴ",
      "ʀᴡ",
      "ᴘʟᴀʏsᴛᴏʀᴇ",
      "sᴛs",
      "ʀs",
      "ss",
      "ᴄᴏᴜɴᴛʀʏɪɴғᴏ",
      "ᴄᴏɴᴠᴇʀᴛ",
      "ʀᴄᴏʟᴏʀ",
      "ʙɪɴᴀʀʏ",
      "ᴅʙɪɴᴀʀʏ",
      "ʙᴀsᴇ64",
      "ᴜɴʙᴀsᴇ64",
      "ᴜʀʟᴇɴᴄᴏᴅᴇ",
      "ᴜʀʟᴅᴇᴄᴏᴅᴇ",
      "ᴛɪᴍᴇɴᴏᴡ",
      "ᴅᴀᴛᴇ",
      "ᴄᴀʟᴄᴜʟᴀᴛᴇ",
      "ᴘᴇʀsᴏɴ",
      "ʀᴇᴀᴅᴍᴏʀᴇ",
      "ᴍsɢ",
      "ʀᴇᴘᴏʀᴛ",
      "ᴛᴇᴍᴘᴍᴀɪʟ",
      "ᴄʜᴇᴄᴋᴍᴀɪʟ",
      "ᴡɪᴋɪᴘᴇᴅɪᴀ",
      "ᴡsᴛᴀʟᴋ",
      "ᴜʀʟ",
      "ᴠɪᴅᴇᴏᴜʀʟ",
    ],
  },
  {
    title: "ᴀᴜᴅɪᴏ ᴍᴇɴᴜ",
    items: ["ᴛᴏᴍᴘ3", "ᴛᴏᴘᴛᴛ", "ᴛᴏᴍᴘ3", "ᴛᴏᴘᴛᴛ"],
  },
  {
    title: "ᴍɪsᴄ ᴍᴇɴᴜ",
    items: ["ʀᴇᴘᴏʀᴛ", "ᴀғᴋ"],
  },
  {
    title: "ᴏᴛʜᴇʀ ᴍᴇɴᴜ",
    items: [
      "ɪᴍɢ",
      "ɪᴍɢ2",
      "ɢᴘᴀss",
      "ɢᴇᴛᴘᴘ",
      "ɢᴇᴛᴘᴘ",
      "ɪᴍɢ",
      "ɪᴍɢ2",
      "ᴍᴇᴇ",
      "sʀᴇᴘᴏ",
      "ɪǫᴄ",
      "ᴛʀᴛ",
    ],
  },
  {
    title: "sᴇᴛᴛɪɴɢs ᴍᴇɴᴜ",
    items: [
      "ᴡᴇʟᴄᴏᴍᴇ",
      "ɢᴏᴏᴅʙʏᴇ",
      "sᴇᴛᴡᴇʟᴄᴏᴍᴇ",
      "sᴇᴛɢᴏᴏᴅʙʏᴇ",
      "ᴀɴᴛɪᴇᴅɪᴛ",
      "ᴇᴅɪᴛᴘᴀᴛʜ",
      "ᴀᴜᴛᴏʀᴇᴀᴅ",
      "ᴀɴᴛɪʟɪɴᴋ",
      "ᴀɴᴛɪᴅᴇʟᴇᴛᴇ",
      "ʀᴇᴄᴏʀᴅɪɴɢ",
      "sᴛᴀᴛᴜsᴠɪᴇᴡ",
      "ᴀᴜᴛᴏʀᴇᴀᴄᴛ",
      "ᴀɴᴛɪᴄᴀʟʟ",
      "ᴀɴᴛɪᴄᴀʟʟᴍsɢ",
      "ᴀᴅᴍɪɴᴀᴄᴛɪᴏɴ",
      "ᴀᴜᴛᴏᴛʏᴘɪɴɢ",
      "ᴏɴʟɪɴᴇ",
      "ᴍᴏᴅᴇ",
      "ᴘʀᴇғɪx",
      "ʙᴏᴛɴᴀᴍᴇ",
      "ᴏᴡɴᴇʀɴᴀᴍᴇ",
      "ᴏᴡɴᴇʀɴᴜᴍʙᴇʀ",
      "ᴅᴇsᴄʀɪᴘᴛɪᴏɴ",
      "ʙᴏᴛᴅᴘ",
      "sᴛɪᴄᴋᴇʀɴᴀᴍᴇ",
      "ᴅᴇʟᴘᴀᴛʜ",
      "ʀᴇᴀᴄᴛᴇᴍᴏᴊɪs",
      "ᴏᴡɴᴇʀᴇᴍᴏᴊɪs",
      "sᴇᴛᴛɪɴɢs",
      "sᴇᴛᴄʜᴀɴɴᴇʟ",
      "ᴍʏᴄʜᴀɴɴᴇʟ",
      "ᴅᴇʟᴄʜᴀɴɴᴇʟ",
      "sᴇᴛʀᴇᴀᴄᴛ",
      "sᴛᴀᴛᴜsᴇᴍᴏᴊɪ",
      "sᴛᴀᴛᴜsʟɪᴋᴇ",
      "ʙᴏᴛᴅᴘ",
      "ᴡᴇʟᴄᴏᴍᴇ",
      "ɢᴏᴏᴅʙʏᴇ",
      "sᴇᴛᴡᴇʟᴄᴏᴍᴇ",
      "sᴇᴛɢᴏᴏᴅʙʏᴇ",
      "ʙᴀɴʟɪsᴛ",
      "ʙᴀɴ",
      "ᴜɴʙᴀɴ",
      "sᴜᴅᴏ",
      "ᴅᴇʟsᴜᴅᴏ",
      "ʟɪsᴛsᴜᴅᴏ",
      "ᴀɴᴛɪᴇᴅɪᴛ",
      "ᴇᴅɪᴛᴘᴀᴛʜ",
      "ᴀᴜᴛᴏʀᴇᴀᴄᴛ",
      "ᴀɴᴛɪʟɪɴᴋ",
      "ᴀɴᴛɪᴅᴇʟᴇᴛᴇ",
      "ʀᴇᴄᴏʀᴅɪɴɢ",
      "sᴛᴀᴛᴜsᴠɪᴇᴡ",
      "ᴀᴜᴛᴏʀᴇᴀᴄᴛ",
      "ᴀɴᴛɪᴄᴀʟʟ",
      "ᴀɴᴛɪᴄᴀʟʟᴍsɢ",
      "ᴀᴅᴍɪɴᴀᴄᴛɪᴏɴ",
      "ᴀᴜᴛᴏᴛʏᴘɪɴɢ",
      "ᴏɴʟɪɴᴇ",
      "ᴍᴏᴅᴇ",
      "ᴘʀᴇғɪx",
      "ʙᴏᴛɴᴀᴍᴇ",
      "ᴏᴡɴᴇʀɴᴀᴍᴇ",
      "ᴏᴡɴᴇʀɴᴜᴍʙᴇʀ",
      "ᴅᴇsᴄʀɪᴘᴛɪᴏɴ",
      "sᴛɪᴄᴋᴇʀɴᴀᴍᴇ",
      "ᴅᴇʟᴘᴀᴛʜ",
      "ʀᴇᴀᴄᴛᴇᴍᴏᴊɪs",
      "ᴏᴡɴᴇʀᴇᴍᴏᴊɪs",
      "sᴇᴛᴛɪɴɢs",
      "ᴀɴᴛɪsᴛᴀᴛᴜs",
      "sᴇᴛsᴛᴀᴛᴜsʀᴇᴀᴄᴛ",
      "ᴀɴᴛɪᴠᴠ",
    ],
  },
  {
    title: "sᴇᴛᴛɪɴɢ ᴍᴇɴᴜ",
    items: [
      "ᴘʀɪᴠᴀᴄʏ",
      "ʙʟᴏᴄᴋʟɪsᴛ",
      "ɢᴇᴛʙɪᴏ",
      "sᴇᴛᴘᴘᴀʟʟ",
      "sᴇᴛᴏɴʟɪɴᴇ",
      "sᴇᴛɴᴀᴍᴇ",
      "ᴜᴘᴅᴀᴛᴇʙɪᴏ",
      "ɢʀᴏᴜᴘsᴘʀɪᴠᴀᴄʏ",
      "ɢᴇᴛᴘʀɪᴠᴀᴄʏ",
    ],
  },
  {
    title: "sᴇᴀʀᴄʜ ᴍᴇɴᴜ",
    items: ["ᴛɪᴋᴛᴏᴋsᴛᴀʟᴋ", "xsᴛᴀʟᴋ", "ʏᴛs", "ʏᴛsᴛᴀʟᴋ"],
  },
  {
    title: "ᴛᴏᴏʟs ᴍᴇɴᴜ",
    items: [
      "ᴄʜᴜᴍɪ",
      "ʟᴏᴀᴅɪɴɢ",
      "ᴄᴅ",
      "ᴡᴛʜʀ",
      "ᴛʏᴘᴇ",
      "sᴘɪɴɴᴇʀ",
      "ʀᴏᴄᴋᴇᴛ",
      "ᴄʟᴏᴄᴋ",
      "ғɪɴɢ",
      "ʜᴀᴘᴘʏ",
      "ʜᴇᴀʀᴛ",
      "ᴀɴɢʀʏ",
      "sᴀᴅ",
      "sʜʏ",
      "ᴍᴏᴏɴ",
      "ᴄᴏɴғᴜsᴇᴅ",
      "ɴɪᴋᴀʟ",
      "ғᴀɴᴄʏ",
      "sᴀᴠᴇᴡᴇʙ",
      "ɴᴘᴍ",
      "sᴛɪᴄᴋᴇʀ",
      "ᴀᴛᴛᴘ",
      "ᴀᴜᴅɪᴏsᴛɪᴄᴋᴇʀ",
      "ᴛɪɴʏ",
      "ᴄʜᴀɪ",
      "ᴜᴘsᴄᴀʟᴇ1",
      "ᴜᴘsᴄᴀʟᴇ2",
      "ᴜᴘsᴄᴀʟᴇ3",
      "ᴜᴘsᴄᴀʟᴇ4",
      "ᴜᴘsᴄᴀʟᴇ5",
      "ᴜᴘsᴄᴀʟᴇ6",
      "ᴜᴘsᴄᴀʟᴇ7",
      "ᴜᴘsᴄᴀʟᴇ8",
      "ᴜᴘsᴄᴀʟᴇ9",
      "ᴜᴘsᴄᴀʟᴇ10",
      "ᴜᴘsᴄᴀʟᴇ11",
      "ᴜᴘsᴄᴀʟᴇ12",
      "ᴜᴘsᴄᴀʟᴇ13",
      "ᴜᴘsᴄᴀʟᴇ14",
      "ᴜᴘsᴄᴀʟᴇ15",
      "ᴜᴘsᴄᴀʟᴇ16",
      "ᴜɴʙʟᴜʀ",
      "ʙʟᴜʀғᴀᴄᴇ",
      "ʀᴇᴍᴏᴠᴇʙɢ",
      "ʀᴇᴍᴏᴠᴇʙɢ2",
      "ʀᴇᴍɪɴɪ",
      "ᴇɴʜᴀɴᴄᴇ1",
      "ᴇɴʜᴀɴᴄᴇ4",
      "ᴇɴʜᴀɴᴄᴇ8",
      "ᴇɴʜᴀɴᴄᴇ16",
      "ᴄᴏʟᴏʀɪᴢᴇ",
      "sᴀᴠᴇᴄᴏɴᴛᴀᴄᴛ",
    ],
  },
  {
    title: "ʀᴇᴀᴅɪɴɢ ᴍᴇɴᴜ",
    items: ["ɴᴏᴠᴇʟ", "ɴᴇxᴛ", "ʙᴀᴄᴋ", "ᴘᴀɢᴇ"],
  },
  {
    title: "ᴍᴏᴅᴇʀᴀᴛɪᴏɴ ᴍᴇɴᴜ",
    items: ["ʙᴀɴ", "ᴜɴʙᴀɴ", "ʙᴀɴʟɪsᴛ", "sᴜᴅᴏ", "ᴅᴇʟsᴜᴅᴏ", "ʟɪsᴛsᴜᴅᴏ"],
  },
  {
    title: "ʜᴀᴄᴋ ᴍᴇɴᴜ",
    items: [
      "ʜᴀᴄᴋ",
      "ᴍᴏʙɪʟᴇʜᴀᴄᴋ",
      "ɪɢʜᴀᴄᴋ",
      "ғʙʜᴀᴄᴋ",
      "ғʙɪʜᴀᴄᴋ",
      "sɴᴀᴘʜᴀᴄᴋ",
      "ʜᴀᴘᴘʏʙɪʀᴛʜᴅᴀʏ",
      "ʀᴀɪɴ",
      "ᴠɪʀᴜs",
      "ʜᴀᴄᴋᴍᴇɴᴜ",
    ],
  },
  {
    title: "ғᴜɴ ᴍᴇɴᴜ",
    items: [
      "ᴄʜᴀʀᴀᴄᴛᴇʀ",
      "ʀɪɴɢᴛᴏɴᴇ",
      "ʀᴀɪɴ",
      "ғɪɢʜᴛ",
      "ᴘᴜᴢᴢʟᴇ",
      "sᴛᴏʀʏ",
      "ᴛʀᴀɴsғᴏʀᴍ",
      "ᴅᴀɴᴄᴇ",
      "ʀᴀᴄᴇ",
      "ᴡᴇᴀᴛʜᴇʀᴄᴀsᴛ",
      "ᴇᴍᴏᴊɪᴍᴇɴᴜ",
      "ᴍᴜᴛʜ",
      "ᴄᴏᴍᴘᴀᴛɪʙɪʟɪᴛʏ",
      "ᴀᴜʀᴀ",
      "ʀᴏᴀsᴛ",
      "8ʙᴀʟʟ",
      "ᴄᴏᴍᴘʟɪᴍᴇɴᴛ",
      "ʟᴏᴠᴇᴛᴇsᴛ",
      "ᴇᴍᴏᴊɪ",
      "ғᴀᴋᴇᴠᴏᴛᴇ",
      "ʟɪᴠᴇᴠᴏᴛᴇ",
      "ғᴀᴋᴇsᴜʙs",
      "ᴡᴇʟᴄᴏᴍᴇᴠᴏᴛᴇ",
      "ᴍᴇᴍʙᴇʀɢʀᴏᴡᴛʜ",
      "ғᴀᴋᴇᴘᴏʟʟ",
      "ᴠᴏᴛᴇʟɪsᴛ",
      "ǫᴜᴏᴛᴇ",
      "ғʟɪʀᴛ",
      "🖕",
      "ᴀᴋᴇʟᴀ",
      "ʙᴇᴡᴀғᴀ",
      "ᴄʜᴀᴋᴋᴀʀ",
      "ᴜʟʟᴜʙᴀɴᴀ",
      "ᴛᴀᴀʟɪʙᴀᴊᴀᴏ",
      "ɴᴇᴇɴᴅᴜʀᴀɪ",
      "ᴄʜᴀᴛᴘᴀᴛᴀ",
      "ᴡᴀɪᴛɪɴɢʀᴏᴏᴍ",
      "ᴛᴀᴊ",
      "ʟᴀғᴀɴɢᴀᴀ",
      "ᴄʜᴏᴄᴏʟᴀᴛᴇᴡᴀʟᴀ",
      "ʙᴀᴀᴛᴋᴀᴀᴛɴᴀ",
      "ᴘᴀʟᴀᴛ",
      "ɢᴀᴀɴᴀsᴜɴᴀᴏ",
      "ʜᴀᴀᴛʜᴛʜᴀᴍɴᴀ",
      "ᴄʜᴜᴘʀᴀʜɴᴀ",
      "ᴘʜᴏᴏʟᴏɴᴋᴀʜᴀᴀʀ",
      "ɢʜᴏᴏʀᴅᴇᴋʜɴᴀ",
      "ʙᴀʜᴀᴀɴᴀ",
      "ᴛᴀʀᴋᴇᴇʙ",
      "ʜᴀssɪᴄʜʜᴜᴘᴀ",
      "ᴍᴏʙɪʟᴇʙᴀɴᴅ",
      "ᴘᴀɢᴀʟᴘᴀɴᴄᴇʀᴛ",
      "ᴡᴀʟʟᴘᴀᴘᴇʀ",
      "ᴅᴏɴᴏʙᴀᴀᴛ",
      "ᴋᴀᴀɴᴘᴀᴋᴀᴅɴᴀ",
      "ᴛᴀǫᴅɪʀ",
      "ᴋᴀᴘᴋᴀᴘɪ",
      "ᴛᴀᴀʀɪғᴄᴏᴍᴍɪᴛ",
      "ᴄᴀᴘᴛɪᴏɴᴄᴏɴᴛᴇsᴛ",
      "ᴢʏᴀᴅᴀsᴏᴄʜᴀ",
      "ɢʜᴀᴢᴀʙ",
      "ᴏɴʟɪɴᴇᴅᴇᴋʜɴᴀ",
      "ᴅᴜsʜᴍᴀɴᴋᴀᴅᴜsʜᴍᴀɴ",
      "ʙᴜʀᴀᴀɴᴀᴍᴀɴᴏ",
      "ᴍɪʀʀᴏʀᴍɪʀʀᴏʀ",
      "ᴍᴇʀᴀʜᴇʀᴏ",
      "ɴᴀᴛᴋʜᴀᴛ",
      "ᴘᴀʀᴇsʜᴀɴ",
      "ɪɴᴛᴇʀᴠɪᴇᴡ",
      "ᴋʜᴇʟᴛᴀᴍᴀᴍ",
      "ʀɪsʜᴛᴀᴘᴀᴋᴋᴀ",
      "ᴘʏᴀᴀʀᴅᴜᴋᴀᴀɴ",
      "ᴢᴀʙᴀᴀɴsᴀᴍʙʜʟᴏ",
      "ᴊʜᴏᴏᴛᴀᴡᴀᴅᴀ",
      "sᴏɴᴀᴡᴀʟᴀ",
      "ɢᴏssɪᴘ",
      "ғᴜɴɴʏʀɪsʜᴛᴇᴅᴀʀ",
      "ᴀᴀɴᴋʜᴇʙᴀɴᴅ",
      "ᴀʟᴠɪᴅᴀɴᴀʜɪ",
      "ʀᴜɴᴍᴜʀᴇᴇᴅ",
      "ᴊᴏᴋᴇ",
      "ʙᴀᴄʜᴀ",
      "ʙᴀᴄʜɪ",
      "ᴘɪᴄᴋᴜᴘ",
      "sʜɪᴘ",
      "ᴅᴀᴅ",
      "ᴍᴏᴍ",
      "sᴏɴ",
      "ᴅᴀᴜɢʜᴛᴇʀ",
      "ʙᴏʏғʀɪᴇɴᴅ",
      "ɢɪʀʟғʀɪᴇɴᴅ",
      "ᴛᴡɪɴ",
      "ᴘᴀʀᴛɴᴇʀ",
      "ʙᴏᴅʏɢᴜᴀʀᴅ",
      "ʙᴏss",
      "ᴇᴍᴘʟᴏʏᴇᴇ",
      "ᴘᴇᴛ",
      "sᴇʀᴠᴀɴᴛ",
      "ɪᴅᴏʟ",
      "ғᴀɴ",
      "ɢʜᴏsᴛ",
      "ᴀɴɢᴇʟ",
      "ᴅᴇᴠɪʟ",
      "ᴋɪɴɢ",
      "ǫᴜᴇᴇɴ",
      "sʟᴀᴠᴇ",
      "ᴍᴀsᴛᴇʀ",
      "ɢᴇɴɪᴜs",
      "ғᴏᴏʟ",
      "ʀɪᴄʜ",
      "ᴘᴏᴏʀ",
      "ʙʜᴀɪ",
      "ʙᴀʜᴀɴ",
      "ᴡɪғᴇ",
      "ʜᴜsʙᴀɴᴅ",
      "ᴄʜᴀᴄʜᴀ",
      "ᴄʜᴀᴄʜɪ",
      "ɴᴀɴᴀ",
      "ɴᴀɴɪ",
      "ᴍᴀᴍᴀ",
      "ᴍᴀᴍɪ",
      "ʙᴇsᴛғʀɪᴇɴᴅ",
      "ᴇɴᴇᴍʏ",
      "ᴄʀᴜsʜ",
      "ᴛᴇᴀᴄʜᴇʀ",
      "sᴛᴜᴅᴇɴᴛ",
      "ʀɪᴠᴀʟ",
      "ɪsʜǫᴍᴇᴛᴇʀ",
      "ᴀɴᴅʜᴀɪsʜǫ",
      "ʟᴀғᴢᴍᴏʜᴀʙʙᴀᴛ",
      "ᴘᴇʜʟɪɴᴀᴢᴀʀ",
      "ᴅɪʟʟᴀɢɪ",
      "ᴋʜᴏᴏʙsᴜʀᴀᴛ",
      "ᴅʜᴀᴅᴋᴀɴ",
      "ᴘᴇʜʟᴀᴀᴋʜᴀᴛ",
      "ᴢɪᴅᴅɪᴅɪʟ",
      "ʏᴀᴀᴅᴀᴀᴛᴀ",
      "ᴛᴀᴜʙᴀᴛᴀᴜʙᴀ",
      "ᴘᴇʜʟᴀᴍᴜʜᴀʙʙᴀᴛ",
      "ᴡᴀғᴀɪᴍᴛɪʜᴀᴀɴ",
      "ᴅᴏɴᴏᴋɪᴋᴀʜᴀɴɪ",
      "ɢᴜʟᴀʙʙʜᴇᴊᴏ",
      "ᴀᴀɴᴋʜᴇɪɴ",
      "sʜᴀʏᴀʀʙᴀɴ",
      "ᴅᴜsʜᴍᴀɴᴅᴏsᴛ",
      "ᴛᴀɴɢᴋᴀʀɴᴀ",
      "sᴍɪʟᴇᴄʜᴜʀᴀᴏ",
      "ᴊᴀᴀɴ",
      "ǫɪsᴍᴀᴛᴡᴀʟᴀ",
      "ᴊʜᴏᴏᴛʜᴘʏᴀᴀʀ",
      "sɪʏᴀᴀɴɪʙᴀᴀᴛ",
      "ᴍᴏʜᴀʙʙᴀᴛǫᴀʀᴢ",
      "ɴᴀᴢᴀʀᴜᴛᴀʀᴀᴏ",
      "ʀᴏᴍᴀɴᴛɪᴄʙᴀᴋᴡᴀᴀs",
      "ᴀᴀsʜɪǫᴀɴᴀᴀᴡᴀʀᴅ",
      "ᴍᴏʜᴀʙʙᴀᴛᴛᴇʀɪ",
      "ᴅɪʟᴋʜᴏʟ",
      "ɢᴜssᴀᴘʏᴀᴀʀ",
      "ᴊᴀsᴏᴏs",
      "ᴛᴀɴɢᴀᴘʜᴀɴᴅᴀ",
      "ᴍᴜғᴛᴀᴅᴠɪᴄᴇ",
      "ɴᴀᴋʜʀᴇʙᴀᴀᴢ",
      "ᴀɴᴏᴋʜᴀᴘʏᴀᴀʀ",
      "ʙʜᴀᴀɢɢᴀʏᴀ",
      "ᴋʜᴜsʜɴᴀsᴇᴇʙɪ",
      "ʀᴏɴᴇᴡᴀʟᴀ",
      "ᴡᴀǫᴛɢᴜᴢᴀʀɴᴀ",
      "ᴄʜᴀɴᴅsᴀ",
      "ᴅᴏsᴛʏᴀᴅɪʟᴅᴀʀ",
      "ɢᴀʟᴀᴛғᴇʜᴍɪ",
      "ᴘᴇʀғᴇᴄᴛᴍᴀᴛᴄʜ",
      "ʀᴀᴀᴢᴋʜᴏʟᴀ",
      "ᴍᴏʜᴀʙʙᴀᴛᴅᴀʀᴊᴀᴀ",
      "ᴅᴜᴀ",
      "ᴋʜᴡᴀᴀʙᴏɴ",
      "ᴅᴀʀᴇ",
      "ᴛʀᴜᴛʜ",
      "sʜᴀʏᴀʀɪ",
      "ɢᴜʀʙᴀᴛ",
      "ɢᴀʀɪʙ",
      "ᴛᴇᴄʜɴᴏʟᴏɢɪᴀ",
      "ᴍᴏᴛɪᴠᴀᴛᴇ",
      "ʀᴇᴘᴇᴀᴛ",
      "ʟᴜʀᴋ",
      "sʜᴏᴏᴛ",
      "sʟᴇᴇᴘ",
      "ᴄʟᴀᴘ",
      "sʜʀᴜɢ",
      "sᴛᴀʀᴇ",
      "ᴡᴀᴠᴇ",
      "ᴘᴏᴋᴇ",
      "ᴄᴏɴғᴜsᴇᴅ",
      "sᴍɪʟᴇ",
      "ᴘᴇᴄᴋ",
      "ᴡɪɴᴋ",
      "sɪᴘ",
      "ʙʟᴜsʜ",
      "sᴍᴜɢ",
      "ᴛɪᴄᴋʟᴇ",
      "ʏᴇᴇᴛ",
      "ᴛʜɪɴᴋ",
      "ʜɪɢʜғɪᴠᴇ",
      "ғᴇᴇᴅ",
      "ᴡᴀɢ",
      "ʙɪᴛᴇ",
      "ᴛᴇᴇʜᴇᴇ",
      "sʜᴏᴄᴋᴇᴅ",
      "ʙʟᴇʜ",
      "ʙᴏʀᴇᴅ",
      "ɴᴏᴍ",
      "ɴʏᴀ",
      "ʏᴀᴡɴ",
      "ғᴀᴄᴇᴘᴀʟᴍ",
      "ᴄᴜᴅᴅʟᴇ",
      "ᴋɪᴄᴋ",
      "ʜᴀᴘᴘʏ",
      "ᴄᴀʀʀʏ",
      "ʜᴜɢ",
      "ᴋᴀʙᴇᴅᴏɴ",
      "ʙᴀᴋᴀ",
      "ʙᴏɴᴋ",
      "ᴘᴀᴛ",
      "ᴀɴɢʀʏ",
      "sᴘɪɴ",
      "sʜᴀᴋᴇ",
      "ʀᴜɴ",
      "ɴᴏᴅ",
      "ɴᴏᴘᴇ",
      "ᴋɪss",
      "ᴅᴀɴᴄᴇ",
      "ᴘᴜɴᴄʜ",
      "ʜᴀɴᴅsʜᴀᴋᴇ",
      "sʟᴀᴘ",
      "ᴄʀʏ",
      "ʟᴀᴘᴘɪʟʟᴏᴡ",
      "ᴘᴏᴜᴛ",
      "ʙʟᴏᴡᴋɪss",
      "ʜᴀɴᴅʜᴏʟᴅ",
      "sᴀʟᴜᴛᴇ",
      "ᴛʜᴜᴍʙsᴜᴘ",
      "ʟᴀᴜɢʜ",
      "ᴛᴀʙʟᴇғʟɪᴘ",
      "ᴋɪᴅs",
      "ᴄɢʀᴛ",
      "ʀᴏʟʟ",
      "ᴄᴏɪɴғʟɪᴘ",
      "ғʟɪᴘ",
      "ᴘɪᴄᴋ",
      "sʜᴀᴘᴀʀ",
      "ʀᴀᴛᴇ",
      "ᴍᴀᴛʀɪx",
      "ғᴏʀᴛᴜɴᴇ",
      "ɢʀᴀᴠɪᴛʏ",
      "ᴇᴄʜᴏ",
      "ɢᴀʟᴀxʏ",
      "ɴɪɴᴊᴀ",
      "sᴘᴀʀᴋʟᴇ",
      "ʀɪᴅᴅʟᴇ",
      "ᴍᴏᴏᴅ",
      "ᴄᴏᴜɴᴛᴅᴏᴡɴ",
      "ᴜɴɪǫᴜᴇᴍᴇɴᴜ",
    ],
  },
  {
    title: "ᴀɪ ᴍᴇɴᴜ",
    items: [
      "ɢᴘᴛ",
      "ɢᴘᴛ4",
      "ɢᴘᴛ4ᴏ",
      "ɢᴘᴛ3",
      "ᴅᴀʟʟᴇ",
      "ᴅᴇᴇᴘsᴇᴇᴋ",
      "ᴅᴇᴇᴘsᴇᴇᴋʀ1",
      "ᴅᴇᴇᴘsᴇᴇᴋᴠ3",
      "ɢᴇᴍɪɴɪ",
      "ɢᴇᴍɪɴɪᴘʀᴏ",
      "ɢᴇᴍᴍᴀ",
      "ᴘᴀʟᴍ",
      "ᴄʟᴀᴜᴅᴇ",
      "ᴄʟᴀᴜᴅᴇ3",
      "sᴏɴɴᴇᴛ",
      "ʜᴀɪᴋᴜ",
      "ʟʟᴀᴍᴀ",
      "ʟʟᴀᴍᴀ2",
      "ʟʟᴀᴍᴀ3",
      "ʟʟᴀᴍᴀ31",
      "ᴄᴏᴅᴇʟʟᴀᴍᴀ",
      "ɢʀᴏᴋ",
      "ɢʀᴏᴋ2",
      "ᴍɪsᴛʀᴀʟ",
      "ᴍɪxᴛʀᴀʟ",
      "ᴄᴏᴅᴇsᴛʀᴀʟ",
      "ᴄᴏᴘɪʟᴏᴛ",
      "ᴘʜɪ",
      "ᴘᴇʀᴘʟᴇxɪᴛʏ",
      "sᴏɴᴀʀ",
      "ǫᴡᴇɴ",
      "ǫᴡᴇɴ2",
      "ʙʟᴀᴄᴋʙᴏx",
      "ʏᴏᴜ",
      "ᴘʜɪɴᴅ",
      "ᴄᴏʜᴇʀᴇ",
      "ᴄᴏᴍᴍᴀɴᴅʀ",
      "ᴊᴀᴍʙᴀ",
      "ʜᴜɢɢɪɴɢғᴀᴄᴇ",
      "ғᴀʟᴄᴏɴ",
      "ᴠɪᴄᴜɴᴀ",
      "ᴀʟᴘᴀᴄᴀ",
      "ᴡɪᴢᴀʀᴅʟᴍ",
      "ᴏᴘᴇɴᴄʜᴀᴛ",
      "ᴢᴇᴘʜʏʀ",
      "ᴅᴏʟᴘʜɪɴ",
      "ɴᴏᴜs",
      "ᴏᴘᴇɴʜᴇʀᴍᴇs",
      "ᴏʀᴄᴀ",
      "sᴛᴀʀʟɪɴɢ",
      "ʏɪ",
      "ᴇʀɴɪᴇ",
      "ɢʟᴍ",
      "ᴋɪᴍɪ",
      "ᴅᴏᴜʙᴀᴏ",
      "ᴍɪɴɪᴍᴀx",
      "ʙᴀɪᴄʜᴜᴀɴ",
      "sᴇɴsᴇ",
      "ʜᴜɴʏᴜᴀɴ",
      "ᴄᴏᴅᴇʀ",
      "sᴛᴀʀᴄᴏᴅᴇʀ",
      "ᴅᴇᴠɪɴ",
      "ᴍɪᴅᴊᴏᴜʀɴᴇʏ",
      "ғʟᴜx",
      "sᴅ",
      "ʟᴇᴏɴᴀʀᴅᴏ",
      "ᴇʟᴇᴠᴇɴ",
      "sᴜɴᴏ",
      "ᴜᴅɪᴏ",
      "ᴘᴏᴇ",
      "ᴄʜᴀʀᴀᴄᴛᴇʀ",
      "ᴊᴀɪʟʙʀᴇᴀᴋ",
      "ɴᴀɴᴏ",
      "ᴀʀᴇɴᴀ",
      "ᴄʜᴀᴛ",
      "ᴀɪᴄʜᴀᴛ",
      "ᴀɪʟɪsᴛ",
      "ᴀɪ",
      "ᴀɪᴠɪᴅᴇᴏ",
      "ᴀɪɪᴍᴀɢᴇ",
      "ɪᴍᴀɢɪɴᴇ",
    ],
  },
  {
    title: "ɪsʟᴀᴍɪᴄ ᴍᴇɴᴜ",
    items: [
      "ᴀᴅʜᴀɴ",
      "ɴᴀᴍᴀᴢ_ᴛɪᴍᴇs",
      "ᴅᴜᴀ_ᴍᴏʀɴɪɴɢ",
      "ᴅᴜᴀ_ᴇᴠᴇɴɪɴɢ",
      "ᴅᴜᴀ_sʟᴇᴇᴘ",
      "ᴅᴜᴀ_ᴡᴀᴋᴇᴜᴘ",
      "ᴅᴜᴀ_ᴇᴀᴛɪɴɢ",
      "ᴅᴜᴀ_ᴛʀᴀᴠᴇʟ",
      "ᴅᴜᴀ_ʀᴀɪɴ",
      "ᴅᴜᴀ_ᴀɴxɪᴇᴛʏ",
      "ᴅᴜᴀ_ᴅɪsᴛʀᴇss",
      "ᴅᴜᴀ_ʜᴀᴊᴀᴛ",
      "ᴅᴜᴀ_ғᴏʀɢɪᴠᴇɴᴇss",
      "ᴅᴜᴀ_ʀɪᴢǫ",
      "ᴅᴜᴀ_ɢᴜɪᴅᴀɴᴄᴇ",
      "ᴅᴜᴀ_ʜᴇᴀʟᴛʜ",
      "ᴢɪᴋʀ_ʟᴀ_ʜᴀᴡʟᴀ",
      "ᴢɪᴋʀ_sᴜʙʜᴀɴᴀʟʟᴀʜɪ_ᴡᴀʙɪʜᴀᴍᴅɪʜɪ",
      "ᴢɪᴋʀ_sᴜʙʜᴀɴᴀʟʟᴀʜɪʟ_ᴀᴢᴇᴇᴍ",
      "ᴢɪᴋʀ_1000",
      "ᴢɪᴋʀ_ᴀsᴛᴀɢʜғɪʀᴜʟʟᴀʜ",
      "ᴢɪᴋʀ_ᴀʟʜᴀᴍᴅᴜʟɪʟʟᴀʜ",
      "ᴢɪᴋʀ_sᴜʙʜᴀɴᴀʟʟᴀʜ",
      "ᴢɪᴋʀ_ᴀʟʟᴀʜᴜᴀᴋʙᴀʀ",
      "ᴢɪᴋʀ_ʟᴀɪʟᴀʜᴀɪʟʟᴀʟʟᴀʜ",
      "ᴢɪᴋʀ_ʟᴀʜᴀᴡʟᴀ",
      "sᴜʀᴀʜ_ғᴀᴛɪʜᴀ",
      "sᴜʀᴀʜ_ғᴀʟᴀǫ",
      "sᴜʀᴀʜ_ɴᴀs",
      "sᴜʀᴀʜ_ᴋᴀғɪʀᴜɴ",
      "sᴜʀᴀʜ_ᴀsʀ",
      "sᴜʀᴀʜ_ᴋᴀᴜᴛʜᴀʀ",
      "ᴀʏᴀᴛᴜʟ_ᴋᴜʀsɪ",
      "sᴜʀᴀʜ_ʏᴀsᴇᴇɴ",
      "sᴜʀᴀʜ_ʀᴀʜᴍᴀɴ",
      "sᴜʀᴀʜ_ᴍᴜʟᴋ",
      "ʜᴀᴅɪᴛʜ_ɢᴏᴏᴅ_ᴍᴏʀᴀʟs",
      "ʜᴀᴅɪᴛʜ_ᴄʟᴇᴀɴʟɪɴᴇss",
      "ʜᴀᴅɪᴛʜ_ᴛʀᴜᴛʜ",
      "ʜᴀᴅɪᴛʜ_ᴘᴀᴛɪᴇɴᴄᴇ",
      "ᴅᴀʀᴏᴏᴅ_sʜᴀʀɪғ",
      "ᴋᴀʟɪᴍᴀ_ᴛᴀʏʏɪʙᴀ",
      "ɪsʟᴀᴍ_ғᴀᴄᴛ",
      "ǫᴜʀᴀɴ_ʀᴇᴍɪɴᴅᴇʀ",
      "ᴘɪʟʟᴀʀs_ɪsʟᴀᴍ",
      "ᴘɪʟʟᴀʀs_ɪᴍᴀɴ",
      "ɪsʟᴀᴍɪᴄ_ᴍᴏɴᴛʜs",
      "ʀᴀᴍᴀᴅᴀɴ_ɪɴғᴏ",
      "ʜᴀᴊᴊ_ɪɴғᴏ",
      "ᴡᴜᴅᴜ_sᴛᴇᴘs",
      "ɴᴀᴍᴀᴢ_sᴛᴇᴘs",
      "ᴊᴜᴍᴍᴀʜ_ɪɴғᴏ",
      "ᴇɪᴅ_ɪɴғᴏ",
      "sʜᴀʙ_ᴇ_ǫᴀᴅʀ",
      "sʜᴀʙ_ᴇ_ʙᴀʀᴀᴛ",
      "ᴅᴀʀᴏᴏᴅ_ɴᴀʀɪʏᴀ",
      "ᴅᴀʀᴏᴏᴅ_sʜᴀᴀғɪ",
      "ᴅᴀʀᴏᴏᴅ_ᴍᴀʜᴀʙʙᴀᴛ",
      "ᴅᴀʀᴏᴏᴅ_ɢʜᴀᴜsɪᴀ",
      "ᴛᴀʜᴀᴊᴊᴜᴅ",
      "ɪsʜʀᴀǫ",
      "ᴄʜᴀsᴛ",
      "ᴀʏᴀᴛ_ᴘʀᴏᴛᴇᴄᴛɪᴏɴ",
      "ʀᴜǫʏᴀ",
      "ɪsʟᴀᴍ_ǫᴜɪᴢ",
      "ǫᴜʀᴀɴ_ɪɴғᴏ",
      "ᴀᴋʜʟᴀǫ",
      "ᴘᴀʀᴇɴᴛs_ᴅᴜᴀ",
      "ɴᴇɪɢʜʙᴏʀ_ʀɪɢʜᴛs",
      "sᴇʜʀɪ_ᴅᴜᴀ",
      "ɪғᴛᴀʀ_ᴅᴜᴀ",
      "ʀᴀᴍᴀᴅᴀɴ_ᴅᴜᴀ",
      "ʜᴀsʙᴜɴᴀʟʟᴀʜ",
      "ʙɪsᴍɪʟʟᴀʜ",
      "ɪɴsʜᴀᴀʟʟᴀʜ",
      "ᴍᴀsʜᴀᴀʟʟᴀʜ",
      "ᴀʟʜᴀᴍᴅᴜʟɪʟʟᴀʜ",
      "sᴜʙʜᴀɴᴀʟʟᴀʜ",
      "ᴀʟʟᴀʜᴜᴀᴋʙᴀʀ",
      "ʟᴀɪʟᴀʜᴀɪʟʟᴀʟʟᴀʜ",
      "ᴀsᴛᴀɢʜғɪʀᴜʟʟᴀʜ",
      "ɪsʟᴀᴍɪᴄ_ǫᴜᴏᴛᴇ",
      "ᴘʀᴏᴘʜᴇᴛ_sᴛᴏʀʏ",
      "sᴀʜᴀʙɪ_sᴛᴏʀʏ",
      "ᴅᴜᴀ_ᴇxᴀᴍ",
      "ᴅᴜᴀ_ᴋᴀᴍʏᴀʙɪ",
      "ᴅᴜᴀ_ᴍᴀʀʀɪᴀɢᴇ",
      "ᴅᴜᴀ_ᴄʜɪʟᴅʀᴇɴ",
      "ᴅᴜᴀ_ʜᴇᴀʟᴛʜ_sʜɪғᴀ",
      "ᴅᴜᴀ_ᴅᴇʙᴛ",
      "ᴅᴜᴀ_ᴇɴᴇᴍʏ",
      "ᴅᴜᴀ_ᴍᴀᴊʟɪs",
      "ᴅᴜᴀ_ᴋʜᴀᴛᴍ",
      "ᴅᴜᴀ_ɢᴇɴᴇʀᴀʟ",
      "ᴘʀᴏᴘʜᴇᴛɴᴀᴍᴇs",
      "ᴀʟʟᴀʜɴᴀᴍᴇs",
    ],
  },
  {
    title: "ᴀɴɪᴍᴇ ᴍᴇɴᴜ",
    items: [
      "ᴀɴɪᴍᴇᴄᴏᴜᴘʟᴇ1",
      "ᴀɴɪᴍᴇᴄᴏᴜᴘʟᴇ2",
      "ᴀɴɪᴍᴇᴄᴏᴜᴘʟᴇ3",
      "ᴀɴɪᴍᴇᴄᴏᴜᴘʟᴇ4",
      "ᴀɴɪᴍᴇᴄᴏᴜᴘʟᴇ5",
      "ᴀɴɪᴍᴇᴄᴏᴜᴘʟᴇ6",
      "ᴀɴɪᴍᴇᴄᴏᴜᴘʟᴇ7",
      "ᴀɴɪᴍᴇᴄᴏᴜᴘʟᴇ8",
      "ᴀɴɪᴍᴇᴄᴏᴜᴘʟᴇ9",
      "ᴀɴɪᴍᴇᴄᴏᴜᴘʟᴇ10",
      "ᴀɴɪᴍᴇᴄᴏᴜᴘʟᴇ11",
      "ᴀɴɪᴍᴇᴄᴏᴜᴘʟᴇ12",
      "ᴀɴɪᴍᴇᴄᴏᴜᴘʟᴇ13",
      "ᴀɴɪᴍᴇᴄᴏᴜᴘʟᴇ14",
      "ᴀɴɪᴍᴇᴄᴏᴜᴘʟᴇ15",
      "ᴀɴɪᴍᴇᴄᴏᴜᴘʟᴇ16",
      "ᴀɴɪᴍᴇᴄᴏᴜᴘʟᴇ17",
      "ᴀɴɪᴍᴇᴄᴏᴜᴘʟᴇ18",
      "ᴀɴɪᴍᴇᴄᴏᴜᴘʟᴇ19",
      "ᴀɴɪᴍᴇᴄᴏᴜᴘʟᴇ20",
      "ᴀɴɪᴍᴇᴄᴏᴜᴘʟᴇ21",
      "ᴀɴɪᴍᴇᴄᴏᴜᴘʟᴇ22",
      "ᴀɴɪᴍᴇᴄᴏᴜᴘʟᴇ23",
      "ᴀɴɪᴍᴇᴄᴏᴜᴘʟᴇ24",
      "ᴀɴɪᴍᴇᴄᴏᴜᴘʟᴇ25",
      "ᴀɴɪᴍᴇɢɪʀʟ1",
      "ᴀɴɪᴍᴇɢɪʀʟ2",
      "ᴀɴɪᴍᴇɢɪʀʟ3",
      "ᴀɴɪᴍᴇɢɪʀʟ4",
      "ᴀɴɪᴍᴇɢɪʀʟ5",
      "ᴀɴɪᴍᴇɢɪʀʟ6",
      "ᴀɴɪᴍᴇɢɪʀʟ7",
      "ᴀɴɪᴍᴇɢɪʀʟ8",
      "ᴀɴɪᴍᴇɢɪʀʟ9",
      "ᴀɴɪᴍᴇɢɪʀʟ10",
      "ᴀɴɪᴍᴇɢɪʀʟ11",
      "ᴀɴɪᴍᴇɢɪʀʟ12",
      "ᴀɴɪᴍᴇɢɪʀʟ13",
      "ᴀɴɪᴍᴇɢɪʀʟ14",
      "ᴀɴɪᴍᴇɢɪʀʟ15",
      "ᴀɴɪᴍᴇɢɪʀʟ16",
      "ᴀɴɪᴍᴇɢɪʀʟ17",
      "ᴀɴɪᴍᴇɢɪʀʟ18",
      "ᴀɴɪᴍᴇɢɪʀʟ19",
      "ᴀɴɪᴍᴇɢɪʀʟ20",
      "ᴀɴɪᴍᴇɢɪʀʟ21",
      "ᴀɴɪᴍᴇɢɪʀʟ22",
      "ᴀɴɪᴍᴇᴡᴀʟʟᴘᴀᴘᴇʀ1",
      "ᴀɴɪᴍᴇᴡᴀʟʟᴘᴀᴘᴇʀ2",
      "ᴀɴɪᴍᴇᴡᴀʟʟᴘᴀᴘᴇʀ3",
      "ᴀɴɪᴍᴇᴡᴀʟʟᴘᴀᴘᴇʀ4",
      "ᴀɴɪᴍᴇᴡᴀʟʟᴘᴀᴘᴇʀ5",
      "ᴀɴɪᴍᴇᴡᴀʟʟᴘᴀᴘᴇʀ6",
      "ᴀɴɪᴍᴇᴡᴀʟʟᴘᴀᴘᴇʀ7",
      "ᴀɴɪᴍᴇᴡᴀʟʟᴘᴀᴘᴇʀ8",
      "ᴀɴɪᴍᴇᴡᴀʟʟᴘᴀᴘᴇʀ9",
      "ᴀɴɪᴍᴇᴡᴀʟʟᴘᴀᴘᴇʀ10",
      "ᴀɴɪᴍᴇᴡᴀʟʟᴘᴀᴘᴇʀ11",
      "ᴀɴɪᴍᴇᴡᴀʟʟᴘᴀᴘᴇʀ12",
      "ᴀɴɪᴍᴇᴡᴀʟʟᴘᴀᴘᴇʀ13",
      "ᴀɴɪᴍᴇᴡᴀʟʟᴘᴀᴘᴇʀ14",
      "ᴀɴɪᴍᴇᴡᴀʟʟᴘᴀᴘᴇʀ15",
      "ᴀɴɪᴍᴇᴡᴀʟʟᴘᴀᴘᴇʀ16",
      "ᴀɴɪᴍᴇᴡᴀʟʟᴘᴀᴘᴇʀ17",
      "ᴀɴɪᴍᴇᴡᴀʟʟᴘᴀᴘᴇʀ18",
      "ᴀɴɪᴍᴇᴡᴀʟʟᴘᴀᴘᴇʀ19",
      "ᴀɴɪᴍᴇᴡᴀʟʟᴘᴀᴘᴇʀ20",
    ],
  },
  {
    title: "ʙᴏʏᴅᴘ ᴍᴇɴᴜ",
    items: Array.from({ length: 22 }, (_, i) => `ʙᴏʏᴅᴘ${i + 1}`),
  },
  {
    title: "ᴄʜᴀɴɴᴇʟ ᴍᴇɴᴜ",
    items: ["ᴄᴛᴇsᴛ"],
  },
  {
    title: "ᴄᴏᴜᴘʟᴇᴅᴘ ᴍᴇɴᴜ",
    items: Array.from({ length: 22 }, (_, i) => `ᴄᴏᴜᴘʟᴇᴅᴘ${i + 1}`),
  },
  {
    title: "sᴏᴜɴᴅ ᴍᴇɴᴜ",
    items: [
      "sᴏᴜɴᴅ",
      ...Array.from({ length: 15 }, (_, i) => `sᴏᴜɴᴅ${i + 2}`),
    ],
  },
  {
    title: "ɢɪʀʟᴅᴘ ᴍᴇɴᴜ",
    items: Array.from({ length: 22 }, (_, i) => `ɢɪʀʟᴅᴘ${i + 1}`),
  },
  {
    title: "ʜᴀʏᴀ sᴏɴɢ ᴍᴇɴᴜ",
    items: [
      "ʜᴀʏᴀsᴏɴɢ",
      ...Array.from({ length: 10 }, (_, i) => `ʜᴀʏᴀsᴏɴɢ${i + 1}`),
      "ʜᴀʏᴀ",
      ...Array.from({ length: 10 }, (_, i) => `ʜᴀʏᴀ${i + 1}`),
      "ʜsᴏɴɢ",
      ...Array.from({ length: 10 }, (_, i) => `ʜsᴏɴɢ${i + 1}`),
    ],
  },
  {
    title: "ᴡʜᴀᴛsᴀᴘᴘ ᴍᴇɴᴜ",
    items: ["ᴄɪᴅ"],
  },
  {
    title: "ᴜɴʙᴀɴ ᴍᴇɴᴜ",
    items: [
      "ᴜɴʙᴀɴ",
      ...Array.from({ length: 47 }, (_, i) => `ᴜɴʙᴀɴ${i + 2}`),
      "ᴜɴʙᴀɴʟɪsᴛ",
      "ᴜɴʙᴀɴɢᴜɪᴅᴇ",
    ],
  },
];

function buildMainMenu({
  totalUsers = 0,
  activeSessions = countStoredSessions(),
  serverStatus = "ACTIVE",
  mode = "public",
}) {
  const lines = [
    config.botName || "Shahzad MD🚩",
    "",
    "                     *بِسْمِ اللّٰہِ الرَّحْمٰنِ الرَّحِیمِ*",
    "                    *اِیَّاکَ نَعۡبُدُ وَ اِیَّاکَ نَسۡتَعِیۡنُ* ☝️",
    "",
    "━━━〔 ✦sʏsᴛᴇᴍ ɪɴғᴏ✦ 〕━━━",
    "",
    `│ 🤖 ʙᴏᴛ ɴᴀᴍᴇ : ${config.botName || "Shahzad MD🚩"}`,
    `│ 👤 ᴏᴡɴᴇʀ :  ${config.ownerName || "Shahzad 🚩"}`,
    `│ ⏱️ ᴜᴘᴛɪᴍᴇ : ${formatUptime(Date.now() - startTime)}`,
    `│ 📜 ᴄᴍᴅs   : ${totalCommandsExecuted || 989}`,
    `│ 🌐 ᴍᴏᴅᴇ   : ${mode}`,
    `│ 💻 ᴘʟᴀᴛғᴏʀᴍ: ${os.platform() === "linux" ? "Linux" : os.platform()}`,
    `│ 🖥️ ʀᴀᴍ    : ${formatRamUsage()}`,
    `│🟢 sᴛᴀᴛᴜs : ${serverStatus}`,
    "",
    "──────────────",
  ];

  for (const section of MENU_SECTIONS) {
    lines.push("");
    lines.push(` ━━━〔 ✦ ${section.title} ✦ 〕━━━`);
    lines.push("");
    for (const cmd of section.items) {
      lines.push(`│  •  ${cmd}`);
    }
    lines.push("");
    lines.push("─────────────");
  }

  lines.push("");
  lines.push("> *✨ ᴘᴏᴡᴇʀᴇᴅ ʙʏ Shahzad Zahkmi✨*");

  return lines.join("\n");
}

function parseCommand(rawText, prefix = config.prefix || ".") {
  if (!rawText || typeof rawText !== "string") return null;
  const trimmed = rawText.trim();
  if (!trimmed.startsWith(prefix)) return null;

  const withoutPrefix = trimmed.slice(prefix.length).trim();
  if (!withoutPrefix) return null;

  const parts = withoutPrefix.split(/\s+/);
  const command = parts[0].toLowerCase();
  const args = parts.slice(1);

  return { command, args, raw: trimmed };
}

function getCommandReactionEmoji(command = "") {
  const cmd = String(command || "").toLowerCase();
  if (cmd === "menu" || cmd === "m") return "👑";
  if (cmd === "ping") return "⚡";
  if (cmd === "me" || cmd === "mee" || cmd === "owner") return "👤";
  if (cmd === "mode" || cmd === "public" || cmd === "private") return "🔐";
  if (
    cmd === "toggle" ||
    cmd === "toggles" ||
    cmd === "on" ||
    cmd === "off" ||
    cmd === "settings"
  ) {
    return "🎛️";
  }
  if (
    cmd === "ban" ||
    cmd === "unban" ||
    cmd === "kick" ||
    cmd === "warn" ||
    cmd === "mute" ||
    cmd === "unmute" ||
    cmd === "promote" ||
    cmd === "demote" ||
    cmd === "del" ||
    cmd === "delete" ||
    cmd === "gcban" ||
    cmd === "block" ||
    cmd === "unblock"
  ) {
    return "🛡️";
  }
  return "✨";
}

async function runCommandHandler(mod, payload) {
  if (!mod) return null;
  const fn =
    typeof mod === "function"
      ? mod
      : mod.handleMeCommand ||
        mod.handleToggleCommand ||
        mod.handleModeCommand ||
        mod.handleModerationCommand ||
        mod.default;
  if (typeof fn !== "function") return null;
  return await fn(payload);
}

async function handleIncomingMessage({
  text,
  senderId,
  chatId,
  isGroup = false,
  isOwner = false,
  isAdmin = false,
  groupMeta = {},
  stats = {},
  userSettings = {},
  modSettings = {},
}) {
  const parsed = parseCommand(text, config.prefix || ".");
  if (!parsed) {
    return { handled: false };
  }

  totalCommandsExecuted += 1;
  const reactionEmoji = getCommandReactionEmoji(parsed.command);

  if (parsed.command === "menu" || parsed.command === "m") {
    return {
      handled: true,
      type: "menu",
      reactionEmoji,
      imageUrl: config.officialDpUrl,
      channelJid: config.channelJid,
      channelUrl: config.officialChannelUrl,
      text: buildMainMenu({
        ...stats,
        activeSessions: countStoredSessions(),
      }),
      to: chatId,
      senderId,
      isGroup,
    };
  }

  if (parsed.command === "ping") {
    return {
      handled: true,
      type: "text",
      reactionEmoji,
      text: `⚡ *${config.botName || "Shahzad MD🚩"}* is active and running.`,
      to: chatId,
    };
  }

  if (parsed.command === "me") {
    const meRes = await runCommandHandler(meCmd, {
      args: parsed.args,
      userSettings,
      chatId,
      senderId,
    });
    if (meRes) {
      return {
        ...meRes,
        handled: true,
        reactionEmoji: meRes.reactionEmoji || reactionEmoji,
      };
    }
  }

  const modeRes = await runCommandHandler(modeCmd, {
    command: parsed.command,
    args: parsed.args,
    chatId,
    senderId,
    userSettings,
  });
  if (modeRes && modeRes.handled) {
    return {
      ...modeRes,
      reactionEmoji: modeRes.reactionEmoji || reactionEmoji,
    };
  }

  const toggleRes = await runCommandHandler(togglesCmd, {
    command: parsed.command,
    args: parsed.args,
    chatId,
    senderId,
  });
  if (toggleRes && toggleRes.handled) {
    return {
      ...toggleRes,
      reactionEmoji: toggleRes.reactionEmoji || reactionEmoji,
    };
  }

  const modRes = await runCommandHandler(moderationCmd, {
    command: parsed.command,
    args: parsed.args,
    chatId,
    senderId,
    isGroup,
    isOwner,
    isAdmin,
    groupMeta,
    modSettings,
  });
  if (modRes && modRes.handled) {
    return {
      ...modRes,
      reactionEmoji: modRes.reactionEmoji || reactionEmoji,
    };
  }

  return {
    handled: true,
    type: "text",
    reactionEmoji,
    text: `⚙️ کمانڈ *${config.prefix || "."}${parsed.command}* موصول ہوئی۔`,
    to: chatId,
  };
}

function extractMessageText(msg) {
  const m = msg?.message;
  if (!m) return "";
  return (
    m.conversation ||
    m.extendedTextMessage?.text ||
    m.imageMessage?.caption ||
    m.videoMessage?.caption ||
    m.buttonsResponseMessage?.selectedButtonId ||
    m.listResponseMessage?.singleSelectReply?.selectedRowId ||
    ""
  );
}

function normalizeJidUser(jid = "") {
  return String(jid).split(":")[0].split("@")[0].replace(/[^0-9]/g, "");
}

function buildForwardContextInfo(result = {}) {
  const targetUrl =
    result.channelUrl ||
    config.officialChannelUrl ||
    "https://whatsapp.com";

  const info = {
    isForwarded: true,
    forwardingScore: 999,
    externalAdReply: {
      title: config.botName || "Shahzad MD🚩",
      body: config.ownerName || "Shahzad Zakhmi 007",
      mediaType: 1,
      sourceUrl: targetUrl,
      renderLargerThumbnail: false,
    },
  };

  if (result.channelJid || config.channelJid) {
    info.forwardedNewsletterMessageInfo = {
      newsletterJid: result.channelJid || config.channelJid,
      newsletterName: config.botName || "Shahzad MD🚩",
      serverMessageId: 1,
    };
  }

  return info;
}

async function sendBotActiveNotice(sock, cleanNumber) {
  const noticeKey = `${cleanNumber}:${sock?.user?.id || ""}`;
  if (sentActiveNotice.has(noticeKey)) return;
  sentActiveNotice.add(noticeKey);

  const selfUserId = sock?.user?.id;
  const targetJid = selfUserId
    ? `${normalizeJidUser(selfUserId)}@s.whatsapp.net`
    : `${cleanNumber}@s.whatsapp.net`;

  const activeText = [
    "🟢 *ZAKHMI XMD BOT ACTIVE*",
    "بِسْمِ اللّٰہِ الرَّحْمٰنِ الرَّحِیمِ",
    "",
    `• *Number:* +${cleanNumber}`,
    `• *Version:* ${config.version || "007 V1.0"}`,
    "• *Status:* Connected & Active",
    "",
    "اب آپ اپنے نمبر، کسی بھی چیٹ یا گروپ میں کمانڈ استعمال کر سکتے ہیں۔",
  ].join("\n");

  const dpUrl = config.officialDpUrl;
  if (dpUrl && typeof dpUrl === "string" && dpUrl.startsWith("http")) {
    try {
      await sock.sendMessage(targetJid, {
        image: { url: dpUrl },
        caption: activeText,
        contextInfo: buildForwardContextInfo({ imageUrl: dpUrl }),
      });
      return;
    } catch (err) {
      console.error(`[ZakhmiXMD] DP send failed for ${cleanNumber}:`, err.message);
    }
  }

  try {
    await sock.sendMessage(targetJid, {
      text: activeText,
      contextInfo: buildForwardContextInfo({}),
    });
  } catch (err) {
    console.error(`[ZakhmiXMD] Active message failed for ${cleanNumber}:`, err.message);
  }
}

async function attachMessageListener(sock, cleanNumber) {
  sock.ev.on("messages.upsert", async ({ messages, type }) => {
    if (type !== "notify" && type !== "append") return;
    if (!Array.isArray(messages)) return;

    for (const msg of messages) {
      try {
        if (!msg?.message || !msg?.key) continue;
        if (msg.message.reactionMessage) continue;

        const chatId = msg.key.remoteJid;
        if (!chatId || chatId === "status@broadcast") continue;

        const text = extractMessageText(msg).trim();
        if (!text) continue;

        const isGroup = chatId.endsWith("@g.us");
        const senderId = isGroup
          ? msg.key.participant || sock?.user?.id || chatId
          : msg.key.fromMe
          ? sock?.user?.id || chatId
          : chatId;

        const senderNum = normalizeJidUser(senderId);
        const ownerNum = normalizeJidUser(config.ownerNumber || cleanNumber);
        const isOwner = Boolean(
          msg.key.fromMe || (senderNum && senderNum === ownerNum)
        );

        let groupMeta = {};
        let isAdmin = isOwner;

        if (isGroup && typeof sock.groupMetadata === "function") {
          try {
            groupMeta = await sock.groupMetadata(chatId);
            const participants = groupMeta?.participants || [];
            const match = participants.find(
              (p) => normalizeJidUser(p.id) === senderNum
            );
            if (match && (match.admin === "admin" || match.admin === "superadmin")) {
              isAdmin = true;
            }
          } catch {
            // ignore groupMetadata error
          }
        }

        const result = await handleIncomingMessage({
          text,
          senderId,
          chatId,
          isGroup,
          isOwner,
          isAdmin,
          groupMeta,
        });

        if (!result || !result.handled) continue;

        if (result.reactionEmoji) {
          try {
            await sock.sendMessage(chatId, {
              react: {
                text: result.reactionEmoji,
                key: msg.key,
              },
            });
          } catch {
            // ignore reaction error
          }
        }

        const forwardCtx = buildForwardContextInfo(result);

        if (result.type === "menu" && result.imageUrl) {
          try {
            await sock.sendMessage(
              chatId,
              {
                image: { url: result.imageUrl },
                caption: result.text,
                contextInfo: forwardCtx,
              },
              { quoted: msg }
            );
            continue;
          } catch {
            // fallback to text if image fails
          }
        }

        await sock.sendMessage(
          chatId,
          {
            text: result.text,
            contextInfo: forwardCtx,
          },
          { quoted: msg }
        );
      } catch (err) {
        console.error(
          `[ZakhmiXMD] Message handling error (${cleanNumber}):`,
          err.message
        );
      }
    }
  });
}

async function startOrPairWhatsAppSession(phoneNumber, { wantCode = false } = {}) {
  const cleanNumber = String(phoneNumber || "").replace(/[^0-9]/g, "");
  if (!cleanNumber || cleanNumber.length < 8) {
    throw new Error(
      "ملک کے کوڈ کے ساتھ درست واٹس ایپ نمبر لکھیں (مثلاً 923001234567)۔"
    );
  }

  let baileys;
  try {
    baileys = require("@whiskeysockets/baileys");
  } catch {
    throw new Error(
      "اصل واٹس ایپ کنکشن کے لیے package.json میں @whiskeysockets/baileys انسٹال ہونا ضروری ہے۔"
    );
  }

  const makeWASocket = baileys.default || baileys.makeWASocket;
  const {
    useMultiFileAuthState,
    fetchLatestBaileysVersion,
    DisconnectReason,
  } = baileys;

  const existingSock = activeSockets.get(cleanNumber);
  if (existingSock) {
    try {
      existingSock.ev.removeAllListeners();
      existingSock.end(undefined);
    } catch {
      // ignore cleanup error
    }
    activeSockets.delete(cleanNumber);
  }

  const sessionDir = path.join(SESSIONS_ROOT, cleanNumber);
  fs.mkdirSync(sessionDir, { recursive: true });

  const { state, saveCreds } = await useMultiFileAuthState(sessionDir);
  const { version } = await fetchLatestBaileysVersion();

  const sock = makeWASocket({
    version,
    auth: state,
    printQRInTerminal: false,
    browser: ["Ubuntu", "Chrome", "20.0.04"],
  });

  activeSockets.set(cleanNumber, sock);
  attachMessageListener(sock, cleanNumber);

  sock.ev.on("creds.update", saveCreds);

  sock.ev.on("connection.update", async (update) => {
    const { connection, lastDisconnect } = update || {};
    if (connection === "open") {
      console.log(`[ZakhmiXMD] WhatsApp linked & online for ${cleanNumber}`);
      await sendBotActiveNotice(sock, cleanNumber);
    } else if (connection === "close") {
      const statusCode =
        lastDisconnect?.error?.output?.statusCode ||
        lastDisconnect?.error?.statusCode;
      const shouldReconnect = statusCode !== DisconnectReason?.loggedOut;

      activeSockets.delete(cleanNumber);
      sentActiveNotice.delete(`${cleanNumber}:${sock?.user?.id || ""}`);

      if (shouldReconnect && sock.authState?.creds?.registered) {
        console.log(`[ZakhmiXMD] Reconnecting session for ${cleanNumber}...`);
        startOrPairWhatsAppSession(cleanNumber, { wantCode: false }).catch((err) => {
          console.error(
            `[ZakhmiXMD] Reconnect failed for ${cleanNumber}:`,
            err.message
          );
        });
      } else if (statusCode === DisconnectReason?.loggedOut) {
        console.log(`[ZakhmiXMD] Session logged out for ${cleanNumber}`);
      }
    }
  });

  if (sock.authState?.creds?.registered) {
    return "ALREADY_CONNECTED";
  }

  if (!wantCode) {
    return "STARTED";
  }

  await new Promise((resolve) => setTimeout(resolve, 2000));

  const rawCode = await sock.requestPairingCode(cleanNumber);
  const formatted = String(rawCode || "")
    .replace(/[^A-Z0-9]/gi, "")
    .toUpperCase();

  if (!formatted) {
    throw new Error("واٹس ایپ سرور سے پیرنگ کوڈ نہیں مل سکا۔ دوبارہ کوشش کریں۔");
  }

  return formatted.length === 8
    ? `${formatted.slice(0, 4)}-${formatted.slice(4)}`
    : formatted;
}

async function requestRealWhatsAppPairingCode(phoneNumber) {
  return startOrPairWhatsAppSession(phoneNumber, { wantCode: true });
}

function restoreSavedSessions() {
  try {
    const entries = fs.readdirSync(SESSIONS_ROOT, { withFileTypes: true });
    for (const entry of entries) {
      if (!entry.isDirectory()) continue;
      const phone = entry.name.replace(/[^0-9]/g, "");
      if (phone.length >= 8) {
        startOrPairWhatsAppSession(phone, { wantCode: false }).catch((err) => {
          console.error(`[ZakhmiXMD] Could not restore ${phone}:`, err.message);
        });
      }
    }
  } catch (err) {
    console.error("[ZakhmiXMD] Session restore scan failed:", err.message);
  }
}

function createWebServer() {
  const app = express();
  app.use(cors());
  app.use(express.json());
  app.use(express.urlencoded({ extended: true }));

  app.get("/health", (req, res) => {
    res.status(200).json({
      status: "ok",
      bot: config.botName || "Shahzad MD🚩",
      version: config.version || "007 V1.0",
      activeSessions: countStoredSessions(),
      uptime: formatUptime(Date.now() - startTime),
    });
  });

  app.post("/api/pair", async (req, res) => {
    try {
      const { phone } = req.body || {};
      const code = await requestRealWhatsAppPairingCode(phone);

      if (code === "ALREADY_CONNECTED") {
        return res.json({
          success: true,
          code: "CONNECTED",
          activeSessions: countStoredSessions(),
          message: "یہ نمبر پہلے سے واٹس ایپ کے ساتھ منسلک اور فعال ہے۔",
        });
      }

      return res.json({
        success: true,
        code,
        activeSessions: countStoredSessions(),
        message:
          "کوڈ تیار ہو گیا ہے۔ فوراً واٹس ایپ میں Linked Devices > Link with phone number میں لگائیں۔",
      });
    } catch (err) {
      return res.status(400).json({
        success: false,
        message: err.message || "پیرنگ کوڈ بنانے میں مسئلہ پیش آیا۔",
      });
    }
  });

  app.get("/", (req, res) => {
    const sessionCount = countStoredSessions();
    res.setHeader("Content-Type", "text/html; charset=utf-8");
    res.send(`<!DOCTYPE html>
<html lang="ur" dir="rtl">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>ZakhmiXMD — Public Pairing</title>
  <link rel="preconnect" href="https://fonts.googleapis.com">
  <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
  <link href="https://fonts.googleapis.com/css2?family=Noto+Nastaliq+Urdu:wght@400;600;700&family=Plus+Jakarta+Sans:wght@500;600;700;800&display=swap" rel="stylesheet">
  <style>
    :root {
      --bg-dark: #050811;
      --bg-mid: #0c1326;
      --glass: rgba(14, 22, 44, 0.84);
      --line: rgba(124, 58, 237, 0.3);
      --cyan-line: rgba(34, 211, 238, 0.42);
      --text: #f8fafc;
      --muted: #94a3b8;
      --v1: #7c3aed;
      --v2: #06b6d4;
      --ok: #34d399;
      --err: #fb7185;
    }

    * { box-sizing: border-box; margin: 0; padding: 0; }

    body {
      min-height: 100vh;
      font-family: 'Plus Jakarta Sans', 'Noto Nastaliq Urdu', sans-serif;
      background:
        radial-gradient(circle at 14% 16%, rgba(124, 58, 237, 0.32), transparent 42%),
        radial-gradient(circle at 86% 84%, rgba(6, 182, 212, 0.25), transparent 44%),
        linear-gradient(155deg, var(--bg-dark), var(--bg-mid));
      color: var(--text);
      display: flex;
      align-items: center;
      justify-content: center;
      padding: 20px;
      overflow-x: hidden;
    }

    .frame {
      width: 100%;
      max-width: 440px;
      background: var(--glass);
      backdrop-filter: blur(22px);
      border: 1px solid var(--line);
      border-radius: 28px;
      padding: 26px 22px;
      box-shadow: 0 25px 75px rgba(0, 0, 0, 0.65);
    }

    .header-top {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 10px;
      margin-bottom: 16px;
    }

    .chip {
      display: inline-flex;
      align-items: center;
      gap: 8px;
      padding: 6px 13px;
      border-radius: 999px;
      background: rgba(124, 58, 237, 0.18);
      border: 1px solid rgba(167, 139, 250, 0.35);
      font-size: 12px;
      font-weight: 700;
      color: #e9d5ff;
    }

    .dot {
      width: 8px;
      height: 8px;
      border-radius: 50%;
      background: var(--ok);
      box-shadow: 0 0 10px var(--ok);
    }

    .ver-tag {
      font-size: 12px;
      font-weight: 700;
      color: #67e8f9;
      background: rgba(6, 182, 212, 0.12);
      border: 1px solid rgba(103, 232, 249, 0.25);
      padding: 5px 11px;
      border-radius: 999px;
    }

    .title {
      font-size: 25px;
      font-weight: 800;
      background: linear-gradient(90deg, #ffffff, #d8b4fe, #67e8f9);
      -webkit-background-clip: text;
      -webkit-text-fill-color: transparent;
      margin-bottom: 6px;
    }

    .desc {
      font-size: 13.5px;
      line-height: 2;
      color: var(--muted);
      margin-bottom: 18px;
    }

    .meta-row {
      display: grid;
      grid-template-columns: repeat(2, 1fr);
      gap: 10px;
      margin-bottom: 18px;
    }

    .meta-card {
      background: rgba(6, 10, 22, 0.78);
      border: 1px solid rgba(255, 255, 255, 0.08);
      border-radius: 16px;
      padding: 12px;
      text-align: center;
    }

    .meta-num {
      font-size: 16px;
      font-weight: 800;
      color: #67e8f9;
    }

    .meta-lbl {
      font-size: 11.5px;
      color: var(--muted);
      margin-top: 2px;
    }

    label {
      display: block;
      font-size: 13px;
      font-weight: 700;
      color: #e2e8f0;
      margin-bottom: 8px;
    }

    input[type="tel"] {
      width: 100%;
      direction: ltr;
      text-align: left;
      padding: 15px 16px;
      font-size: 16px;
      font-weight: 700;
      color: #fff;
      background: rgba(6, 10, 22, 0.88);
      border: 1px solid rgba(148, 163, 184, 0.22);
      border-radius: 16px;
      outline: none;
      margin-bottom: 15px;
    }

    .submit-btn {
      width: 100%;
      padding: 15px 18px;
      border: none;
      border-radius: 16px;
      font-family: inherit;
      font-size: 15px;
      font-weight: 800;
      color: #fff;
      background: linear-gradient(135deg, var(--v1), var(--v2));
      cursor: pointer;
    }

    .submit-btn:disabled { opacity: 0.6; cursor: not-allowed; }

    .feedback {
      margin-top: 13px;
      font-size: 13px;
      line-height: 1.9;
      text-align: center;
      min-height: 20px;
    }

    .feedback.err { color: var(--err); }
    .feedback.ok { color: var(--ok); }

    .code-box {
      margin-top: 16px;
      padding: 18px;
      border-radius: 18px;
      background: rgba(6, 10, 22, 0.88);
      border: 1px dashed var(--cyan-line);
      display: none;
      text-align: center;
    }

    .code-box.show { display: block; }

    .code-digits {
      direction: ltr;
      font-size: 27px;
      font-weight: 800;
      letter-spacing: 5px;
      color: #67e8f9;
      margin: 10px 0 14px;
      user-select: all;
    }

    .copy-action {
      padding: 9px 16px;
      border-radius: 12px;
      border: 1px solid rgba(103, 232, 249, 0.3);
      background: rgba(6, 182, 212, 0.14);
      color: #fff;
      font-family: inherit;
      font-size: 12.5px;
      font-weight: 700;
      cursor: pointer;
    }
  </style>
</head>
<body>
  <main class="frame">
    <div class="header-top">
      <div class="chip">
        <span class="dot"></span>
        <span>ZakhmiXMD • Public</span>
      </div>
      <div class="ver-tag">v${config.version || "007 V1.0"}</div>
    </div>

    <div class="title">پبلک پیرنگ پورٹل</div>
    <p class="desc">
      اپنا واٹس ایپ نمبر ملک کے کوڈ کے ساتھ لکھیں اور پیرنگ کوڈ حاصل کریں۔
    </p>

    <div class="meta-row">
      <div class="meta-card">
        <div id="sessionCount" class="meta-num">${sessionCount}</div>
        <div class="meta-lbl">Saved Sessions</div>
      </div>
      <div class="meta-card">
        <div class="meta-num">Public</div>
        <div class="meta-lbl">Access Mode</div>
      </div>
    </div>

    <form id="pairForm">
      <label for="phone">واٹس ایپ نمبر (مثال: 923001234567)</label>
      <input id="phone" type="tel" placeholder="923001234567" required />
      <button id="submitBtn" class="submit-btn" type="submit">پیرنگ کوڈ بنائیں</button>
    </form>

    <div id="feedback" class="feedback"></div>

    <div id="codeBox" class="code-box">
      <div style="font-size: 12.5px; color: var(--muted);">آپ کا پیرنگ کوڈ</div>
      <div id="codeDigits" class="code-digits">---- ----</div>
      <button id="copyBtn" class="copy-action" type="button">کوڈ کاپی کریں</button>
    </div>
  </main>

  <script>
    const pairForm = document.getElementById("pairForm");
    const phoneInput = document.getElementById("phone");
    const submitBtn = document.getElementById("submitBtn");
    const feedback = document.getElementById("feedback");
    const codeBox = document.getElementById("codeBox");
    const codeDigits = document.getElementById("codeDigits");
    const copyBtn = document.getElementById("copyBtn");
    const sessionCountEl = document.getElementById("sessionCount");

    pairForm.addEventListener("submit", async (e) => {
      e.preventDefault();
      feedback.textContent = "";
      feedback.className = "feedback";
      codeBox.classList.remove("show");
      submitBtn.disabled = true;
      submitBtn.textContent = "کوڈ تیار ہو رہا ہے...";

      try {
        const res = await fetch("/api/pair", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ phone: phoneInput.value.trim() }),
        });
        const data = await res.json();
        if (!res.ok || !data.success) {
          throw new Error(data.message || "کوڈ نہیں بن سکا۔");
        }
        codeDigits.textContent = data.code;
        codeBox.classList.add("show");
        feedback.textContent = data.message;
        feedback.className = "feedback ok";
        if (typeof data.activeSessions === "number" && sessionCountEl) {
          sessionCountEl.textContent = String(data.activeSessions);
        }
      } catch (err) {
        feedback.textContent = err.message;
        feedback.className = "feedback err";
      } finally {
        submitBtn.disabled = false;
        submitBtn.textContent = "پیرنگ کوڈ بنائیں";
      }
    });

    copyBtn.addEventListener("click", async () => {
      try {
        await navigator.clipboard.writeText(codeDigits.textContent.trim());
        copyBtn.textContent = "کاپی ہو گیا ✓";
        setTimeout(() => (copyBtn.textContent = "کوڈ کاپی کریں"), 1600);
      } catch {
        copyBtn.textContent = "دستی کاپی کریں";
      }
    });
  </script>
</body>
</html>`);
  });

  return app;
}

if (require.main === module) {
  const PORT = process.env.PORT || 8080;
  const app = createWebServer();
  console.log(`${config.botName || "Shahzad MD🚩"} (${config.version || "007 V1.0"}) initialized.`);
  app.listen(PORT, "0.0.0.0", () => {
    console.log(`Server listening on port ${PORT}`);
    restoreSavedSessions();
  });
}

module.exports = {
  config,
  buildMainMenu,
  parseCommand,
  handleIncomingMessage,
  formatUptime,
  createWebServer,
  requestRealWhatsAppPairingCode,
  startOrPairWhatsAppSession,
};
