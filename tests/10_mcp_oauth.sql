-- hotel_mcp_auth keeps the OAuth sign-in of the MCP server in mcp_auth and
-- reaches nothing else. No other role reaches mcp_auth.

BEGIN;

DO $$
BEGIN
    -- Its own tables: read, add, delete, but not change.
    ASSERT has_table_privilege('hotel_mcp_auth', 'mcp_auth.tokens', 'SELECT, INSERT, DELETE'), 'hotel_mcp_auth muss Tokens verwalten koennen';
    ASSERT has_table_privilege('hotel_mcp_auth', 'mcp_auth.clients', 'SELECT, INSERT, DELETE'), 'hotel_mcp_auth muss Clients verwalten koennen';
    ASSERT NOT has_table_privilege('hotel_mcp_auth', 'mcp_auth.tokens', 'UPDATE, TRUNCATE'), 'hotel_mcp_auth darf Tokens nicht aendern';
    ASSERT has_table_privilege('hotel_mcp_auth', 'mcp_auth.used_refresh_tokens', 'SELECT, INSERT, DELETE'), 'hotel_mcp_auth muss verbrauchte Refresh-Tokens verwalten koennen';
    ASSERT (SELECT rolconnlimit FROM pg_roles WHERE rolname = 'hotel_mcp_auth') = 5, 'hotel_mcp_auth braucht eine Obergrenze fuer Verbindungen';

    -- Nothing of the hotel.
    ASSERT NOT has_table_privilege('hotel_mcp_auth', 'buchungsanfragen', 'SELECT'), 'hotel_mcp_auth darf keine Buchungsanfragen lesen';
    ASSERT NOT has_table_privilege('hotel_mcp_auth', 'rueckrufe', 'SELECT'), 'hotel_mcp_auth darf keine Rueckrufe lesen';
    ASSERT NOT has_table_privilege('hotel_mcp_auth', 'anrufe', 'SELECT'), 'hotel_mcp_auth darf keine Anrufe lesen';

    -- The other roles do not see the schema at all.
    ASSERT NOT has_schema_privilege('hotel_mcp', 'mcp_auth', 'USAGE'), 'hotel_mcp darf mcp_auth nicht sehen';
    ASSERT NOT has_schema_privilege('hotel_app', 'mcp_auth', 'USAGE'), 'hotel_app darf mcp_auth nicht sehen';
    ASSERT NOT has_schema_privilege('hotel_team', 'mcp_auth', 'USAGE'), 'hotel_team darf mcp_auth nicht sehen';
    ASSERT NOT has_schema_privilege('hotel_web', 'mcp_auth', 'USAGE'), 'hotel_web darf mcp_auth nicht sehen';
END
$$;

-- As hotel_mcp_auth: an UPDATE fails, a DELETE works.
INSERT INTO mcp_auth.clients (client_id, info) VALUES ('ci_client', '{}');
SET ROLE hotel_mcp_auth;

DO $$
BEGIN
    BEGIN
        UPDATE mcp_auth.clients SET info = '{"x": 1}' WHERE client_id = 'ci_client';
        RAISE EXCEPTION 'UPDATE haette scheitern muessen';
    EXCEPTION WHEN insufficient_privilege THEN
        NULL;
    END;
    DELETE FROM mcp_auth.clients WHERE client_id = 'ci_client';
    ASSERT NOT EXISTS (SELECT 1 FROM mcp_auth.clients WHERE client_id = 'ci_client'), 'Client wurde nicht geloescht';
END
$$;

RESET ROLE;
ROLLBACK;
