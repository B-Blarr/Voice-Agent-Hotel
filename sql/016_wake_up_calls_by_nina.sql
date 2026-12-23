-- Stage 3b: Nina makes the wake-up calls herself (run once, after 015).
-- For that she needs the guest's phone number. It is stored only until the
-- guest has been reached or the team takes over, and only for German landline
-- and mobile numbers. A wake-up call without a number is made by the team.
-- n8n asks every minute which calls are due. No answer means not reached:
-- Nina tries a second time after five minutes and then hands over to the team.
--
-- Connect as the superuser from compose.yaml:
--   sudo docker compose exec postgres psql -U n8n -d hotel

SET ROLE hotel_owner;

-- Mobile numbers start with 15, 16 or 17, area codes with 2 to 9. That leaves
-- out 0137, 0180 and 0118; 0700, 0800 and 0900 are excluded by name.
ALTER TABLE weckrufe
    ADD COLUMN telefon             text,
    ADD COLUMN versuche            smallint NOT NULL DEFAULT 0,
    ADD COLUMN letzter_versuch_am  timestamptz,
    ADD CONSTRAINT deutsche_rufnummer CHECK (
        telefon ~ '^\+49(1[5-7]\d{8,9}|(?!700|800|900)[2-9]\d{5,11})$'
    ),
    ADD CONSTRAINT nummer_nur_solange_offen CHECK (telefon IS NULL OR status = 'offen'),
    ADD CONSTRAINT hoechstens_zwei_versuche CHECK (versuche BETWEEN 0 AND 2);

-- Limits against abuse and cost: three open calls per number and ten calls by
-- Nina a day. Beyond that the call is stored without the number, so the team
-- makes it. The lock keeps two orders at the same moment from passing both.
CREATE FUNCTION weckruf_grenzen_pruefen()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = public, pg_temp
AS $$
BEGIN
    IF NEW.telefon IS NULL THEN
        RETURN NEW;
    END IF;
    PERFORM pg_advisory_xact_lock(hashtext('weckruf_grenzen'));
    IF (SELECT count(*) FROM weckrufe w WHERE w.telefon = NEW.telefon) >= 3
       OR (SELECT count(*) FROM weckrufe w
           WHERE (w.telefon IS NOT NULL OR w.versuche > 0)
             AND (w.weckzeit AT TIME ZONE 'Europe/Berlin')::date
                 = (NEW.weckzeit AT TIME ZONE 'Europe/Berlin')::date) >= 10
    THEN
        NEW.telefon := NULL;
    END IF;
    RETURN NEW;
END;
$$;

CREATE TRIGGER weckruf_grenzen
    BEFORE INSERT ON weckrufe
    FOR EACH ROW EXECUTE FUNCTION weckruf_grenzen_pruefen();

-- The number goes as soon as the call is done or cancelled, whoever does it.
CREATE FUNCTION weckruf_nummer_loeschen()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = public, pg_temp
AS $$
BEGIN
    NEW.telefon := NULL;
    RETURN NEW;
END;
$$;

CREATE TRIGGER weckruf_nummer
    BEFORE UPDATE ON weckrufe
    FOR EACH ROW WHEN (NEW.status <> 'offen')
    EXECUTE FUNCTION weckruf_nummer_loeschen();

-- Takes up to two due calls and counts the attempt in the same step, so no
-- call is made twice. Two, because Nina speaks to two callers at a time.
-- After 15 minutes it is too late for Nina, then the team takes over.
CREATE FUNCTION weckrufe_faellig()
RETURNS TABLE (id bigint, telefon text, zimmer text, nachname text, weckzeit timestamptz, versuch smallint)
LANGUAGE sql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
    UPDATE weckrufe w
    SET versuche = w.versuche + 1, letzter_versuch_am = now()
    WHERE w.id IN (
        SELECT f.id FROM weckrufe f
        WHERE f.status = 'offen'
          AND f.telefon IS NOT NULL
          AND f.versuche < 2
          AND f.weckzeit <= now()
          AND f.weckzeit > now() - interval '15 minutes'
          AND (f.letzter_versuch_am IS NULL OR f.letzter_versuch_am <= now() - interval '5 minutes')
        ORDER BY f.weckzeit, f.id
        LIMIT 2
        FOR UPDATE SKIP LOCKED
    )
    RETURNING w.id, w.telefon, w.zimmer, w.nachname, w.weckzeit, w.versuche;
