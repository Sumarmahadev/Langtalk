-- Langtalk database schema (PostgreSQL)
--
-- NEW database:   run this whole file once.
--   psql -U postgres -c "CREATE DATABASE data;"
--   psql -U postgres -d data -f backend/schema.sql
--
-- EXISTING database (you already have the tables): do not run the file.
-- Run only the "UPGRADE" block at the bottom.

CREATE TABLE IF NOT EXISTS users (
    id         SERIAL PRIMARY KEY,
    username   VARCHAR(50)  NOT NULL UNIQUE,
    password   VARCHAR(255) NOT NULL,                -- bcrypt hash (60 characters)
    language   VARCHAR(10)  NOT NULL DEFAULT 'en',   -- en, hi, kn, ta, te, mr
    created_at TIMESTAMP    NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS friend_requests (
    id           SERIAL PRIMARY KEY,
    from_user_id INTEGER     NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    to_user_id   INTEGER     NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    status       VARCHAR(20) NOT NULL DEFAULT 'pending',   -- pending | accepted
    created_at   TIMESTAMP   NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_friend_requests_from ON friend_requests (from_user_id);
CREATE INDEX IF NOT EXISTS idx_friend_requests_to   ON friend_requests (to_user_id);

-- One row per call. status: ringing -> ongoing -> completed | missed | declined
CREATE TABLE IF NOT EXISTS calls (
    id               SERIAL PRIMARY KEY,
    caller_id        INTEGER     NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    callee_id        INTEGER     NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    status           VARCHAR(20) NOT NULL DEFAULT 'ringing',
    started_at       TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    answered_at      TIMESTAMPTZ,
    ended_at         TIMESTAMPTZ,
    duration_seconds INTEGER
);

CREATE INDEX IF NOT EXISTS idx_calls_caller ON calls (caller_id, started_at DESC);
CREATE INDEX IF NOT EXISTS idx_calls_callee ON calls (callee_id, started_at DESC);


-- ===================== UPGRADE (existing databases only) =====================
-- Copy and run these in SQL Shell / pgAdmin if your tables came from an older version:
--
--   ALTER TABLE users ADD COLUMN IF NOT EXISTS language VARCHAR(10) NOT NULL DEFAULT 'en';
--   ALTER TABLE users ALTER COLUMN password TYPE VARCHAR(255);
--
-- Call history needs the "calls" table: if your database is older than this file,
-- run just the CREATE TABLE calls ... and the two CREATE INDEX lines above.