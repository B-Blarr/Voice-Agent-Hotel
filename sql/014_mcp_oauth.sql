-- Stage 8b: storage for the OAuth sign-in of the MCP server (run once, after 013).
-- Claude Desktop and claude.ai connect to the MCP server on the VPS through
-- OAuth. The server keeps the registered clients, the sign-ins waiting for the
-- password, the short-lived authorization codes and the tokens in the schema
-- mcp_auth. It writes there as hotel_mcp_auth, which may touch nothing else:
-- the tools keep reading the hotel as hotel_mcp, which cannot see mcp_auth.
-- Codes, tokens and sign-in requests are stored only as SHA-256 hashes, so a
-- copy of these tables opens nothing.
--
-- Connect as the superuser from compose.yaml:
--   sudo docker compose exec postgres psql -U n8n -d hotel
--
-- The password for hotel_mcp_auth is set interactively with \password,
-- so it never ends up in this file or in the psql history.

-- At most five connections, so a flood of sign-in requests cannot use up the
-- connections that Nina, the team area and n8n need.
CREATE ROLE hotel_mcp_auth LOGIN CONNECTION LIMIT 5;
\password hotel_mcp_auth

GRANT CONNECT ON DATABASE hotel TO hotel_mcp_auth;

-- Everything below is created by the owner role, so hotel_owner owns it.
SET ROLE hotel_owner;

CREATE SCHEMA mcp_auth;

-- Clients that registered themselves (RFC 7591), with their metadata as sent.
CREATE TABLE mcp_auth.clients (
    client_id  text PRIMARY KEY,
    info       jsonb NOT NULL,
    created_at timestamptz NOT NULL DEFAULT now()
);

-- Sign-ins between Claude's request and the password on the login page.
CREATE TABLE mcp_auth.pending_logins (
    request_hash text PRIMARY KEY,
    client_id    text NOT NULL REFERENCES mcp_auth.clients ON DELETE CASCADE,
    params       jsonb NOT NULL,
    expires_at   timestamptz NOT NULL
);

-- Authorization codes, valid for a few minutes and only once.
CREATE TABLE mcp_auth.codes (
    code_hash  text PRIMARY KEY,
    client_id  text NOT NULL REFERENCES mcp_auth.clients ON DELETE CASCADE,
    params     jsonb NOT NULL,
    expires_at timestamptz NOT NULL
);

-- Access tokens (one hour) and refresh tokens (30 days, replaced on every use).
CREATE TABLE mcp_auth.tokens (
    token_hash text PRIMARY KEY,
    kind       text NOT NULL CHECK (kind IN ('access', 'refresh')),
    client_id  text NOT NULL REFERENCES mcp_auth.clients ON DELETE CASCADE,
    scopes     text[] NOT NULL,
    resource   text,
    expires_at timestamptz NOT NULL
);
CREATE INDEX ON mcp_auth.tokens (client_id);

-- Refresh tokens that were already exchanged. If one comes back, someone holds a
-- copy, and the whole connection of that client ends (RFC 9700, 4.14).
CREATE TABLE mcp_auth.used_refresh_tokens (
    token_hash text PRIMARY KEY,
    client_id  text NOT NULL REFERENCES mcp_auth.clients ON DELETE CASCADE,
    expires_at timestamptz NOT NULL
);

RESET ROLE;

-- Reading, adding and deleting rows; nothing in the hotel schema.
GRANT USAGE ON SCHEMA mcp_auth TO hotel_mcp_auth;
GRANT SELECT, INSERT, DELETE ON ALL TABLES IN SCHEMA mcp_auth TO hotel_mcp_auth;

-- Check: the five tables list hotel_mcp_auth=ard/hotel_owner
\dp mcp_auth.*
