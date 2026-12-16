// bot/src/commandRegistry.js
// Central non-duplicating command registry for ZakhmiXMD / Shahzad Zakhmi 007

const EXPANSION_COMMAND_META = [
  // Group Management & Analytics
  { name: "memberlist", aliases: [], category: "GROUP", description: "Show group members in pages with mentions and admin labels", usage: ".memberlist [page]", permission: "GROUP_OR_ADMIN", toggleKey: "group_analytics", status: "IMPLEMENTED" },
  { name: "membercount", aliases: [], category: "GROUP", description: "Show total members and admin count in group", usage: ".membercount", permission: "GROUP", toggleKey: "group_analytics", status: "IMPLEMENTED" },
  { name: "memberinfo", aliases: [], category: "GROUP", description: "Show member JID, group role, and bot-tracked add count", usage: ".memberinfo @user", permission: "GROUP", toggleKey: "group_analytics", status: "IMPLEMENTED" },
  { name: "groupadmins", aliases: [], category: "GROUP", description: "List current group admins", usage: ".groupadmins", permission: "GROUP", toggleKey: "group_analytics", status: "IMPLEMENTED" },
  { name: "addtrack", aliases: [], category: "GROUP", description: "Enable or disable member-add tracking for this group", usage: ".addtrack on|off", permission: "ADMIN_OR_OWNER", toggleKey: "member_tracking", status: "IMPLEMENTED" },
  { name: "addcount", aliases: [], category: "GROUP", description: "Show members added by user since tracking was enabled", usage: ".addcount [@user]", permission: "GROUP", toggleKey: "member_tracking", status: "IMPLEMENTED" },
  { name: "topadd", aliases: [], category: "GROUP", description: "Leaderboard of tracked member adds in the group", usage: ".topadd", permission: "GROUP", toggleKey: "member_tracking", status: "IMPLEMENTED" },
  { name: "groupreport", aliases: [], category: "GROUP", description: "Show group report: members, admins, tracked joins, and protections", usage: ".groupreport", permission: "GROUP", toggleKey: "group_analytics", status: "IMPLEMENTED" },
  { name: "welcomeedit", aliases: [], category: "GROUP", description: "Set custom welcome message template ({name}, {group}, {count})", usage: ".welcomeedit <template>", permission: "ADMIN_OR_OWNER", toggleKey: "welcome", status: "IMPLEMENTED" },
  { name: "goodbyeedit", aliases: [], category: "GROUP", description: "Set custom goodbye message template ({name}, {group}, {count})", usage: ".goodbyeedit <template>", permission: "ADMIN_OR_OWNER", toggleKey: "goodbye", status: "IMPLEMENTED" },
  { name: "groupnotice", aliases: [], category: "GROUP", description: "Send an admin/owner group announcement", usage: ".groupnotice <message>", permission: "ADMIN_OR_OWNER", toggleKey: "group_notice", status: "IMPLEMENTED" },
  { name: "groupcalendar", aliases: [], category: "GROUP", description: "Add or list upcoming group events", usage: ".groupcalendar [Title | Date]", permission: "GROUP", toggleKey: "group_calendar", status: "IMPLEMENTED" },
  { name: "groupbackup", aliases: [], category: "GROUP", description: "Export bot-managed group configuration JSON", usage: ".groupbackup", permission: "ADMIN_OR_OWNER", toggleKey: "group_backup", status: "IMPLEMENTED" },
  { name: "groupfeaturelist", aliases: [], category: "GROUP", description: "Show enabled/disabled features for the current group", usage: ".groupfeaturelist", permission: "GROUP", toggleKey: "group_analytics", status: "IMPLEMENTED" },

  // Moderation & Safeguards (new non-overlapping commands)
  { name: "linkallow", aliases: [], category: "MODERATION", description: "Allow a domain in antilink filter", usage: ".linkallow <domain>", permission: "ADMIN_OR_OWNER", toggleKey: "antilink", status: "IMPLEMENTED" },
  { name: "linkblock", aliases: [], category: "MODERATION", description: "Block a domain in antilink filter", usage: ".linkblock <domain>", permission: "ADMIN_OR_OWNER", toggleKey: "antilink", status: "IMPLEMENTED" },
  { name: "linklist", aliases: [], category: "MODERATION", description: "Show allowed and blocked link domains", usage: ".linklist", permission: "ADMIN_OR_OWNER", toggleKey: "antilink", status: "IMPLEMENTED" },
  { name: "addbadword", aliases: [], category: "MODERATION", description: "Add a word to the group bad-word filter", usage: ".addbadword <word>", permission: "ADMIN_OR_OWNER", toggleKey: "antibadword", status: "IMPLEMENTED" },
  { name: "delbadword", aliases: [], category: "MODERATION", description: "Remove a word from the group bad-word filter", usage: ".delbadword <word>", permission: "ADMIN_OR_OWNER", toggleKey: "antibadword", status: "IMPLEMENTED" },
  { name: "badwordlist", aliases: [], category: "MODERATION", description: "List filtered bad words for the group", usage: ".badwordlist", permission: "ADMIN_OR_OWNER", toggleKey: "antibadword", status: "IMPLEMENTED" },
  { name: "warnlimit", aliases: [], category: "MODERATION", description: "Set warning threshold for group", usage: ".warnlimit <1-10>", permission: "ADMIN_OR_OWNER", toggleKey: "warnings", status: "IMPLEMENTED" },
  { name: "slowmode", aliases: [], category: "MODERATION", description: "Set bot-enforced message cooldown in seconds", usage: ".slowmode <0-120>", permission: "ADMIN_OR_OWNER", toggleKey: "slowmode", status: "IMPLEMENTED" },
  { name: "adminlist", aliases: [], category: "MODERATION", description: "Show group admins and bot admin status", usage: ".adminlist", permission: "GROUP", toggleKey: "group_analytics", status: "IMPLEMENTED" },
  { name: "adminprotect", aliases: [], category: "MODERATION", description: "Toggle bot-side protection exemption for group admins", usage: ".adminprotect on|off", permission: "ADMIN_OR_OWNER", toggleKey: "adminprotect", status: "IMPLEMENTED" },
  { name: "ownerprotect", aliases: [], category: "MODERATION", description: "Toggle bot-side exemption for bot owner", usage: ".ownerprotect on|off", permission: "OWNER", toggleKey: "ownerprotect", status: "IMPLEMENTED" },
  { name: "modlog", aliases: [], category: "MODERATION", description: "View recent bot moderation audit records", usage: ".modlog", permission: "ADMIN_OR_OWNER", toggleKey: "modlog", status: "IMPLEMENTED" },
  { name: "modsettings", aliases: [], category: "MODERATION", description: "View current group moderation settings and thresholds", usage: ".modsettings", permission: "ADMIN_OR_OWNER", toggleKey: "modlog", status: "IMPLEMENTED" },

  // WhatsApp Channel Module (Owner-only)
  { name: "channelinfo", aliases: [], category: "CHANNEL", description: "Show configured WhatsApp channel JID and status", usage: ".channelinfo", permission: "OWNER", toggleKey: "channel", status: "IMPLEMENTED" },
  { name: "channelset", aliases: [], category: "CHANNEL", description: "Configure target WhatsApp channel JID (@newsletter)", usage: ".channelset <jid>", permission: "OWNER", toggleKey: "channel", status: "IMPLEMENTED" },
  { name: "channelsettings", aliases: [], category: "CHANNEL", description: "Show channel reaction and vote settings", usage: ".channelsettings", permission: "OWNER", toggleKey: "channel", status: "IMPLEMENTED" },
  { name: "channelreact", aliases: [], category: "CHANNEL", description: "Toggle channel auto-reaction where supported", usage: ".channelreact on|off", permission: "OWNER", toggleKey: "channel", status: "PROTOCOL_GUARDED" },
  { name: "channelreactset", aliases: [], category: "CHANNEL", description: "Set approved reaction emojis for channel", usage: ".channelreactset ❤️🔥", permission: "OWNER", toggleKey: "channel", status: "IMPLEMENTED" },
  { name: "channelreactmode", aliases: [], category: "CHANNEL", description: "Set channel reaction selection mode (random|fixed)", usage: ".channelreactmode random|fixed", permission: "OWNER", toggleKey: "channel", status: "IMPLEMENTED" },
  { name: "channelvote", aliases: [], category: "CHANNEL", description: "Create a reaction-based channel vote", usage: ".channelvote Question | Opt1 | Opt2", permission: "OWNER", toggleKey: "channel", status: "IMPLEMENTED" },
  { name: "channelvoteresult", aliases: [], category: "CHANNEL", description: "Show recorded channel vote tallies", usage: ".channelvoteresult [voteId]", permission: "OWNER", toggleKey: "channel", status: "IMPLEMENTED" },
  { name: "channelvoteend", aliases: [], category: "CHANNEL", description: "Close an active channel vote", usage: ".channelvoteend [voteId]", permission: "OWNER", toggleKey: "channel", status: "IMPLEMENTED" },
  { name: "channelpost", aliases: [], category: "CHANNEL", description: "Send a channel post if supported by installed Baileys build", usage: ".channelpost <message>", permission: "OWNER", toggleKey: "channel", status: "PROTOCOL_GUARDED" },
  { name: "channelstats", aliases: [], category: "CHANNEL", description: "Show available channel stats without inventing metrics", usage: ".channelstats", permission: "OWNER", toggleKey: "channel", status: "PROTOCOL_GUARDED" },
  { name: "channelbackup", aliases: [], category: "CHANNEL", description: "Backup bot-side channel settings and votes", usage: ".channelbackup", permission: "OWNER", toggleKey: "channel", status: "IMPLEMENTED" },
  { name: "channelhelp", aliases: [], category: "CHANNEL", description: "Explain channel capabilities and Baileys limitations", usage: ".channelhelp", permission: "OWNER", toggleKey: "channel", status: "IMPLEMENTED" },

  // TikTok Creator Tools (Official API / OAuth safe)
  { name: "ttauth", aliases: [], category: "TIKTOK", description: "Show TikTok OAuth setup status without exposing secrets", usage: ".ttauth", permission: "PUBLIC", toggleKey: "tiktok", status: "NEEDS_API_CONFIG" },
  { name: "ttprofile", aliases: [], category: "TIKTOK", description: "Display authorized TikTok profile details when configured", usage: ".ttprofile", permission: "PUBLIC", toggleKey: "tiktok", status: "NEEDS_API_CONFIG" },
  { name: "ttstats", aliases: [], category: "TIKTOK", description: "Display authorized TikTok creator stats when permitted", usage: ".ttstats", permission: "PUBLIC", toggleKey: "tiktok", status: "NEEDS_API_CONFIG" },
  { name: "ttvideos", aliases: [], category: "TIKTOK", description: "List authorized user's TikTok videos when permitted", usage: ".ttvideos", permission: "PUBLIC", toggleKey: "tiktok", status: "NEEDS_API_CONFIG" },
  { name: "ttcaption", aliases: [], category: "TIKTOK", description: "Generate TikTok caption suggestions from a topic", usage: ".ttcaption <topic>", permission: "PUBLIC", toggleKey: "tiktok", status: "IMPLEMENTED" },
  { name: "tthashtags", aliases: [], category: "TIKTOK", description: "Suggest relevant hashtags for a video topic", usage: ".tthashtags <topic>", permission: "PUBLIC", toggleKey: "tiktok", status: "IMPLEMENTED" },
  { name: "ttideas", aliases: [], category: "TIKTOK", description: "Generate short-video content ideas", usage: ".ttideas <niche>", permission: "PUBLIC", toggleKey: "tiktok", status: "IMPLEMENTED" },
  { name: "ttscript", aliases: [], category: "TIKTOK", description: "Draft a short video script (hook, body, closing)", usage: ".ttscript <topic>", permission: "PUBLIC", toggleKey: "tiktok", status: "IMPLEMENTED" },
  { name: "ttcalendar", aliases: [], category: "TIKTOK", description: "Create a weekly TikTok posting schedule", usage: ".ttcalendar [niche]", permission: "PUBLIC", toggleKey: "tiktok", status: "IMPLEMENTED" },
  { name: "ttcompare", aliases: [], category: "TIKTOK", description: "Compare authorized TikTok video metrics when available", usage: ".ttcompare", permission: "PUBLIC", toggleKey: "tiktok", status: "NEEDS_API_CONFIG" },
  { name: "ttdraft", aliases: [], category: "TIKTOK", description: "Prepare draft upload payload via approved TikTok API", usage: ".ttdraft <title>", permission: "PUBLIC", toggleKey: "tiktok", status: "NEEDS_API_CONFIG" },
  { name: "ttpost", aliases: [], category: "TIKTOK", description: "Publish via approved TikTok API after OAuth & consent", usage: ".ttpost <caption/id>", permission: "PUBLIC", toggleKey: "tiktok", status: "NEEDS_API_CONFIG" },
  { name: "ttreport", aliases: [], category: "TIKTOK", description: "Generate creator report from available authorized metrics", usage: ".ttreport", permission: "PUBLIC", toggleKey: "tiktok", status: "NEEDS_API_CONFIG" },

  // DP Generator & Creative Studio (Honest Jimp vs API separation)
  { name: "dpgen", aliases: [], category: "CREATIVE_STUDIO", description: "Generate square DP via configured image API or Jimp template", usage: ".dpgen <prompt or name>", permission: "PUBLIC", toggleKey: "creative", status: "IMPLEMENTED" },
  { name: "dpstyle", aliases: [], category: "CREATIVE_STUDIO", description: "Set default creative theme (black-gold, royal, neon, cyber, elegant, minimal)", usage: ".dpstyle <theme>", permission: "PUBLIC", toggleKey: "creative", status: "IMPLEMENTED" },
  { name: "dpname", aliases: [], category: "CREATIVE_STUDIO", description: "Create a square name card graphic using Jimp", usage: ".dpname <Name>", permission: "PUBLIC", toggleKey: "creative", status: "IMPLEMENTED" },
  { name: "dptext", aliases: [], category: "CREATIVE_STUDIO", description: "Render styled text card image using Jimp", usage: ".dptext <Text>", permission: "PUBLIC", toggleKey: "creative", status: "IMPLEMENTED" },
  { name: "dpneon", aliases: [], category: "CREATIVE_STUDIO", description: "Create a neon-styled square graphic using Jimp", usage: ".dpneon <Text>", permission: "PUBLIC", toggleKey: "creative", status: "IMPLEMENTED" },
  { name: "dpframe", aliases: [], category: "CREATIVE_STUDIO", description: "Add a border frame to a quoted image using Jimp", usage: ".dpframe (reply to image)", permission: "PUBLIC", toggleKey: "creative", status: "IMPLEMENTED" },
  { name: "dpedit", aliases: [], category: "CREATIVE_STUDIO", description: "Edit quoted image with configured image API or Jimp fallback", usage: ".dpedit <instruction>", permission: "PUBLIC", toggleKey: "creative", status: "IMPLEMENTED" },
  { name: "logogen", aliases: [], category: "CREATIVE_STUDIO", description: "Generate a square logo emblem graphic using Jimp", usage: ".logogen <Brand Name>", permission: "PUBLIC", toggleKey: "creative", status: "IMPLEMENTED" },
  { name: "poster", aliases: [], category: "CREATIVE_STUDIO", description: "Create a poster image using Jimp template", usage: ".poster <Title | Subtitle>", permission: "PUBLIC", toggleKey: "creative", status: "IMPLEMENTED" },
  { name: "banner", aliases: [], category: "CREATIVE_STUDIO", description: "Create a wide banner graphic using Jimp", usage: ".banner <Title | Subtitle>", permission: "PUBLIC", toggleKey: "creative", status: "IMPLEMENTED" },
  { name: "shayricard", aliases: [], category: "CREATIVE_STUDIO", description: "Create a poetry card graphic from text", usage: ".shayricard <poetry text>", permission: "PUBLIC", toggleKey: "creative", status: "IMPLEMENTED" },
  { name: "birthdaycard", aliases: [], category: "CREATIVE_STUDIO", description: "Create a birthday card graphic for a name", usage: ".birthdaycard <Name>", permission: "PUBLIC", toggleKey: "creative", status: "IMPLEMENTED" },
  { name: "nameart", aliases: [], category: "CREATIVE_STUDIO", description: "Create decorative name art card using Jimp", usage: ".nameart <Name>", permission: "PUBLIC", toggleKey: "creative", status: "IMPLEMENTED" },

  // User Customization, Personal Assistant & Owner Operations
  { name: "mysettings", aliases: [], category: "SETTINGS", description: "View your personal preferences and toggles", usage: ".mysettings", permission: "PUBLIC", toggleKey: "settings", status: "IMPLEMENTED" },
  { name: "myfeatures", aliases: [], category: "SETTINGS", description: "View your personal feature ON/OFF toggles", usage: ".myfeatures", permission: "PUBLIC", toggleKey: "settings", status: "IMPLEMENTED" },
  { name: "features", aliases: [], category: "SETTINGS", description: "View available feature toggle keys and status", usage: ".features", permission: "PUBLIC", toggleKey: "settings", status: "IMPLEMENTED" },
  { name: "featureon", aliases: [], category: "SETTINGS", description: "Enable an optional feature for yourself or group (admins)", usage: ".featureon <key> [group]", permission: "PUBLIC", toggleKey: "settings", status: "IMPLEMENTED" },
  { name: "featureoff", aliases: [], category: "SETTINGS", description: "Disable an optional feature for yourself or group (admins)", usage: ".featureoff <key> [group]", permission: "PUBLIC", toggleKey: "settings", status: "IMPLEMENTED" },
  { name: "mymenu", aliases: [], category: "SETTINGS", description: "Show your personal quick menu and favorite shortcuts", usage: ".mymenu", permission: "PUBLIC", toggleKey: "settings", status: "IMPLEMENTED" },
  { name: "myprofile", aliases: [], category: "SETTINGS", description: "Show your user profile preferences and activity", usage: ".myprofile", permission: "PUBLIC", toggleKey: "settings", status: "IMPLEMENTED" },
  { name: "language", aliases: ["lang"], category: "SETTINGS", description: "Set your preferred language (en, ur, hi, skr)", usage: ".language <en|ur|hi|skr>", permission: "PUBLIC", toggleKey: "settings", status: "IMPLEMENTED" },
  { name: "timezone", aliases: ["tz"], category: "SETTINGS", description: "Set your preferred IANA timezone", usage: ".timezone <Asia/Karachi>", permission: "PUBLIC", toggleKey: "settings", status: "IMPLEMENTED" },
  { name: "resetsettings", aliases: [], category: "SETTINGS", description: "Reset your personal settings to defaults", usage: ".resetsettings", permission: "PUBLIC", toggleKey: "settings", status: "IMPLEMENTED" },
  { name: "reminder", aliases: [], category: "UTILITY", description: "Schedule a personal reminder in minutes", usage: ".reminder <minutes> <text>", permission: "PUBLIC", toggleKey: "reminders", status: "IMPLEMENTED" },
  { name: "reminders", aliases: [], category: "UTILITY", description: "List your active personal reminders", usage: ".reminders", permission: "PUBLIC", toggleKey: "reminders", status: "IMPLEMENTED" },
  { name: "reminderdel", aliases: [], category: "UTILITY", description: "Delete a reminder by number", usage: ".reminderdel <id>", permission: "PUBLIC", toggleKey: "reminders", status: "IMPLEMENTED" },
  { name: "schedule", aliases: [], category: "UTILITY", description: "Show your scheduled reminders", usage: ".schedule", permission: "PUBLIC", toggleKey: "reminders", status: "IMPLEMENTED" },
  { name: "summarize", aliases: [], category: "UTILITY", description: "Summarize supplied text into concise key points", usage: ".summarize <long text>", permission: "PUBLIC", toggleKey: "utility", status: "IMPLEMENTED" },
  { name: "unit", aliases: ["unitconvert"], category: "UTILITY", description: "Convert common length, weight, or temperature units", usage: ".unit <value> <from> <to>", permission: "PUBLIC", toggleKey: "utility", status: "IMPLEMENTED" },
  { name: "currency", aliases: [], category: "UTILITY", description: "Convert currency using live exchange rate API when available", usage: ".currency <amount> <FROM> <TO>", permission: "PUBLIC", toggleKey: "utility", status: "IMPLEMENTED" },
  { name: "texttools", aliases: [], category: "UTILITY", description: "Clean, count, or transform text", usage: ".texttools <clean|stats|upper|lower> <text>", permission: "PUBLIC", toggleKey: "utility", status: "IMPLEMENTED" },
  { name: "mediahelp", aliases: [], category: "MEDIA", description: "Show supported media commands, limits, and reply usage", usage: ".mediahelp", permission: "PUBLIC", toggleKey: "media", status: "IMPLEMENTED" },
  { name: "dashboard", aliases: [], category: "OWNER", description: "Show bot status, uptime, sessions, storage, and API health", usage: ".dashboard", permission: "OWNER", toggleKey: "owner_ops", status: "IMPLEMENTED" },
  { name: "commandsearch", aliases: ["cmdsearch"], category: "UTILITY", description: "Search registered expansion commands by keyword", usage: ".commandsearch <word>", permission: "PUBLIC", toggleKey: "utility", status: "IMPLEMENTED" },
  { name: "auditlog", aliases: [], category: "OWNER", description: "View recent redacted audit events (owner only)", usage: ".auditlog", permission: "OWNER", toggleKey: "owner_ops", status: "IMPLEMENTED" },
];

function buildRegistryLookup(existingCommandSet = new Set()) {
  const byName = new Map();
  const aliasToCanonical = new Map();

  for (const item of EXPANSION_COMMAND_META) {
    const canonical = String(item.name || "").toLowerCase().trim();
    if (!canonical) continue;
    if (existingCommandSet.has(canonical)) {
      continue;
    }
    const cleanAliases = (item.aliases || [])
      .map((a) => String(a || "").toLowerCase().trim())
      .filter((a) => a && a !== canonical && !existingCommandSet.has(a) && !byName.has(a));

    byName.set(canonical, { ...item, name: canonical, aliases: cleanAliases });
    aliasToCanonical.set(canonical, canonical);
    for (const al of cleanAliases) {
      aliasToCanonical.set(al, canonical);
    }
  }

  return { byName, aliasToCanonical, list: Array.from(byName.values()) };
}

module.exports = {
  EXPANSION_COMMAND_META,
  buildRegistryLookup,
};
