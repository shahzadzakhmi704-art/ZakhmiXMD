-- ZakhmiXMD Expansion Tables (PostgreSQL)
-- Preserves existing schema.sql tables and adds non-intrusive expansion tables.

CREATE TABLE IF NOT EXISTS tiktok_accounts (
  owner_jid TEXT PRIMARY KEY,
  tiktok_open_id TEXT,
  display_name TEXT,
  encrypted_access_token TEXT NOT NULL,
  encrypted_refresh_token TEXT,
  scopes TEXT,
  expires_at BIGINT,
  updated_at BIGINT NOT NULL
);

CREATE TABLE IF NOT EXISTS channel_settings (
  channel_jid TEXT PRIMARY KEY,
  configured_by TEXT NOT NULL,
  auto_react BOOLEAN NOT NULL DEFAULT FALSE,
  reaction_mode TEXT NOT NULL DEFAULT 'random',
  reaction_emojis JSONB NOT NULL DEFAULT '["🔥","❤️","⚡"]'::jsonb,
  updated_at BIGINT NOT NULL
);

CREATE TABLE IF NOT EXISTS channel_votes (
  vote_id TEXT PRIMARY KEY,
  channel_jid TEXT NOT NULL,
  question TEXT NOT NULL,
  options JSONB NOT NULL,
  counts JSONB NOT NULL,
  is_open BOOLEAN NOT NULL DEFAULT TRUE,
  created_at BIGINT NOT NULL
);

CREATE TABLE IF NOT EXISTS group_expansion_settings (
  group_jid TEXT PRIMARY KEY,
  tracking_enabled BOOLEAN NOT NULL DEFAULT FALSE,
  tracking_since BIGINT,
  welcome_template TEXT,
  goodbye_template TEXT,
  link_allow JSONB NOT NULL DEFAULT '[]'::jsonb,
  link_block JSONB NOT NULL DEFAULT '[]'::jsonb,
  bad_words JSONB NOT NULL DEFAULT '[]'::jsonb,
  warn_limit INT NOT NULL DEFAULT 3,
  slowmode_sec INT NOT NULL DEFAULT 0,
  admin_protect BOOLEAN NOT NULL DEFAULT TRUE,
  owner_protect BOOLEAN NOT NULL DEFAULT TRUE,
  updated_at BIGINT NOT NULL
);

CREATE TABLE IF NOT EXISTS group_member_adds (
  group_jid TEXT NOT NULL,
  adder_jid TEXT NOT NULL,
  added_count BIGINT NOT NULL DEFAULT 0,
  last_added_at BIGINT,
  PRIMARY KEY (group_jid, adder_jid)
);

CREATE TABLE IF NOT EXISTS user_preferences (
  user_jid TEXT PRIMARY KEY,
  language TEXT NOT NULL DEFAULT 'en',
  timezone TEXT NOT NULL DEFAULT 'Asia/Karachi',
  dp_style TEXT NOT NULL DEFAULT 'black-gold',
  disabled_features JSONB NOT NULL DEFAULT '[]'::jsonb,
  updated_at BIGINT NOT NULL
);

CREATE TABLE IF NOT EXISTS expansion_audit_logs (
  id BIGSERIAL PRIMARY KEY,
  actor_jid TEXT NOT NULL,
  action TEXT NOT NULL,
  target_jid TEXT,
  detail TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
