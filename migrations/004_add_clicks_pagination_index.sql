-- Supports cursor pagination: WHERE code = ? ORDER BY clicked_at DESC, id DESC
CREATE INDEX IF NOT EXISTS idx_clicks_code_clicked_at_id
  ON clicks (code, clicked_at DESC, id DESC);