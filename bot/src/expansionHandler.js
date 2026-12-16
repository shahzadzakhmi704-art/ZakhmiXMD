// bot/src/expansionHandler.js
// Handles non-duplicating expansion commands for Group, Channel, TikTok, Creative Studio, Settings & Owner ops

const { buildRegistryLookup } = require("./commandRegistry");
const { expansionStore } = require("./expansionStore");
const { normalizeStyle, runCreativeCommand } = require("./creativeStudio");

const MAX_MEDIA_BYTES = Number(process.env.MAX_MEDIA_BYTES || 15 * 1024 * 1024);

function normalizeJid(jid = "") {
  return String(jid || "").split(":")[0].split("@")[0].replace(/[^0-9]/g, "");
}

function resolveUserDisplay(jid = "") {
  const num = normalizeJid(jid);
  return num || String(jid || "member").split("@")[0];
}

function getBaileysChannelCapabilities(sock) {
  return {
    hasNewsletterReact: typeof sock?.newsletterReact === "function",
    hasNewsletterMetadata: typeof sock?.newsletterMetadata === "function",
    hasSendMessage: typeof sock?.sendMessage === "function",
  };
}

function formatTemplate(tpl = "", vars = {}) {
  return String(tpl || "")
    .replace(/\{name\}/gi, vars.name || "Member")
    .replace(/\{user\}/gi, vars.user || "Member")
    .replace(/\{group\}/gi, vars.group || "Group")
    .replace(/\{count\}/gi, String(vars.count ?? 0));
}

