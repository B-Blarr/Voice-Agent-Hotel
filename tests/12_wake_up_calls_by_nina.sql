-- Wake-up calls Nina makes herself: which numbers are allowed, the limits, the
-- attempts, the handover to the team and that the number never stays longer
-- than needed.

BEGIN;

DO $$
BEGIN
    ASSERT has_function_privilege('hotel_app', 'weckrufe_faellig()', 'EXECUTE'), 'hotel_app muss faellige Weckrufe holen';
    ASSERT has_function_privilege('hotel_app', 'weckruf_erledigt(bigint)', 'EXECUTE'), 'hotel_app muss Weckrufe abschliessen';
    ASSERT has_function_privilege('hotel_app', 'weckrufe_ans_team()', 'EXECUTE'), 'hotel_app muss Weckrufe uebergeben';
    ASSERT has_function_privilege('hotel_app', 'weckruf_ans_team(bigint)', 'EXECUTE'), 'hotel_app muss einen Weckruf uebergeben';
    ASSERT NOT has_function_privilege('hotel_team', 'weckruf_ans_team(bigint)', 'EXECUTE'), 'Die Funktionen sind nur fuer den Workflow';
    ASSERT NOT has_any_column_privilege('hotel_app', 'weckrufe', 'UPDATE'), 'hotel_app aendert nur ueber die Funktionen';
    ASSERT NOT has_function_privilege('hotel_team', 'weckrufe_faellig()', 'EXECUTE'), 'Die Funktionen sind nur fuer den Workflow';
    ASSERT NOT has_function_privilege('hotel_web', 'weckrufe_faellig()', 'EXECUTE'), 'Die Funktionen sind nur fuer den Workflow';
    ASSERT NOT has_function_privilege('hotel_mcp', 'weckruf_erledigt(bigint)', 'EXECUTE'), 'Die Funktionen sind nur fuer den Workflow';

    -- The number is for the call, not for the team or the MCP server.
    ASSERT NOT has_column_privilege('hotel_team', 'weckrufe', 'telefon', 'SELECT'), 'hotel_team braucht die Nummer nicht';
    ASSERT NOT has_column_privilege('hotel_mcp', 'weckrufe', 'telefon', 'SELECT'), 'hotel_mcp darf keine Nummer lesen';
    ASSERT NOT EXISTS (
        SELECT 1 FROM information_schema.columns
        WHERE table_name = 'weckrufe_team' AND column_name = 'telefon'
    ), 'Die Nummer gehoert nicht in die Sicht fuer das Team';
END
$$;

-- German landline and mobile numbers only.
DO $$
DECLARE
    nummer text;
BEGIN
    FOREACH nummer IN ARRAY ARRAY['+4915112345678', '+491701234567', '+4953521234', '+4930123456', '+4990112345'] LOOP
        INSERT INTO weckrufe (zimmer, nachname, weckzeit, telefon)
        VALUES ('101', 'Test', now() + interval '1 day', nummer);
        DELETE FROM weckrufe;
    END LOOP;

    FOREACH nummer IN ARRAY ARRAY['+49900123456', '+49137123456', '+49180123456', '+4911833123',
                                  '+49700123456', '+49800123456', '+43123456789', '015112345678', '+49 151 12345678', ''] LOOP
        BEGIN
            INSERT INTO weckrufe (zimmer, nachname, weckzeit, telefon)
            VALUES ('101', 'Test', now() + interval '1 day', nummer);
            RAISE EXCEPTION 'Die Nummer "%" haette scheitern muessen', nummer;
        EXCEPTION WHEN check_violation THEN NULL;
        END;
    END LOOP;
END
$$;

-- Three open calls per number, the fourth goes to the team. Another number still works.
INSERT INTO weckrufe (zimmer, nachname, weckzeit, telefon)
SELECT '101', 'Grenze', now() + n * interval '1 day', '+4915100000001' FROM generate_series(1, 4) n;
INSERT INTO weckrufe (zimmer, nachname, weckzeit, telefon)
VALUES ('102', 'Andere', now() + interval '1 day', '+4915100000002');

DO $$
BEGIN
    ASSERT (SELECT count(telefon) FROM weckrufe WHERE nachname = 'Grenze') = 3, 'Hoechstens drei Weckrufe je Nummer';
    ASSERT (SELECT count(*) FROM weckrufe WHERE nachname = 'Grenze') = 4, 'Der vierte bleibt fuer das Team gespeichert';
    ASSERT (SELECT telefon IS NOT NULL FROM weckrufe WHERE nachname = 'Andere'), 'Eine andere Nummer ist nicht betroffen';
