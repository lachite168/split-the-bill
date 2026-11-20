CREATE TABLE user_room_history_new (
    traq_user_id TEXT NOT NULL,
    room_id TEXT NOT NULL,
    last_opened INTEGER NOT NULL,
    expires_at INTEGER NOT NULL,
    legacy_summary TEXT,
    PRIMARY KEY (traq_user_id, room_id)
);

INSERT INTO user_room_history_new (traq_user_id, room_id, last_opened, expires_at)
SELECT traq_user_id, room_id, last_opened, expires_at
FROM user_room_history;

DROP TABLE user_room_history;
ALTER TABLE user_room_history_new RENAME TO user_room_history;
