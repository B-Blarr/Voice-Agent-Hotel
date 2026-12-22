-- Stage 3: wake-up calls (run once, after 014).
-- Guests in the house ask Nina to wake them. She records the room, the last
-- name and the time, and the team carries the call out. Nina never learns
-- whether a room is occupied: only the team sees that, next to each call.
-- A wake-up call holds a name, so it is deleted 7 days after its time.
--
-- Connect as the superuser from compose.yaml:
--   sudo docker compose exec postgres psql -U n8n -d hotel

SET ROLE hotel_owner;

CREATE TABLE weckrufe (
    id           bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    erstellt_am  timestamptz NOT NULL DEFAULT now(),
    zimmer       text NOT NULL REFERENCES zimmer (nummer),
    nachname     text NOT NULL,
    weckzeit     timestamptz NOT NULL,
    anruf_id     text,
    status       text NOT NULL DEFAULT 'offen'
                 CHECK (status IN ('offen', 'erledigt', 'storniert')),
    CONSTRAINT weckzeit_in_der_zukunft CHECK (weckzeit > erstellt_am),
    CONSTRAINT hoechstens_sieben_tage CHECK (weckzeit <= erstellt_am + interval '7 days')
);

-- One call per room and time, so a tool call that runs twice stores it once.
-- A cancelled call does not count, so the guest can order it again.
CREATE UNIQUE INDEX ein_weckruf_pro_zimmer_und_zeit
    ON weckrufe (zimmer, weckzeit) WHERE status <> 'storniert';

-- For the team: whether someone stays in the room the night before the call,
-- that is arrival before the day of the call and departure on it or later.
-- The day is taken in the hotel's time zone, whatever the session uses.
CREATE VIEW weckrufe_team AS
SELECT w.*,
       EXISTS (
           SELECT 1 FROM belegungen b
           WHERE b.zimmer = w.zimmer
             AND b.anreise < (w.weckzeit AT TIME ZONE 'Europe/Berlin')::date
             AND b.abreise >= (w.weckzeit AT TIME ZONE 'Europe/Berlin')::date
       ) AS zimmer_belegt
FROM weckrufe w;

-- A call that ordered a wake-up call now counts as such in the evaluation.
CREATE OR REPLACE VIEW anruf_ergebnisse AS
SELECT a.*,
       CASE
           WHEN EXISTS (SELECT 1 FROM buchungsanfragen b WHERE b.anruf_id = a.anruf_id)
               THEN 'buchungsanfrage'
           WHEN EXISTS (SELECT 1 FROM rueckrufe r WHERE r.anruf_id = a.anruf_id)
               THEN 'rueckruf'
           WHEN EXISTS (SELECT 1 FROM weckrufe w WHERE w.anruf_id = a.anruf_id)
               THEN 'weckruf'
           ELSE 'auskunft'
       END AS ergebnis
FROM anrufe a;

-- The nightly cleanup also removes wake-up calls 7 days after their time.
CREATE OR REPLACE FUNCTION alte_daten_loeschen()
RETURNS TABLE (tabelle text, geloescht bigint)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
    anzahl bigint;
BEGIN
    DELETE FROM buchungsanfragen WHERE erstellt_am < now() - interval '30 days';
    GET DIAGNOSTICS anzahl = ROW_COUNT;
    tabelle := 'buchungsanfragen'; geloescht := anzahl; RETURN NEXT;

    DELETE FROM rueckrufe WHERE erstellt_am < now() - interval '30 days';
    GET DIAGNOSTICS anzahl = ROW_COUNT;
    tabelle := 'rueckrufe'; geloescht := anzahl; RETURN NEXT;

    DELETE FROM anrufe WHERE beginn < now() - interval '90 days';
    GET DIAGNOSTICS anzahl = ROW_COUNT;
    tabelle := 'anrufe'; geloescht := anzahl; RETURN NEXT;

    DELETE FROM weckrufe WHERE weckzeit < now() - interval '7 days';
    GET DIAGNOSTICS anzahl = ROW_COUNT;
    tabelle := 'weckrufe'; geloescht := anzahl; RETURN NEXT;
END;
$$;

RESET ROLE;

-- The workflow records wake-up calls and reads them back, like the requests.
GRANT SELECT, INSERT ON weckrufe TO hotel_app;

-- The team reads the calls with the hint and changes only the status.
-- An UPDATE finds its row by id, so the team also reads the table itself.
GRANT SELECT ON weckrufe, weckrufe_team TO hotel_team;
GRANT UPDATE (status) ON weckrufe TO hotel_team;

-- The MCP server sees when calls are due and whether they were made,
-- not the room or the name.
GRANT SELECT (id, erstellt_am, weckzeit, status) ON weckrufe TO hotel_mcp;

-- Check: hotel_app=ar, hotel_team only status: w, hotel_mcp only four columns
\dp weckrufe
\dp weckrufe_team