END
$$;
DELETE FROM weckrufe;

-- Ten calls by Nina a day, the eleventh goes to the team.
INSERT INTO weckrufe (zimmer, nachname, weckzeit, telefon)
SELECT '101', 'Tag', date_trunc('day', now(), 'Europe/Berlin') + interval '2 days 6 hours' + n * interval '1 minute',
       '+49151000001' || lpad(n::text, 2, '0')
FROM generate_series(1, 11) n;

DO $$
BEGIN
    ASSERT (SELECT count(telefon) FROM weckrufe WHERE nachname = 'Tag') = 10, 'Hoechstens zehn Weckrufe von Nina am Tag';
END
$$;
DELETE FROM weckrufe;

-- Which calls are due.
INSERT INTO weckrufe (erstellt_am, zimmer, nachname, weckzeit, telefon) VALUES
    (now() - interval '8 hours', '101', 'Faellig',  now(),                          '+4915100000001'),
    (now() - interval '8 hours', '102', 'Spaeter',  now() + interval '1 minute',    '+4915100000002'),
    (now() - interval '8 hours', '103', 'Verpasst', now() - interval '16 minutes',  '+4915100000003'),
    (now() - interval '8 hours', '104', 'Team',     now(),                          NULL);

SET LOCAL ROLE hotel_app;

DO $$
DECLARE
    namen text[];
BEGIN
    SELECT array_agg(nachname) INTO namen FROM weckrufe_faellig();
    ASSERT namen = ARRAY['Faellig'], format('Nur der faellige Weckruf erwartet, nicht %s', namen);
    ASSERT NOT EXISTS (SELECT 1 FROM weckrufe_faellig()), 'Derselbe Weckruf darf nicht sofort noch einmal kommen';

    -- What Nina missed goes to the team, once.
    SELECT array_agg(nachname) INTO namen FROM weckrufe_ans_team();
    ASSERT namen = ARRAY['Verpasst'], format('Nur der verpasste Weckruf erwartet, nicht %s', namen);
    ASSERT NOT EXISTS (SELECT 1 FROM weckrufe_ans_team()), 'Jeder Weckruf wird nur einmal uebergeben';

    -- A call that Nina has not made cannot be marked as done.
    ASSERT NOT weckruf_erledigt((SELECT id FROM weckrufe WHERE nachname = 'Spaeter')), 'Ohne Versuch kein Abschluss';
    ASSERT weckruf_erledigt((SELECT id FROM weckrufe WHERE nachname = 'Faellig')), 'Der Weckruf muss sich abschliessen lassen';
    ASSERT NOT weckruf_erledigt((SELECT id FROM weckrufe WHERE nachname = 'Faellig')), 'Ein zweites Mal aendert nichts';

    ASSERT (SELECT status = 'erledigt' AND telefon IS NULL FROM weckrufe WHERE nachname = 'Faellig'),
        'Nach dem Weckruf muss die Nummer weg sein';
    ASSERT (SELECT status = 'offen' AND telefon IS NULL FROM weckrufe WHERE nachname = 'Verpasst'),
        'Nach der Uebergabe bleibt der Weckruf offen, ohne Nummer';
END
$$;

RESET ROLE;
DELETE FROM weckrufe;

-- Nobody answers: second attempt after five minutes, then the team.
INSERT INTO weckrufe (erstellt_am, zimmer, nachname, weckzeit, telefon, versuche, letzter_versuch_am) VALUES
    (now() - interval '8 hours', '101', 'Wartet',  now() - interval '4 minutes',  '+4915100000001', 1, now() - interval '4 minutes'),
    (now() - interval '8 hours', '102', 'Zweiter', now() - interval '5 minutes',  '+4915100000002', 1, now() - interval '5 minutes'),
    (now() - interval '8 hours', '103', 'Laeuft',  now() - interval '9 minutes',  '+4915100000003', 2, now() - interval '4 minutes'),
    (now() - interval '8 hours', '104', 'Vorbei',  now() - interval '10 minutes', '+4915100000004', 2, now() - interval '5 minutes');

DO $$
DECLARE
    namen text[];
BEGIN
    SELECT array_agg(nachname) INTO namen FROM weckrufe_faellig() WHERE versuch = 2;
    ASSERT namen = ARRAY['Zweiter'], format('Nur der zweite Versuch erwartet, nicht %s', namen);
    SELECT array_agg(nachname) INTO namen FROM weckrufe_ans_team();
    ASSERT namen = ARRAY['Vorbei'], format('Nur der erfolglose Weckruf erwartet, nicht %s', namen);
