CREATE TABLE IF NOT EXISTS users (
  id SERIAL PRIMARY KEY,
  wa_user_id VARCHAR(100) UNIQUE NOT NULL,
  bot_name VARCHAR(120) DEFAULT 'Shahzad Zakhmi 007',
  prefix VARCHAR(10) DEFAULT '.',
  mode VARCHAR(20) DEFAULT 'PUBLIC',
  is_blocked BOOLEAN DEFAULT FALSE,
  is_banned BOOLEAN DEFAULT FALSE,
  custom_dp_url TEXT,
  custom_cp_url TEXT,
  custom_desc TEXT,
  custom_logo_url TEXT,
  custom_emoji VARCHAR(32),
  custom_menu TEXT,
  command_order JSONB DEFAULT '[]'::jsonb,
  me_voice_enabled BOOLEAN DEFAULT FALSE,
  me_voice_name VARCHAR(100) DEFAULT 'ur-PK',
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS user_permissions (
  id SERIAL PRIMARY KEY,
  owner_user_id VARCHAR(100) NOT NULL,
  target_user_id VARCHAR(100) NOT NULL,
  access_status VARCHAR(20) DEFAULT 'ALLOWED',
  UNIQUE(owner_user_id, target_user_id)
);

CREATE TABLE IF NOT EXISTS feature_toggles (
  id SERIAL PRIMARY KEY,
  scope_id VARCHAR(120) NOT NULL,
  feature_key VARCHAR(64) NOT NULL,
  is_enabled BOOLEAN DEFAULT FALSE,
  UNIQUE(scope_id, feature_key)
);

CREATE TABLE IF NOT EXISTS bad_words (
  id SERIAL PRIMARY KEY,
  scope_id VARCHAR(120) NOT NULL,
  word VARCHAR(120) NOT NULL,
  UNIQUE(scope_id, word)
);

CREATE TABLE IF NOT EXISTS link_rules (
  id SERIAL PRIMARY KEY,
  scope_id VARCHAR(120) NOT NULL,
  rule_type VARCHAR(20) NOT NULL,
  pattern VARCHAR(255) NOT NULL,
  UNIQUE(scope_id, rule_type, pattern)
);

CREATE TABLE IF NOT EXISTS user_warnings (
  id SERIAL PRIMARY KEY,
  scope_id VARCHAR(120) NOT NULL,
  member_id VARCHAR(100) NOT NULL,
  warn_count INT DEFAULT 0,
  warn_limit INT DEFAULT 2,
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  UNIQUE(scope_id, member_id)
);

CREATE TABLE IF NOT EXISTS group_settings (
  id SERIAL PRIMARY KEY,
  group_id VARCHAR(120) UNIQUE NOT NULL,
  rules_text TEXT DEFAULT '',
  tagall_enabled BOOLEAN DEFAULT TRUE,
  tagvoice_enabled BOOLEAN DEFAULT FALSE,
  tagvoice_name VARCHAR(100) DEFAULT 'ur-PK',
  last_tagall_at TIMESTAMP
);

CREATE TABLE IF NOT EXISTS command_tutorials (
  id SERIAL PRIMARY KEY,
  command_name VARCHAR(80) UNIQUE NOT NULL,
  category VARCHAR(40) NOT NULL,
  description TEXT NOT NULL,
  usage_text TEXT NOT NULL,
  required_permission VARCHAR(60) NOT NULL,
  toggle_guide TEXT NOT NULL,
  video_url TEXT
);

CREATE TABLE IF NOT EXISTS audit_logs (
  id SERIAL PRIMARY KEY,
  actor_id VARCHAR(100),
  action_name VARCHAR(100) NOT NULL,
  details TEXT,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);
