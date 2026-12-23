-- Stage 3b: hand a single wake-up call over to the team (run once, after 016).
-- Nina uses it when she reaches the wrong person: the number goes at once, so
-- she never calls it again, and the call stays open for the team.
--
-- Connect as the superuser from compose.yaml:
--   sudo docker compose exec postgres psql -U n8n -d hotel

SET ROLE hotel_owner;

-- Like weckruf_erledigt() only shortly after an attempt. Returns the call for
-- the email to the team, or nothing if there was nothing to hand over.
CREATE FUNCTION weckruf_ans_team(p_id bigint)
RETURNS TABLE (id bigint, zimmer text, nachname text, weckzeit timestamptz, versuche smallint)
LANGUAGE sql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
    UPDATE weckrufe w
    SET telefon = NULL
    WHERE w.id = p_id
      AND w.status = 'offen'
      AND w.telefon IS NOT NULL
      AND w.letzter_versuch_am > now() - interval '10 minutes'
    RETURNING w.id, w.zimmer, w.nachname, w.weckzeit, w.versuche;
$$;

RESET ROLE;

REVOKE EXECUTE ON FUNCTION weckruf_ans_team(bigint) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION weckruf_ans_team(bigint) TO hotel_app;

-- Check: hotel_app=X
\df+ weckruf_ans_team