END
$$;

-- The guest who answers the second attempt late still counts as reached.
DO $$
BEGIN
    ASSERT weckruf_erledigt((SELECT id FROM weckrufe WHERE nachname = 'Vorbei')), 'Auch kurz nach der Uebergabe noch moeglich';
END
$$;
DELETE FROM weckrufe;

-- The wrong person answered: the number goes at once, the call stays open.
INSERT INTO weckrufe (erstellt_am, zimmer, nachname, weckzeit, telefon, versuche, letzter_versuch_am) VALUES
    (now() - interval '8 hours', '101', 'Falsch',     now() - interval '1 minute', '+4915100000001', 1, now() - interval '1 minute'),
    (now() - interval '8 hours', '102', 'Unberuehrt', now() + interval '1 hour',   '+4915100000002', 0, NULL);

SET LOCAL ROLE hotel_app;

DO $$
BEGIN
    ASSERT (SELECT nachname FROM weckruf_ans_team((SELECT id FROM weckrufe WHERE nachname = 'Falsch'))) = 'Falsch',
        'Der Weckruf muss ans Team gehen';
    ASSERT NOT EXISTS (SELECT 1 FROM weckruf_ans_team((SELECT id FROM weckrufe WHERE nachname = 'Falsch'))),
        'Ein zweites Mal gibt es nichts zu uebergeben';
    ASSERT NOT EXISTS (SELECT 1 FROM weckruf_ans_team((SELECT id FROM weckrufe WHERE nachname = 'Unberuehrt'))),
        'Ohne Versuch keine Uebergabe';
    ASSERT (SELECT status = 'offen' AND telefon IS NULL FROM weckrufe WHERE nachname = 'Falsch'),
        'Der Weckruf bleibt offen, die Nummer ist weg';
    ASSERT (SELECT telefon IS NOT NULL FROM weckrufe WHERE nachname = 'Unberuehrt'),
        'Andere Weckrufe bleiben unberuehrt';
END
$$;

RESET ROLE;
DELETE FROM weckrufe;

-- Three due at the same time: two now, the third a minute later.
INSERT INTO weckrufe (erstellt_am, zimmer, nachname, weckzeit, telefon)
SELECT now() - interval '8 hours', '10' || n, 'Zugleich', now(), '+491510000000' || n FROM generate_series(1, 3) n;

DO $$
BEGIN
    ASSERT (SELECT count(*) FROM weckrufe_faellig()) = 2, 'Hoechstens zwei Anrufe zugleich';
    ASSERT (SELECT count(*) FROM weckrufe_faellig()) = 1, 'Der dritte kommt danach';
END
$$;

-- When the team cancels a call, the number goes too.
SET LOCAL ROLE hotel_team;
UPDATE weckrufe SET status = 'storniert' WHERE zimmer = '101';

DO $$
BEGIN
    ASSERT (SELECT NOT nina_ruft_an FROM weckrufe_team WHERE zimmer = '101'), 'Ein stornierter Weckruf wird nicht angerufen';
    ASSERT (SELECT nina_ruft_an AND versuche = 1 FROM weckrufe_team WHERE zimmer = '102'), 'Das Team sieht, dass Nina anruft';
END
$$;
RESET ROLE;

DO $$
BEGIN
    ASSERT (SELECT telefon IS NULL FROM weckrufe WHERE zimmer = '101'), 'Beim Stornieren muss die Nummer weg';
END
$$;

-- Nina's own calls count separately, all others as before.
INSERT INTO anrufe (anruf_id, beginn, dauer_sek, kanal, richtung) VALUES ('conv_ci_raus', now(), 20, 'sip_trunk', 'ausgehend');
INSERT INTO anrufe (anruf_id, beginn, dauer_sek, kanal) VALUES ('conv_ci_rein', now(), 20, 'sip_trunk');

DO $$
BEGIN
    ASSERT (SELECT ergebnis FROM anruf_ergebnisse WHERE anruf_id = 'conv_ci_raus') = 'weckanruf', 'Ein ausgehender Anruf ist ein Weckanruf';
    ASSERT (SELECT ergebnis FROM anruf_ergebnisse WHERE anruf_id = 'conv_ci_rein') = 'auskunft', 'Eingehende Anrufe zaehlen wie bisher';
END
$$;

ROLLBACK;
