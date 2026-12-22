-- Wake-up calls: who may do what, which values the table refuses, the hint
-- for the team and the outcome of the call that ordered one.

BEGIN;

DO $$
BEGIN
    -- The workflow records and reads them, but changes nothing.
    ASSERT has_table_privilege('hotel_app', 'weckrufe', 'SELECT, INSERT'), 'hotel_app muss Weckrufe anlegen';
    ASSERT NOT has_table_privilege('hotel_app', 'weckrufe', 'UPDATE, DELETE, TRUNCATE'), 'hotel_app darf Weckrufe nicht aendern';
    ASSERT NOT has_table_privilege('hotel_app', 'weckrufe_team', 'SELECT'), 'Der Belegungshinweis ist nicht fuer Nina';

    -- The team reads them with the hint and changes only the status.
    ASSERT has_table_privilege('hotel_team', 'weckrufe_team', 'SELECT'), 'hotel_team muss die Weckrufe lesen';
    ASSERT has_column_privilege('hotel_team', 'weckrufe', 'status', 'UPDATE'), 'hotel_team muss den Status setzen';
    ASSERT NOT has_column_privilege('hotel_team', 'weckrufe', 'weckzeit', 'UPDATE'), 'hotel_team darf die Weckzeit nicht aendern';
    ASSERT NOT has_table_privilege('hotel_team', 'weckrufe', 'INSERT, DELETE, TRUNCATE'), 'hotel_team darf keine Weckrufe anlegen oder loeschen';
    ASSERT NOT has_table_privilege('hotel_team', 'belegungen', 'SELECT'), 'hotel_team braucht die Belegungen nicht selbst';

    -- The MCP server sees times and statuses, not the room or the name.
    ASSERT has_column_privilege('hotel_mcp', 'weckrufe', 'weckzeit', 'SELECT'), 'hotel_mcp muss die Weckzeit lesen';
    ASSERT NOT has_column_privilege('hotel_mcp', 'weckrufe', 'nachname', 'SELECT'), 'hotel_mcp darf keinen Namen lesen';
    ASSERT NOT has_column_privilege('hotel_mcp', 'weckrufe', 'zimmer', 'SELECT'), 'hotel_mcp darf kein Zimmer lesen';

    -- The website has nothing to do with them.
    ASSERT NOT has_any_column_privilege('hotel_web', 'weckrufe', 'SELECT, INSERT'), 'hotel_web hat mit Weckrufen nichts zu tun';
END
$$;

-- What the table refuses.
DO $$
BEGIN
    BEGIN
        INSERT INTO weckrufe (zimmer, nachname, weckzeit) VALUES ('999', 'Test', now() + interval '1 day');
        RAISE EXCEPTION 'Ein unbekanntes Zimmer haette scheitern muessen';
    EXCEPTION WHEN foreign_key_violation THEN NULL;
    END;
    BEGIN
        INSERT INTO weckrufe (zimmer, nachname, weckzeit) VALUES ('101', 'Test', now() - interval '1 minute');
        RAISE EXCEPTION 'Eine Weckzeit in der Vergangenheit haette scheitern muessen';
    EXCEPTION WHEN check_violation THEN NULL;
    END;
    BEGIN
        INSERT INTO weckrufe (zimmer, nachname, weckzeit) VALUES ('101', 'Test', now() + interval '8 days');
        RAISE EXCEPTION 'Mehr als 7 Tage im Voraus haette scheitern muessen';
    EXCEPTION WHEN check_violation THEN NULL;
    END;
END
$$;

-- As the workflow: a call is stored once, even if the tool runs twice.
SET LOCAL ROLE hotel_app;

INSERT INTO weckrufe (zimmer, nachname, weckzeit, anruf_id)
VALUES ('101', 'Muster', date_trunc('day', now()) + interval '1 day 6 hours 30 minutes', 'conv_ci_weckruf');

DO $$
BEGIN
    INSERT INTO weckrufe (zimmer, nachname, weckzeit)
    VALUES ('101', 'Muster', date_trunc('day', now()) + interval '1 day 6 hours 30 minutes');
    RAISE EXCEPTION 'Ein doppelter Weckruf haette scheitern muessen';
EXCEPTION WHEN unique_violation THEN NULL;
END
$$;

RESET ROLE;

-- A cancelled call makes room for the same time again.
UPDATE weckrufe SET status = 'storniert' WHERE anruf_id = 'conv_ci_weckruf';
INSERT INTO weckrufe (zimmer, nachname, weckzeit)
VALUES ('101', 'Muster', date_trunc('day', now()) + interval '1 day 6 hours 30 minutes');

-- The hint: room 101 is occupied the night before tomorrow, room 102 is not.
INSERT INTO belegungen (zimmer, anreise, abreise)
VALUES ('101', current_date, current_date + 1);
INSERT INTO weckrufe (zimmer, nachname, weckzeit)
VALUES ('102', 'Leer', date_trunc('day', now()) + interval '1 day 7 hours');

-- The outcome of the call that ordered one.
INSERT INTO anrufe (anruf_id, beginn, dauer_sek, kanal)
VALUES ('conv_ci_weckruf', now(), 60, 'sip_trunk');

SET LOCAL ROLE hotel_team;

DO $$
BEGIN
    ASSERT (SELECT bool_and(zimmer_belegt) FROM weckrufe_team WHERE zimmer = '101'), 'Zimmer 101 ist belegt';
    ASSERT NOT (SELECT zimmer_belegt FROM weckrufe_team WHERE zimmer = '102'), 'Zimmer 102 ist nicht belegt';
    ASSERT (SELECT ergebnis FROM anruf_ergebnisse WHERE anruf_id = 'conv_ci_weckruf') = 'weckruf',
        'Der Anruf muss als Weckruf zaehlen';
END
$$;

-- The team may set the status, but not the time.
UPDATE weckrufe SET status = 'erledigt' WHERE zimmer = '102';

DO $$
BEGIN
    UPDATE weckrufe SET weckzeit = weckzeit + interval '1 hour' WHERE zimmer = '102';
    RAISE EXCEPTION 'Die Weckzeit haette nicht geaendert werden duerfen';
EXCEPTION WHEN insufficient_privilege THEN NULL;
END
$$;

RESET ROLE;

ROLLBACK;
