CREATE TABLE IF NOT EXISTS clicks (
  id         BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  code       TEXT NOT NULL,
  clicked_at TIMESTAMPTZ NOT NULL,
  ip         TEXT,
  user_agent TEXT,
  referer    TEXT
);

-- Day 7 analytics will ask "clicks for this code, newest first".
CREATE INDEX IF NOT EXISTS idx_clicks_code_clicked_at ON clicks (code, clicked_at);