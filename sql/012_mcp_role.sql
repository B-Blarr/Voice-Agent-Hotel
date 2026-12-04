-- Stage 7: a read-only role for the MCP server (run once, after 011).
-- The MCP server lets an assistant like Claude answer questions about Nina's
-- calls and the open requests. It connects as hotel_mcp, which may read
-- numbers, dates and statuses but no personal data: PostgreSQL grants SELECT
-- column by column, so names, phone numbers, email addresses, wishes, the
-- concern of a callback and the title of a call stay out of reach even for a
-- bug in the server. hotel_mcp changes nothing.
--
-- Connect as the superuser from compose.yaml:
--   sudo docker compose exec postgres psql -U n8n -d hotel
--
-- The password for hotel_mcp is set interactively with \password,
-- so it never ends up in this file or in the psql history.

CREATE ROLE hotel_mcp LOGIN;
\password hotel_mcp

GRANT CONNECT ON DATABASE hotel TO hotel_mcp;

-- Calls: when, how long, how much, how they were rated and what they led to.
-- Not the conversation ID and not the title the LLM wrote.
GRANT SELECT (beginn, dauer_sek, kosten_usd, kanal, beendet_durch, erfolgreich, stimmung, ergebnis)
    ON anruf_ergebnisse TO hotel_mcp;

-- Booking requests: what was asked for and how far the team got, not who asked.
GRANT SELECT (id, erstellt_am, kategorie, anreise, abreise, erwachsene, kinder, babys,
              betten_getrennt, barrierefrei, quelle, status)
    ON buchungsanfragen TO hotel_mcp;

-- Callbacks: only when they came in and whether they were handled.
GRANT SELECT (id, erstellt_am, status) ON rueckrufe TO hotel_mcp;

-- verfuegbarkeit() runs with the rights of the caller and reads the rooms,
-- the categories and the stays. None of them hold personal data.
GRANT SELECT ON zimmerkategorien, zimmer, belegungen TO hotel_mcp;
GRANT EXECUTE ON FUNCTION verfuegbarkeit TO hotel_mcp;

-- Check: the columns listed above appear as hotel_mcp=r/hotel_owner
\dp anruf_ergebnisse
\dp buchungsanfragen
\dp rueckrufe