$$;

-- The guest answered. Works only shortly after an attempt, so nobody can mark
-- a call as done that Nina has not made.
CREATE FUNCTION weckruf_erledigt(p_id bigint)
RETURNS boolean
LANGUAGE sql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
    WITH erledigt AS (
        UPDATE weckrufe
        SET status = 'erledigt'
        WHERE id = p_id
          AND status = 'offen'
          AND letzter_versuch_am > now() - interval '10 minutes'
        RETURNING id
    )
    SELECT EXISTS (SELECT 1 FROM erledigt);
$$;

-- Hands over what Nina could not finish: two attempts without an answer, or a
-- time that has passed because n8n was down. The number goes, the call stays
-- open for the team. Returns each call once, for the email to the team.
CREATE FUNCTION weckrufe_ans_team()
RETURNS TABLE (id bigint, zimmer text, nachname text, weckzeit timestamptz, versuche smallint)
LANGUAGE sql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
    UPDATE weckrufe w
    SET telefon = NULL
    WHERE w.status = 'offen'
      AND w.telefon IS NOT NULL
      AND (w.letzter_versuch_am IS NULL OR w.letzter_versuch_am <= now() - interval '5 minutes')
      AND (w.versuche >= 2 OR w.weckzeit <= now() - interval '15 minutes')
    RETURNING w.id, w.zimmer, w.nachname, w.weckzeit, w.versuche;
$$;

-- The team sees who makes the call and how often Nina has tried, but not the number.
CREATE OR REPLACE VIEW weckrufe_team AS
SELECT w.id, w.erstellt_am, w.zimmer, w.nachname, w.weckzeit, w.anruf_id, w.status,
       EXISTS (
           SELECT 1 FROM belegungen b
           WHERE b.zimmer = w.zimmer
             AND b.anreise < (w.weckzeit AT TIME ZONE 'Europe/Berlin')::date
             AND b.abreise >= (w.weckzeit AT TIME ZONE 'Europe/Berlin')::date
       ) AS zimmer_belegt,
       w.telefon IS NOT NULL AS nina_ruft_an,
       w.versuche
FROM weckrufe w;

-- Calls from Nina to a guest are stored like the others, but count separately.
ALTER TABLE anrufe
    ADD COLUMN richtung text NOT NULL DEFAULT 'eingehend'
    CHECK (richtung IN ('eingehend', 'ausgehend'));

CREATE OR REPLACE VIEW anruf_ergebnisse AS
SELECT a.anruf_id, a.beginn, a.dauer_sek, a.kosten_credits, a.kosten_usd, a.kanal,
       a.beendet_durch, a.erfolgreich, a.titel, a.stimmung, a.eingegangen_am,
       CASE
           WHEN a.richtung = 'ausgehend'
               THEN 'weckanruf'
           WHEN EXISTS (SELECT 1 FROM buchungsanfragen b WHERE b.anruf_id = a.anruf_id)
               THEN 'buchungsanfrage'
           WHEN EXISTS (SELECT 1 FROM rueckrufe r WHERE r.anruf_id = a.anruf_id)
               THEN 'rueckruf'
           WHEN EXISTS (SELECT 1 FROM weckrufe w WHERE w.anruf_id = a.anruf_id)
               THEN 'weckruf'
           ELSE 'auskunft'
       END AS ergebnis
FROM anrufe a;

RESET ROLE;

-- The workflow makes the calls through the three functions and still cannot
-- change a row on its own.
REVOKE EXECUTE ON FUNCTION weckrufe_faellig(), weckruf_erledigt(bigint), weckrufe_ans_team() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION weckrufe_faellig(), weckruf_erledigt(bigint), weckrufe_ans_team() TO hotel_app;

-- The team keeps every column it had, the number is not one of them.
REVOKE SELECT ON weckrufe FROM hotel_team;
GRANT SELECT (id, erstellt_am, zimmer, nachname, weckzeit, anruf_id, status) ON weckrufe TO hotel_team;

-- Check: hotel_team no longer reads the whole table, only the seven columns
\dp weckrufe
\df weckruf*