async function executeExpansionCommand({
  command,
  args = [],
  rawArgs = "",
  chatId,
  senderId,
  senderNum,
  isGroup = false,
  isOwner = false,
  isAdmin = false,
  groupMeta = {},
  quotedMsg = null,
  sock = null,
  startTime = Date.now(),
  existingCommandSet = new Set(),
  downloadQuotedMedia = null,
}) {
  const lookup = buildRegistryLookup(existingCommandSet);
  const rawCmd = String(command || "").toLowerCase().trim();
  const canonicalCmd = lookup.aliasToCanonical.get(rawCmd);
  if (!canonicalCmd) return { handled: false };

  const meta = lookup.byName.get(canonicalCmd);
  if (!meta) return { handled: false };

  const actorKey = senderNum || normalizeJid(senderId) || "unknown";
  const userRec = expansionStore.getUser(actorKey);
  const groupRec = isGroup ? expansionStore.getGroup(chatId) : null;

  userRec.cmdCount = Number(userRec.cmdCount || 0) + 1;
  userRec.lastSeen = new Date().toISOString();
  if (isGroup) {
    expansionStore.recordGroupActivity(chatId, actorKey);
  }

  if (meta.permission === "OWNER" && !isOwner) {
    return { handled: true, text: "This command is restricted to the bot owner." };
  }
  if (meta.permission === "ADMIN_OR_OWNER" && !isAdmin && !isOwner) {
    return { handled: true, text: "This command requires group admin or bot owner permission." };
  }
  if ((meta.permission === "GROUP" || meta.permission === "GROUP_OR_ADMIN") && !isGroup) {
    return { handled: true, text: "This command can only be used inside a WhatsApp group." };
  }
  if (meta.permission === "GROUP_OR_ADMIN" && !isAdmin && !isOwner) {
    return { handled: true, text: "This command requires group admin or bot owner permission." };
  }

  const exemptToggles = new Set([
    "mysettings",
    "myfeatures",
    "features",
    "featureon",
    "featureoff",
    "resetsettings",
    "groupfeaturelist",
  ]);
  if (!exemptToggles.has(canonicalCmd)) {
    if (Array.isArray(userRec.disabledFeatures) && userRec.disabledFeatures.includes(meta.toggleKey)) {
      return { handled: true, text: `Feature *${meta.toggleKey}* is turned OFF in your personal settings. Use \`.featureon ${meta.toggleKey}\`.` };
    }
    if (groupRec && Array.isArray(groupRec.disabledFeatures) && groupRec.disabledFeatures.includes(meta.toggleKey)) {
      return { handled: true, text: `Feature *${meta.toggleKey}* is turned OFF for this group.` };
    }
  }

  expansionStore._save();

  const participants = Array.isArray(groupMeta?.participants) ? groupMeta.participants : [];
  const groupSubject = groupMeta?.subject || chatId || "Group";

  switch (canonicalCmd) {
    case "memberlist": {
      const page = Math.max(1, Number(args[0]) || 1);
      const pageSize = 15;
      const total = participants.length;
      if (total === 0) {
        return { handled: true, text: "Group participant list is not available right now." };
      }
      const startIdx = (page - 1) * pageSize;
      const slice = participants.slice(startIdx, startIdx + pageSize);
      if (slice.length === 0) {
        return { handled: true, text: `Page ${page} is out of range (total members: ${total}).` };
      }
      const mentions = [];
      const lines = slice.map((p, idx) => {
        const jid = p.id || p.jid || "";
        const num = normalizeJid(jid);
        if (jid) mentions.push(jid);
        const role = p.admin === "superadmin" ? " [Owner]" : p.admin ? " [Admin]" : "";
        return `${startIdx + idx + 1}. @${num || "member"}${role}`;
      });
      return {
        handled: true,
        text: `*MEMBERS (${groupSubject}) — Page ${page}*\nTotal: ${total}\n\n${lines.join("\n")}`,
        mentions,
      };
    }

    case "membercount": {
      const total = participants.length;
      const admins = participants.filter((p) => Boolean(p.admin)).length;
      return {
        handled: true,
        text: `*MEMBER COUNT — ${groupSubject}*\n• Total Members: ${total || "N/A"}\n• Admins: ${admins}`,
      };
    }

    case "memberinfo": {
      const targetNum = normalizeJid(args[0] || senderNum || "");
      const pMatch = participants.find((p) => normalizeJid(p.id || p.jid || "") === targetNum);
      const role = !pMatch ? "Unknown" : pMatch.admin === "superadmin" ? "Group Creator/Superadmin" : pMatch.admin ? "Admin" : "Member";
      const addedCount = groupRec?.memberAdds?.[targetNum]?.count || 0;
      return {
        handled: true,
        text: [
          "*MEMBER INFO*",
          `• User: @${targetNum || "unknown"}`,
          `• Role: ${role}`,
          `• Tracked Adds (since tracking on): ${addedCount}`,
        ].join("\n"),
        mentions: targetNum ? [`${targetNum}@s.whatsapp.net`] : [],
      };
    }

    case "groupadmins":
    case "adminlist": {
      const admins = participants.filter((p) => Boolean(p.admin));
      if (admins.length === 0) {
        return { handled: true, text: "No admin metadata available for this group." };
      }
      const mentions = admins.map((a) => a.id || a.jid).filter(Boolean);
      return {
        handled: true,
        text: `*ADMINS — ${groupSubject}*\n${admins.map((a, i) => `${i + 1}. @${normalizeJid(a.id || a.jid || "")}`).join("\n")}`,
        mentions,
      };
    }

    case "addtrack": {
      const modeArg = String(args[0] || "").toLowerCase();
      if (modeArg !== "on" && modeArg !== "off") {
        return { handled: true, text: `Usage: \`.addtrack on|off\` (Current: *${groupRec.trackingEnabled ? "ON" : "OFF"}*)` };
      }
      groupRec.trackingEnabled = modeArg === "on";
      if (groupRec.trackingEnabled && !groupRec.trackingSince) {
        groupRec.trackingSince = Date.now();
      }
      expansionStore.addAuditLog({ actor: actorKey, action: "addtrack", target: chatId, detail: modeArg });
      expansionStore._save();
      return {
        handled: true,
        text: `Member-add tracking is now *${groupRec.trackingEnabled ? "ON" : "OFF"}*. Only new member additions observed from this point forward are counted.`,
      };
    }

    case "addcount": {
      const targetNum = normalizeJid(args[0] || senderNum || "");
      const rec = groupRec.memberAdds?.[targetNum] || { count: 0, lastAddedAt: null };
      return {
        handled: true,
        text: [
          "*MEMBER ADD COUNT*",
          `• User: @${targetNum}`,
          `• Tracking Status: ${groupRec.trackingEnabled ? "ON" : "OFF"}`,
          `• Observed Adds: *${rec.count || 0}*`,
          `• Last Added: ${rec.lastAddedAt ? new Date(rec.lastAddedAt).toISOString() : "N/A"}`,
        ].join("\n"),
        mentions: targetNum ? [`${targetNum}@s.whatsapp.net`] : [],
      };
    }

    case "topadd": {
      const entries = Object.entries(groupRec.memberAdds || {})
        .map(([num, info]) => ({ num, count: Number(info?.count || 0) }))
        .filter((x) => x.count > 0)
        .sort((a, b) => b.count - a.count)
        .slice(0, 10);
      if (entries.length === 0) {
        return { handled: true, text: "No tracked member additions recorded yet for this group." };
      }
      return {
        handled: true,
        text: `*TOP MEMBER ADDERS — ${groupSubject}*\n${entries.map((e, i) => `${i + 1}. @${e.num} — *${e.count}*`).join("\n")}`,
        mentions: entries.map((e) => `${e.num}@s.whatsapp.net`),
      };
    }

    case "groupreport": {
      const total = participants.length;
      const admins = participants.filter((p) => Boolean(p.admin)).length;
      const totalAdds = Object.values(groupRec.memberAdds || {}).reduce((s, v) => s + Number(v?.count || 0), 0);
      const trackedMsgs = Object.values(groupRec.activeUsers || {}).reduce((s, v) => s + Number(v || 0), 0);
      return {
        handled: true,
        text: [
          `*GROUP REPORT — ${groupSubject}*`,
          `• Members: ${total || "N/A"} | Admins: ${admins}`,
          `• Add Tracking: ${groupRec.trackingEnabled ? "ON" : "OFF"} (${totalAdds} recorded joins)`,
          `• Bot-Observed Messages: ${trackedMsgs}`,
          `• Welcome / Goodbye: ${groupRec.welcomeEnabled ? "ON" : "OFF"} / ${groupRec.goodbyeEnabled ? "ON" : "OFF"}`,
          `• Slowmode Cooldown: ${groupRec.slowmodeSec || 0}s`,
        ].join("\n"),
      };
    }

    case "welcomeedit": {
      if (!rawArgs.trim()) {
        return { handled: true, text: "Usage: `.welcomeedit Welcome @{name} to {group} ({count} members)`" };
      }
      groupRec.welcomeTemplate = rawArgs.trim();
      expansionStore.addAuditLog({ actor: actorKey, action: "welcomeedit", target: chatId, detail: "updated" });
      expansionStore._save();
      return { handled: true, text: `Welcome template updated:\n${groupRec.welcomeTemplate}` };
    }

    case "goodbyeedit": {
      if (!rawArgs.trim()) {
        return { handled: true, text: "Usage: `.goodbyeedit Goodbye @{name} from {group}`" };
      }
      groupRec.goodbyeTemplate = rawArgs.trim();
      expansionStore.addAuditLog({ actor: actorKey, action: "goodbyeedit", target: chatId, detail: "updated" });
      expansionStore._save();
      return { handled: true, text: `Goodbye template updated:\n${groupRec.goodbyeTemplate}` };
    }

    case "groupnotice": {
      if (!rawArgs.trim()) {
        return { handled: true, text: "Usage: `.groupnotice <announcement text>`" };
      }
      return {
        handled: true,
        text: `*ANNOUNCEMENT — ${groupSubject}*\n\n${rawArgs.trim()}`,
      };
    }

    case "groupcalendar": {
      if (!rawArgs.trim()) {
        const list = groupRec.events || [];
        return {
          handled: true,
          text: list.length
            ? `*GROUP EVENTS*\n${list.map((e, i) => `${i + 1}. *${e.title}* — ${e.when}`).join("\n")}`
            : "No group events scheduled. Use `.groupcalendar Title | Date/Time`.",
        };
      }
      const [title, when] = rawArgs.split("|").map((s) => (s || "").trim());
      if (!title) return { handled: true, text: "Usage: `.groupcalendar Title | Date/Time`" };
      groupRec.events.push({ title, when: when || "TBD", createdAt: new Date().toISOString() });
      expansionStore._save();
      return { handled: true, text: `Added group event: *${title}* (${when || "TBD"})` };
    }

    case "groupbackup": {
      const snap = {
        groupId: chatId,
        welcomeEnabled: groupRec.welcomeEnabled,
        goodbyeEnabled: groupRec.goodbyeEnabled,
        welcomeTemplate: groupRec.welcomeTemplate,
        goodbyeTemplate: groupRec.goodbyeTemplate,
        rulesText: groupRec.rulesText,
        linkAllow: groupRec.linkAllow,
        linkBlock: groupRec.linkBlock,
        badWords: groupRec.badWords,
        warnLimit: groupRec.warnLimit,
        slowmodeSec: groupRec.slowmodeSec,
      };
      return {
        handled: true,
        text: `*GROUP CONFIG BACKUP (Bot Settings Only)*\n\`\`\`json\n${JSON.stringify(snap, null, 2).slice(0, 1700)}\n\`\`\``,
      };
    }

    case "groupfeaturelist": {
      const disabled = new Set(groupRec.disabledFeatures || []);
      const keys = ["group_analytics", "member_tracking", "welcome", "goodbye", "antilink", "antibadword", "slowmode", "modlog"];
      return {
        handled: true,
        text: `*GROUP FEATURES — ${groupSubject}*\n${keys.map((k) => `• ${k}: *${disabled.has(k) ? "OFF" : "ON"}*`).join("\n")}`,
      };
    }

    case "linkallow": {
      const dom = String(args[0] || "").toLowerCase().trim();
      if (!dom) return { handled: true, text: "Usage: `.linkallow example.com`" };
      if (!groupRec.linkAllow.includes(dom)) groupRec.linkAllow.push(dom);
      expansionStore._save();
      return { handled: true, text: `Added *${dom}* to allowed domains.` };
    }

    case "linkblock": {
      const dom = String(args[0] || "").toLowerCase().trim();
      if (!dom) return { handled: true, text: "Usage: `.linkblock badsite.com`" };
      if (!groupRec.linkBlock.includes(dom)) groupRec.linkBlock.push(dom);
      expansionStore._save();
      return { handled: true, text: `Added *${dom}* to blocked domains.` };
    }

    case "linklist":
      return {
        handled: true,
        text: [
          "*LINK DOMAIN LIST*",
          `• Allowed: ${groupRec.linkAllow.length ? groupRec.linkAllow.join(", ") : "None"}`,
          `• Blocked: ${groupRec.linkBlock.length ? groupRec.linkBlock.join(", ") : "None"}`,
        ].join("\n"),
      };

    case "addbadword": {
      const w = String(args[0] || "").toLowerCase().trim();
      if (!w) return { handled: true, text: "Usage: `.addbadword <word>`" };
      if (!groupRec.badWords.includes(w)) groupRec.badWords.push(w);
      expansionStore._save();
      return { handled: true, text: `Added filtered word *${w}* for this group.` };
    }

    case "delbadword": {
      const w = String(args[0] || "").toLowerCase().trim();
      if (!w) return { handled: true, text: "Usage: `.delbadword <word>`" };
      groupRec.badWords = groupRec.badWords.filter((x) => x !== w);
      expansionStore._save();
      return { handled: true, text: `Removed *${w}* from filtered words.` };
    }

    case "badwordlist":
      return {
        handled: true,
        text: groupRec.badWords.length ? `*BAD WORDS*\n${groupRec.badWords.join(", ")}` : "No custom bad words configured.",
      };

    case "warnlimit": {
      const lim = Number(args[0]);
      if (!Number.isInteger(lim) || lim < 1 || lim > 10) {
        return { handled: true, text: "Usage: `.warnlimit <1-10>`" };
      }
      groupRec.warnLimit = lim;
      expansionStore._save();
      return { handled: true, text: `Group warning threshold set to *${lim}*.` };
    }

    case "slowmode": {
      const sec = Number(args[0]);
      if (Number.isNaN(sec) || sec < 0 || sec > 120) {
        return { handled: true, text: "Usage: `.slowmode <0-120>` (seconds)" };
      }
      groupRec.slowmodeSec = sec;
      expansionStore._save();
      return {
        handled: true,
        text: `Bot-enforced slowmode set to *${sec}s* (bot-side cooldown only; does not alter WhatsApp server slowmode).`,
      };
    }

    case "adminprotect": {
      const modeArg = String(args[0] || "").toLowerCase();
      if (modeArg !== "on" && modeArg !== "off") {
        return { handled: true, text: `Usage: \`.adminprotect on|off\` (Current: *${groupRec.adminProtect ? "ON" : "OFF"}*)` };
      }
      groupRec.adminProtect = modeArg === "on";
      expansionStore._save();
      return {
        handled: true,
        text: `Bot-side admin protection set to *${groupRec.adminProtect ? "ON" : "OFF"}* (exempts admins from bot moderation rules only).`,
      };
    }

    case "ownerprotect": {
      const modeArg = String(args[0] || "").toLowerCase();
      if (modeArg !== "on" && modeArg !== "off") {
        return { handled: true, text: `Usage: \`.ownerprotect on|off\` (Current: *${groupRec.ownerProtect ? "ON" : "OFF"}*)` };
      }
      groupRec.ownerProtect = modeArg === "on";
      expansionStore._save();
      return { handled: true, text: `Bot-side owner exemption set to *${groupRec.ownerProtect ? "ON" : "OFF"}*.` };
    }

    case "modlog": {
      const logs = (expansionStore.data.auditLogs || []).slice(-10);
      return {
        handled: true,
        text: logs.length
          ? `*RECENT AUDIT / MOD LOGS*\n${logs.map((l) => `• [${l.ts.slice(0, 19)}] ${l.action} by ${l.actor} (${l.detail})`).join("\n")}`
          : "No audit entries recorded yet.",
      };
    }

    case "modsettings":
      return {
        handled: true,
        text: [
          "*MODERATION OVERVIEW*",
          `• Warn Limit: ${groupRec.warnLimit}`,
          `• Slowmode Cooldown: ${groupRec.slowmodeSec}s`,
          `• Admin Protect (bot-side): ${groupRec.adminProtect ? "ON" : "OFF"}`,
          `• Owner Protect (bot-side): ${groupRec.ownerProtect ? "ON" : "OFF"}`,
          `• Bad Words Count: ${groupRec.badWords.length}`,
          `• Allowed / Blocked Domains: ${groupRec.linkAllow.length} / ${groupRec.linkBlock.length}`,
        ].join("\n"),
      };

    case "channelset": {
      const jid = String(args[0] || "").trim();
      if (!jid || !jid.endsWith("@newsletter")) {
        return { handled: true, text: "Usage: `.channelset <channel_jid@newsletter>`" };
      }
      expansionStore.data.channel.jid = jid;
      expansionStore.addAuditLog({ actor: actorKey, action: "channelset", target: jid, detail: "configured" });
      expansionStore._save();
      return { handled: true, text: `Configured channel JID: *${jid}*` };
    }

    case "channelinfo":
    case "channelsettings":
    case "channelstats": {
      const ch = expansionStore.data.channel;
      const caps = getBaileysChannelCapabilities(sock);
      return {
        handled: true,
        text: [
          "*WHATSAPP CHANNEL STATUS*",
          `• Configured JID: ${ch.jid || "Not set (use .channelset <jid@newsletter>)"}`,
          `• Auto-React: ${ch.autoReact ? "ON" : "OFF"} (${ch.reactionMode})`,
          `• Emojis: ${(ch.reactionEmojis || []).join(" ") || "None"}`,
          `• Baileys newsletterReact available: ${caps.hasNewsletterReact ? "Yes" : "No in this build"}`,
          `• External subscriber/view analytics: Not exposed by Baileys directly.`,
        ].join("\n"),
      };
    }

    case "channelreact": {
      const modeArg = String(args[0] || "").toLowerCase();
      if (modeArg !== "on" && modeArg !== "off") {
        return { handled: true, text: "Usage: `.channelreact on|off`" };
      }
      expansionStore.data.channel.autoReact = modeArg === "on";
      expansionStore._save();
      return { handled: true, text: `Channel auto-react set to *${expansionStore.data.channel.autoReact ? "ON" : "OFF"}*.` };
    }

    case "channelreactset": {
      const emojis = (rawArgs.match(/(\p{Extended_Pictographic}|\p{Emoji})/gu) || []).slice(0, 6);
      if (emojis.length === 0) {
        return { handled: true, text: "Usage: `.channelreactset ❤️🔥⚡`" };
      }
      expansionStore.data.channel.reactionEmojis = emojis;
      expansionStore._save();
      return { handled: true, text: `Channel reaction emojis updated: ${emojis.join(" ")}` };
    }

    case "channelreactmode": {
      const m = String(args[0] || "").toLowerCase();
      if (m !== "random" && m !== "fixed") {
        return { handled: true, text: "Usage: `.channelreactmode random|fixed`" };
      }
      expansionStore.data.channel.reactionMode = m;
      expansionStore._save();
      return { handled: true, text: `Channel reaction mode set to *${m}*.` };
    }

    case "channelvote": {
      const parts = rawArgs.split("|").map((s) => s.trim()).filter(Boolean);
      if (parts.length < 3) {
        return { handled: true, text: "Usage: `.channelvote Question | Option 1 | Option 2`" };
      }
      const voteId = `cv_${Date.now().toString().slice(-5)}`;
      expansionStore.data.channel.votes[voteId] = {
        id: voteId,
        question: parts[0],
        options: parts.slice(1, 6),
        counts: new Array(Math.min(6, parts.length - 1)).fill(0),
        open: true,
      };
      expansionStore._save();
      const optsText = parts.slice(1, 6).map((o, i) => `${i + 1}. ${o}`).join("\n");
      return {
        handled: true,
        text: `*CHANNEL VOTE CREATED (ID: ${voteId})*\nQuestion: *${parts[0]}*\n${optsText}\n\nNote: Native channel poll creation is not assumed; reaction tallies are tracked in \`.channelvoteresult ${voteId}\`.`,
      };
    }

    case "channelvoteresult": {
      const votes = expansionStore.data.channel.votes || {};
      const id = String(args[0] || "").trim() || Object.keys(votes).pop();
      const v = id ? votes[id] : null;
      if (!v) return { handled: true, text: "No channel vote found." };
      return {
        handled: true,
        text: `*CHANNEL VOTE (${v.id}) — ${v.open ? "OPEN" : "CLOSED"}*\n*${v.question}*\n${v.options.map((o, i) => `• ${o}: *${v.counts[i] || 0}*`).join("\n")}`,
      };
    }

    case "channelvoteend": {
      const votes = expansionStore.data.channel.votes || {};
      const id = String(args[0] || "").trim() || Object.keys(votes).pop();
      const v = id ? votes[id] : null;
      if (!v) return { handled: true, text: "No channel vote found." };
      v.open = false;
      expansionStore._save();
      return { handled: true, text: `Closed channel vote *${v.id}*.` };
    }

    case "channelpost": {
      const chJid = expansionStore.data.channel.jid;
      if (!chJid) {
        return { handled: true, text: "Configure a channel first using `.channelset <jid@newsletter>`." };
      }
      if (!rawArgs.trim()) {
        return { handled: true, text: "Usage: `.channelpost <message>`" };
      }
      if (sock && typeof sock.sendMessage === "function") {
        try {
          await sock.sendMessage(chJid, { text: rawArgs.trim() });
          expansionStore.addAuditLog({ actor: actorKey, action: "channelpost", target: chJid, detail: "sent" });
          return { handled: true, text: `Attempted channel post to *${chJid}*.` };
        } catch (err) {
          return { handled: true, text: `Channel post rejected/unsupported by WhatsApp/Baileys: ${err?.message || err}` };
        }
      }
      return { handled: true, text: "Active WhatsApp socket not attached to send channel post." };
    }

    case "channelbackup":
      return {
        handled: true,
        text: `*CHANNEL BACKUP*\n\`\`\`json\n${JSON.stringify(expansionStore.data.channel, null, 2).slice(0, 1700)}\n\`\`\``,
      };

    case "channelhelp": {
      const caps = getBaileysChannelCapabilities(sock);
      return {
        handled: true,
        text: [
          "*CHANNEL MODULE HELP & LIMITATIONS*",
          "• Channel commands are owner-only.",
          `• Installed socket newsletterReact method: ${caps.hasNewsletterReact ? "Present" : "Not present in installed Baileys build"}`,
          "• Do not assume features from third-party forks exist in @whiskeysockets/baileys ^6.7.18.",
        ].join("\n"),
      };
    }

    case "ttauth":
    case "ttprofile":
    case "ttstats":
    case "ttvideos":
    case "ttcompare":
    case "ttdraft":
    case "ttpost":
    case "ttreport": {
      const hasClientKey = Boolean(process.env.TIKTOK_CLIENT_KEY);
      const hasAccessToken = Boolean(process.env.TIKTOK_ACCESS_TOKEN);
      if (!hasClientKey || !hasAccessToken) {
        return {
          handled: true,
          text: [
            `*TIKTOK API (${canonicalCmd}) — NOT AUTHORIZED / NOT CONFIGURED*`,
            `• TIKTOK_CLIENT_KEY set: ${hasClientKey ? "Yes" : "No"}`,
            `• TIKTOK_ACCESS_TOKEN set: ${hasAccessToken ? "Yes" : "No"}`,
            "• Requires official TikTok Developer OAuth & approved scopes. Never send passwords or cookies.",
          ].join("\n"),
        };
      }
      return {
        handled: true,
        text: `TikTok credentials are present in environment for *${canonicalCmd}*, awaiting live TikTok OAuth token exchange/scope verification.`,
      };
    }

    case "ttcaption": {
      const topic = rawArgs.trim() || "daily creator update";
      return {
        handled: true,
        text: `*TIKTOK CAPTIONS (${topic})*\n1. ${topic} — watch till the end!\n2. Real talk about ${topic}. What do you think?\n3. Saving this for the next series on ${topic}.`,
      };
    }

    case "tthashtags": {
      const tagBase = (rawArgs.trim() || "creator").replace(/[^a-zA-Z0-9]/g, "") || "creator";
      return {
        handled: true,
        text: `*HASHTAG IDEAS*\n#${tagBase} #shortvideos #contentcreator #storytime #tips`,
      };
    }

    case "ttideas": {
      const niche = rawArgs.trim() || "lifestyle & tech";
      return {
        handled: true,
        text: `*VIDEO IDEAS (${niche})*\n1. 3 mistakes people make in ${niche}\n2. Before vs after breakdown in ${niche}\n3. Quick 20-second answer to a common ${niche} question`,
      };
    }

    case "ttscript": {
      const topic = rawArgs.trim() || "your topic";
      return {
        handled: true,
        text: `*SHORT SCRIPT — ${topic}*\n• Hook (0-3s): Start with a clear question or visual on ${topic}.\n• Body (3-20s): Share 2 concise, practical points.\n• Closing (20-25s): Invite comments and follow for more.`,
      };
    }

    case "ttcalendar": {
      const niche = rawArgs.trim() || "general";
      return {
        handled: true,
        text: `*WEEKLY SCHEDULE (${niche})*\n• Mon/Wed/Fri: Short tip or breakdown\n• Tue/Thu: Q&A or behind-the-scenes\n• Sat/Sun: Recap & planning`,
      };
    }

    case "dpstyle": {
      const st = String(args[0] || "").toLowerCase().trim();
      if (!st) {
        return { handled: true, text: `Current DP style: *${userRec.dpStyle}*. Options: black-gold, royal, neon, cyber, elegant, minimal` };
      }
      userRec.dpStyle = normalizeStyle(st);
      expansionStore._save();
      return { handled: true, text: `Default creative style set to *${userRec.dpStyle}*.` };
    }

    case "dpgen":
    case "dpname":
    case "dptext":
    case "dpneon":
    case "dpframe":
    case "dpedit":
    case "logogen":
    case "poster":
    case "banner":
    case "shayricard":
    case "birthdaycard":
    case "nameart": {
      let qBuf = null;
      if (quotedMsg && typeof downloadQuotedMedia === "function") {
        const downloaded = await downloadQuotedMedia(quotedMsg);
        if (downloaded && Buffer.isBuffer(downloaded.buffer)) {
          if (downloaded.buffer.length > MAX_MEDIA_BYTES) {
            return { handled: true, text: "Quoted media exceeds maximum allowed size." };
          }
          qBuf = downloaded.buffer;
        }
      }
      const res = await runCreativeCommand({
        command: canonicalCmd,
        rawArgs,
        styleName: userRec.dpStyle || "black-gold",
        quotedBuffer: qBuf,
      });
      if (!res.ok) return { handled: true, text: res.text };
      return {
        handled: true,
        imageBuffer: res.buffer,
        text: res.caption,
      };
    }

    case "mysettings":
    case "myprofile":
      return {
        handled: true,
        text: [
          "*MY SETTINGS & PROFILE*",
          `• User: ${resolveUserDisplay(actorKey)}`,
          `• Language: ${userRec.language}`,
          `• Timezone: ${userRec.timezone}`,
          `• DP Style: ${userRec.dpStyle}`,
          `• Commands Used: ${userRec.cmdCount}`,
          `• Disabled Features: ${(userRec.disabledFeatures || []).join(", ") || "None"}`,
        ].join("\n"),
      };

    case "myfeatures":
    case "features": {
      const disabled = new Set(userRec.disabledFeatures || []);
      const toggles = ["creative", "tiktok", "reminders", "utility", "group_analytics", "member_tracking", "welcome", "goodbye"];
      return {
        handled: true,
        text: `*FEATURE TOGGLES*\n${toggles.map((t) => `• ${t}: *${disabled.has(t) ? "OFF" : "ON"}*`).join("\n")}\n\nToggle yours with \`.featureon <key>\` or \`.featureoff <key>\`.`,
      };
    }

    case "featureon":
    case "featureoff": {
      const key = String(args[0] || "").toLowerCase().trim();
      const scope = String(args[1] || "").toLowerCase().trim();
      if (!key) return { handled: true, text: `Usage: \`.${canonicalCmd} <feature_key> [group]\`` };
      if (scope === "group") {
        if (!isGroup) return { handled: true, text: "Group scope can only be used in a group." };
        if (!isAdmin && !isOwner) return { handled: true, text: "Only group admins or owner can change group feature toggles." };
        const set = new Set(groupRec.disabledFeatures || []);
        if (canonicalCmd === "featureoff") set.add(key);
        else set.delete(key);
        groupRec.disabledFeatures = Array.from(set);
        expansionStore._save();
        return { handled: true, text: `Group feature *${key}* is now *${canonicalCmd === "featureon" ? "ON" : "OFF"}*.` };
      }
      const set = new Set(userRec.disabledFeatures || []);
      if (canonicalCmd === "featureoff") set.add(key);
      else set.delete(key);
      userRec.disabledFeatures = Array.from(set);
      expansionStore._save();
      return { handled: true, text: `Your feature *${key}* is now *${canonicalCmd === "featureon" ? "ON" : "OFF"}*.` };
    }

    case "mymenu": {
      const byCat = new Map();
      for (const item of lookup.list) {
        if (!byCat.has(item.category)) byCat.set(item.category, []);
        byCat.get(item.category).push(`.${item.name}`);
      }
      const lines = ["*ZAKHMI XMD 007 — EXPANSION MENU*"];
      for (const [cat, list] of byCat.entries()) {
        lines.push(`\n*${cat}*\n${list.join(" • ")}`);
      }
      return { handled: true, text: lines.join("\n") };
    }

    case "language": {
      const lang = String(args[0] || "").toLowerCase().trim();
      const allowed = ["en", "ur", "hi", "skr"];
      if (!allowed.includes(lang)) {
        return { handled: true, text: `Current language: *${userRec.language}*. Allowed: ${allowed.join(", ")}` };
      }
      userRec.language = lang;
      expansionStore._save();
      return { handled: true, text: `Preferred language set to *${lang}*.` };
    }

    case "timezone": {
      const tz = String(args[0] || "").trim();
      if (!tz) return { handled: true, text: `Current timezone: *${userRec.timezone}*. Example: \`.timezone Asia/Karachi\`` };
      userRec.timezone = tz;
      expansionStore._save();
      return { handled: true, text: `Timezone set to *${tz}*.` };
    }

    case "resetsettings": {
      expansionStore.resetUser(actorKey);
      return { handled: true, text: "Your personal settings have been reset to defaults." };
    }

    case "reminder": {
      const mins = Math.max(1, Math.min(10080, Number(args[0]) || 0));
      const msgTxt = args.slice(1).join(" ").trim();
      if (!mins || !msgTxt) return { handled: true, text: "Usage: `.reminder <minutes> <text>`" };
      const dueAt = Date.now() + mins * 60000;
      userRec.reminders.push({ text: msgTxt, dueAt, chatId });
      expansionStore._save();
      return { handled: true, text: `Reminder set for *${mins} min(s)*: ${msgTxt}` };
    }

    case "reminders":
    case "schedule": {
      const rems = userRec.reminders || [];
      return {
        handled: true,
        text: rems.length
          ? `*YOUR REMINDERS*\n${rems.map((r, i) => `${i + 1}. ${r.text} (${new Date(r.dueAt).toLocaleTimeString()})`).join("\n")}`
          : "No reminders scheduled. Use `.reminder <minutes> <text>`.",
      };
    }

    case "reminderdel": {
      const idx = Number(args[0]) - 1;
      if (!Array.isArray(userRec.reminders) || !userRec.reminders[idx]) {
        return { handled: true, text: "Invalid reminder number. Check `.reminders`." };
      }
      const removed = userRec.reminders.splice(idx, 1)[0];
      expansionStore._save();
      return { handled: true, text: `Deleted reminder: *${removed.text}*.` };
    }

    case "summarize": {
      if (!rawArgs.trim()) return { handled: true, text: "Usage: `.summarize <text>`" };
      const sentences = rawArgs.trim().split(/[.!?۔]+/).map((s) => s.trim()).filter(Boolean);
      const summary = sentences.slice(0, 3).join(". ");
      return { handled: true, text: `*SUMMARY*\n• ${summary || rawArgs.trim().slice(0, 240)}` };
    }

    case "unit": {
      const val = Number(args[0]);
      const from = String(args[1] || "").toLowerCase();
      const to = String(args[2] || "").toLowerCase();
      if (Number.isNaN(val) || !from || !to) {
        return { handled: true, text: "Usage: `.unit <number> <km|m|kg|lb|c|f> <to>`" };
      }
      let outVal = null;
      if (from === "km" && to === "m") outVal = val * 1000;
      else if (from === "m" && to === "km") outVal = val / 1000;
      else if (from === "kg" && to === "lb") outVal = val * 2.20462;
      else if (from === "lb" && to === "kg") outVal = val / 2.20462;
      else if (from === "c" && to === "f") outVal = (val * 9) / 5 + 32;
      else if (from === "f" && to === "c") outVal = ((val - 32) * 5) / 9;
      if (outVal === null) {
        return { handled: true, text: `Unsupported unit conversion (${from} -> ${to}). Supported: km/m, kg/lb, c/f.` };
      }
      return { handled: true, text: `*UNIT CONVERSION*\n${val} ${from} = *${Number(outVal.toFixed(4))}* ${to}` };
    }

    case "currency": {
      const amount = Number(args[0]);
      const from = String(args[1] || "").toUpperCase();
      const to = String(args[2] || "").toUpperCase();
      if (Number.isNaN(amount) || !from || !to) {
        return { handled: true, text: "Usage: `.currency <amount> <FROM> <TO>` (e.g. `.currency 100 USD PKR`)" };
      }
      try {
        const resp = await fetch(`https://open.er-api.com/v6/latest/${encodeURIComponent(from)}`);
        const data = await resp.json();
        const rate = data?.rates?.[to];
        if (!rate) {
          return { handled: true, text: `Exchange rate unavailable for ${from} -> ${to}.` };
        }
        const converted = (amount * Number(rate)).toFixed(2);
        return {
          handled: true,
          text: `*CURRENCY CONVERSION*\n${amount} ${from} = *${converted} ${to}*\nRate: 1 ${from} = ${rate} ${to}\nSource: open.er-api.com`,
        };
      } catch (err) {
        return { handled: true, text: `Currency lookup failed: ${err?.message || "network error"}` };
      }
    }

    case "texttools": {
      const mode = String(args[0] || "").toLowerCase();
      const content = args.slice(1).join(" ");
      if (!mode || !content) {
        return { handled: true, text: "Usage: `.texttools <stats|clean|upper|lower> <text>`" };
      }
      if (mode === "stats") {
        const words = content.trim().split(/\s+/).length;
        return { handled: true, text: `Words: ${words} | Characters: ${Array.from(content).length}` };
      }
      if (mode === "clean") {
        return { handled: true, text: content.replace(/\s+/g, " ").trim() };
      }
      if (mode === "upper") {
        return { handled: true, text: content.toUpperCase() };
      }
      if (mode === "lower") {
        return { handled: true, text: content.toLowerCase() };
      }
      return { handled: true, text: "Unknown texttools mode. Use: stats, clean, upper, lower." };
    }

    case "mediahelp":
      return {
        handled: true,
        text: [
          "*MEDIA & CREATIVE STUDIO HELP*",
          "• Reply to an image with `.dpframe` or `.dpedit <text>`",
          "• Create cards: `.dpgen <text>`, `.dpname <name>`, `.poster <Title | Sub>`, `.banner <Title | Sub>`, `.shayricard <text>`",
          `• Max media size limit: ${Math.round(MAX_MEDIA_BYTES / (1024 * 1024))} MB`,
        ].join("\n"),
      };

    case "dashboard": {
      const uptimeSec = Math.floor((Date.now() - startTime) / 1000);
      const memMb = Math.round(process.memoryUsage().rss / (1024 * 1024));
      return {
        handled: true,
        text: [
          "*ZAKHMI XMD 007 — OWNER DASHBOARD*",
          `• Uptime: ${uptimeSec}s`,
          `• Memory RSS: ${memMb} MB`,
          `• Expansion Commands Registered: ${lookup.list.length}`,
          `• Tracked Users: ${Object.keys(expansionStore.data.users || {}).length}`,
          `• Tracked Groups: ${Object.keys(expansionStore.data.groups || {}).length}`,
          `• Channel JID: ${expansionStore.data.channel?.jid || "Not configured"}`,
          `• TMDB Key Set: ${Boolean(process.env.TMDB_API_KEY)} | Image API Key Set: ${Boolean(process.env.IMAGE_GEN_API_KEY)}`,
        ].join("\n"),
      };
    }

    case "commandsearch": {
      const q = String(rawArgs || "").toLowerCase().trim();
      if (!q) return { handled: true, text: "Usage: `.commandsearch <keyword>`" };
      const hits = lookup.list.filter(
        (c) => c.name.includes(q) || c.description.toLowerCase().includes(q) || c.category.toLowerCase().includes(q)
      );
      if (hits.length === 0) return { handled: true, text: `No expansion commands matched "${q}".` };
      return {
        handled: true,
        text: `*COMMAND SEARCH ("${q}")*\n${hits.map((h) => `• *.${h.name}* [${h.category}] — ${h.description}`).join("\n")}`,
      };
    }

    case "auditlog": {
      const logs = (expansionStore.data.auditLogs || []).slice(-15);
      return {
        handled: true,
        text: logs.length
          ? `*AUDIT LOG (REDACTED)*\n${logs.map((l) => `• ${l.ts} | ${l.action} | actor=${l.actor} | ${l.detail}`).join("\n")}`
          : "No audit logs recorded yet.",
      };
    }

    default:
      return { handled: false };
  }
}

module.exports = {
  executeExpansionCommand,
  formatTemplate,
};
