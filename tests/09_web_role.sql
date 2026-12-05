-- hotel_web (the public website) may read rooms and prices and record
-- new requests, but it may not read a request, set its status or change anything.

BEGIN;

DO $$
BEGIN
    -- What the website needs.
    ASSERT has_table_privilege('hotel_web', 'zimmerkategorien', 'SELECT'), 'hotel_web muss die Zimmerkategorien lesen';
    ASSERT has_function_privilege('hotel_web', 'verfuegbarkeit(date, date, int, int, int, boolean, boolean)', 'EXECUTE'),
        'hotel_web muss verfuegbarkeit() aufrufen';
    ASSERT has_column_privilege('hotel_web', 'buchungsanfragen', 'name', 'INSERT'), 'hotel_web muss Anfragen anlegen';

    -- Requests stay unreadable.
    ASSERT NOT has_any_column_privilege('hotel_web', 'buchungsanfragen', 'SELECT'), 'hotel_web darf keine Anfragen lesen';
    ASSERT NOT has_table_privilege('hotel_web', 'rueckrufe', 'SELECT, INSERT'), 'Rueckrufe sind nicht fuer hotel_web';
    ASSERT NOT has_table_privilege('hotel_web', 'anrufe', 'SELECT'), 'Anrufe sind nicht fuer hotel_web';
    ASSERT NOT has_table_privilege('hotel_web', 'anruf_ergebnisse', 'SELECT'), 'Anrufe sind nicht fuer hotel_web';

    -- A new request starts as "offen" and cannot pose as a call.
    ASSERT NOT has_column_privilege('hotel_web', 'buchungsanfragen', 'status', 'INSERT'), 'hotel_web darf keinen Status setzen';
    ASSERT NOT has_column_privilege('hotel_web', 'buchungsanfragen', 'anruf_id', 'INSERT'), 'hotel_web darf keine Gespraechs-ID setzen';
    ASSERT NOT has_column_privilege('hotel_web', 'buchungsanfragen', 'erstellt_am', 'INSERT'), 'hotel_web darf kein Datum setzen';

    -- Nothing changes.
    ASSERT NOT has_table_privilege('hotel_web', 'buchungsanfragen', 'UPDATE, DELETE, TRUNCATE'), 'hotel_web darf Anfragen nicht aendern';
    ASSERT NOT has_any_column_privilege('hotel_web', 'buchungsanfragen', 'UPDATE'), 'hotel_web darf keine Spalte aendern';
    ASSERT NOT has_table_privilege('hotel_web', 'belegungen', 'INSERT, UPDATE, DELETE, TRUNCATE'), 'hotel_web darf keine Belegungen aendern';
    ASSERT NOT has_table_privilege('hotel_web', 'zimmerkategorien', 'INSERT, UPDATE, DELETE, TRUNCATE'), 'hotel_web darf keine Preise aendern';
    ASSERT NOT has_function_privilege('hotel_web', 'alte_daten_loeschen()', 'EXECUTE'), 'hotel_web darf nicht aufraeumen';

    -- Only the hotel database, and hotel_web owns nothing.
    ASSERT has_database_privilege('hotel_web', 'hotel', 'CONNECT'), 'hotel_web muss in hotel';
    ASSERT NOT has_database_privilege('hotel_web', 'n8n', 'CONNECT'), 'hotel_web darf nicht in n8n';
    ASSERT NOT has_database_privilege('hotel_web', 'team', 'CONNECT'), 'hotel_web darf nicht in team';
    ASSERT NOT EXISTS (SELECT 1 FROM pg_class WHERE relowner = 'hotel_web'::regrole), 'hotel_web darf nichts besitzen';
END
$$;

-- The same as real queries, as hotel_web.
SET LOCAL ROLE hotel_web;

DO $$
BEGIN
    ASSERT (SELECT preis_pro_nacht FROM zimmerkategorien WHERE code = 'doppelzimmer') > 0, 'Preise nicht lesbar';
    ASSERT (SELECT count(*) FROM verfuegbarkeit('2027-11-20', '2027-11-22', 2)) > 0, 'verfuegbarkeit() nicht aufrufbar';

    INSERT INTO buchungsanfragen (kategorie, anreise, abreise, erwachsene, name, email, quelle)
    VALUES ('doppelzimmer', '2027-11-20', '2027-11-22', 2, 'Anna Beispiel', 'anna@example.com', 'website');

    BEGIN
        PERFORM name FROM buchungsanfragen;
        RAISE EXCEPTION 'hotel_web konnte Namen lesen';
    EXCEPTION WHEN insufficient_privilege THEN
        NULL;
    END;

    BEGIN
        PERFORM count(*) FROM buchungsanfragen;
        RAISE EXCEPTION 'hotel_web konnte Anfragen zaehlen';
    EXCEPTION WHEN insufficient_privilege THEN
        NULL;
    END;

    BEGIN
        INSERT INTO buchungsanfragen (kategorie, anreise, abreise, erwachsene, name, email, quelle, status)
        VALUES ('doppelzimmer', '2027-11-20', '2027-11-22', 2, 'Anna Beispiel', 'anna@example.com', 'website', 'bestaetigt');
        RAISE EXCEPTION 'hotel_web konnte eine bestaetigte Anfrage anlegen';
    EXCEPTION WHEN insufficient_privilege THEN
        NULL;
    END;

    BEGIN
        UPDATE buchungsanfragen SET status = 'bestaetigt' WHERE anreise = '2027-11-20';
        RAISE EXCEPTION 'hotel_web konnte einen Status setzen';
    EXCEPTION WHEN insufficient_privilege THEN
        NULL;
    END;

    BEGIN
        DELETE FROM buchungsanfragen;
        RAISE EXCEPTION 'hotel_web konnte Anfragen loeschen';
    EXCEPTION WHEN insufficient_privilege THEN
        NULL;
    END;
END
$$;

-- Back as the superuser: the request from the website arrived as "offen".
RESET ROLE;

DO $$
BEGIN
    ASSERT (SELECT status FROM buchungsanfragen WHERE name = 'Anna Beispiel' AND quelle = 'website') = 'offen',
        'Anfrage von der Website kam nicht als offen an';
END
$$;

ROLLBACK;
