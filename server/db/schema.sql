-- Messenger schema (Neon Postgres). Idempotent: safe to run more than once.
-- Ids are text so existing string-based code keeps working.
-- Column names keep the original Mongo field names, quoted where camelCase.

CREATE TABLE IF NOT EXISTS users (
  _id        text PRIMARY KEY DEFAULT gen_random_uuid()::text,
  name       text NOT NULL,
  password   text,
  email      text NOT NULL UNIQUE,
  image      text,
  "Last_seen" timestamptz NOT NULL DEFAULT now(),
  "createdAt" timestamptz NOT NULL DEFAULT now(),
  "updatedAt" timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS conversations (
  _id        text PRIMARY KEY DEFAULT gen_random_uuid()::text,
  name       text,
  type       text,
  members    text[] NOT NULL DEFAULT '{}',
  "createdAt" timestamptz NOT NULL DEFAULT now(),
  "updatedAt" timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS conversations_members_idx ON conversations USING GIN (members);
CREATE INDEX IF NOT EXISTS conversations_updated_idx ON conversations ("updatedAt" DESC);

CREATE TABLE IF NOT EXISTS messages (
  _id             text PRIMARY KEY DEFAULT gen_random_uuid()::text,
  sender_id       text REFERENCES users(_id) ON DELETE CASCADE,
  conversation_id text REFERENCES conversations(_id) ON DELETE CASCADE,
  text_content    text,
  type            text,
  replay          text,
  media           jsonb NOT NULL DEFAULT '[]'::jsonb,
  deletes         text[] NOT NULL DEFAULT '{}',
  hiddens         text[] NOT NULL DEFAULT '{}',
  "createdAt"     timestamptz NOT NULL DEFAULT now(),
  "updatedAt"     timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS messages_conversation_idx ON messages (conversation_id, "createdAt");

CREATE TABLE IF NOT EXISTS stories (
  _id        text PRIMARY KEY DEFAULT gen_random_uuid()::text,
  user_id    text REFERENCES users(_id) ON DELETE CASCADE,
  url        text,
  views      text[] NOT NULL DEFAULT '{}',
  status     text,
  "createdAt" timestamptz NOT NULL DEFAULT now(),
  "updatedAt" timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS notifications (
  _id             text PRIMARY KEY DEFAULT gen_random_uuid()::text,
  conversation_id text,
  count           integer,
  "createdAt"     timestamptz NOT NULL DEFAULT now(),
  "updatedAt"     timestamptz NOT NULL DEFAULT now()
);
