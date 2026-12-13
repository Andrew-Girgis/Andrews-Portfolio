ALTER TABLE chat_sessions ADD COLUMN landing_page TEXT;
ALTER TABLE chat_sessions ADD COLUMN referrer TEXT;
ALTER TABLE chat_sessions ADD COLUMN referrer_host TEXT;
ALTER TABLE chat_sessions ADD COLUMN utm_source TEXT;
ALTER TABLE chat_sessions ADD COLUMN utm_medium TEXT;
ALTER TABLE chat_sessions ADD COLUMN utm_campaign TEXT;
ALTER TABLE chat_sessions ADD COLUMN last_activity_at TEXT;

CREATE INDEX IF NOT EXISTS idx_chat_sessions_user_start
ON chat_sessions (user_id, start_time DESC);
