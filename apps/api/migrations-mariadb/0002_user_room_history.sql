ALTER TABLE room_sessions ADD COLUMN IF NOT EXISTS traq_user_id CHAR(36) CHARACTER SET ascii COLLATE ascii_bin NULL;

CREATE TABLE IF NOT EXISTS user_room_history (
    traq_user_id CHAR(36) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
    room_id VARCHAR(32) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
    last_opened BIGINT NOT NULL,
    expires_at BIGINT NOT NULL,
    legacy_summary TEXT,
    PRIMARY KEY (traq_user_id, room_id)
) ENGINE = InnoDB DEFAULT CHARSET = utf8mb4;
