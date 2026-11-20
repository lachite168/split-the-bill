CREATE TABLE rooms (
    id TEXT PRIMARY KEY NOT NULL,
    password_hash TEXT NOT NULL,
    data TEXT NOT NULL
);

CREATE TABLE room_sessions (
    token_hash TEXT PRIMARY KEY NOT NULL,
    room_id TEXT NOT NULL REFERENCES rooms(id) ON DELETE CASCADE,
    expires_at INTEGER NOT NULL
);

CREATE INDEX room_sessions_room_expiry ON room_sessions(room_id, expires_at);

CREATE TABLE record_operations (
    room_id TEXT NOT NULL REFERENCES rooms(id) ON DELETE CASCADE,
    operation_id TEXT NOT NULL,
    request TEXT NOT NULL,
    response TEXT NOT NULL,
    PRIMARY KEY (room_id, operation_id)
);
