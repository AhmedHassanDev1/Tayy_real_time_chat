-- Additive only. Message actions, per-user conversation state, presence privacy, calls.
ALTER TABLE messages ADD COLUMN edited_at timestamptz;
ALTER TABLE messages ADD COLUMN reply_to text REFERENCES messages(_id) ON DELETE SET NULL;
ALTER TABLE messages ADD COLUMN forwarded boolean NOT NULL DEFAULT false;

-- Per-member conversation state. cleared_seq hides history for this member only ("delete chat").
ALTER TABLE conversation_members ADD COLUMN pinned_at timestamptz;
ALTER TABLE conversation_members ADD COLUMN archived boolean NOT NULL DEFAULT false;
ALTER TABLE conversation_members ADD COLUMN muted boolean NOT NULL DEFAULT false;
ALTER TABLE conversation_members ADD COLUMN marked_unread boolean NOT NULL DEFAULT false;
ALTER TABLE conversation_members ADD COLUMN hidden boolean NOT NULL DEFAULT false;
ALTER TABLE conversation_members ADD COLUMN cleared_seq bigint NOT NULL DEFAULT 0;

ALTER TABLE users ADD COLUMN show_presence boolean NOT NULL DEFAULT true;

-- One row per call attempt between two members of a direct conversation.
CREATE TABLE calls (
  _id             text PRIMARY KEY DEFAULT gen_random_uuid()::text,
  conversation_id text NOT NULL REFERENCES conversations(_id) ON DELETE CASCADE,
  caller_id       text NOT NULL REFERENCES users(_id) ON DELETE CASCADE,
  callee_id       text NOT NULL REFERENCES users(_id) ON DELETE CASCADE,
  media           text NOT NULL CHECK (media IN ('audio', 'video')),
  -- ringing -> active -> ended | ringing -> missed | declined | cancelled | failed
  state           text NOT NULL DEFAULT 'ringing' CHECK (state IN ('ringing', 'active', 'ended', 'missed', 'declined', 'cancelled', 'failed')),
  created_at      timestamptz NOT NULL DEFAULT now(),
  answered_at     timestamptz,
  ended_at        timestamptz
);
CREATE INDEX calls_caller_idx ON calls (caller_id, created_at DESC);
CREATE INDEX calls_callee_idx ON calls (callee_id, created_at DESC);
