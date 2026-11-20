ALTER TABLE room_sessions ADD COLUMN traq_user_id TEXT;

CREATE TABLE user_room_history (
    traq_user_id TEXT NOT NULL,
    room_id TEXT NOT NULL REFERENCES rooms(id) ON DELETE CASCADE,
    last_opened INTEGER NOT NULL,
    expires_at INTEGER NOT NULL,
    PRIMARY KEY (traq_user_id, room_id)
);
