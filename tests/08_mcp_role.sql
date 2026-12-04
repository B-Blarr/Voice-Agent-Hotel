-- hotel_mcp (the MCP server) may read numbers, dates and statuses,
-- but no personal data, and it may change nothing.

BEGIN;

INSERT INTO anrufe (anruf_id, beginn, dauer_sek, kanal, erfolgreich, titel) VALUES
    ('conv_ci_mcp', now(), 95, 'sip_trunk', 'success', 'Anna Beispiel fragt nach einem Doppelzimmer');

INSERT INTO buchungsanfragen (kategorie, anreise, abreise, erwachsene, name, telefon, wuensche, quelle, anruf_id) VALUES
    ('doppelzimmer', '2027-11-20', '2027-11-22', 2, 'Anna Beispiel', '0000', 'Waldblick', 'telefon', 'conv_ci_mcp');

INSERT INTO rueckrufe (name, telefon, anliegen) VALUES
    ('Anna Beispiel', '0000', 'Frage zur Anreise');

DO $$
BEGIN
    -- Personal data stays out of reach.
    ASSERT NOT has_column_privilege('hotel_mcp', 'buchungsanfragen', 'name', 'SELECT'), 'hotel_mcp darf keine Namen lesen';
    ASSERT NOT has_column_privilege('hotel_mcp', 'buchungsanfragen', 'telefon', 'SELECT'), 'hotel_mcp darf keine Telefonnummern lesen';
    ASSERT NOT has_column_privilege('hotel_mcp', 'buchungsanfragen', 'email', 'SELECT'), 'hotel_mcp darf keine E-Mail-Adressen lesen';
    ASSERT NOT has_column_privilege('hotel_mcp', 'buchungsanfragen', 'wuensche', 'SELECT'), 'hotel_mcp darf keine Wuensche lesen';
    ASSERT NOT has_column_privilege('hotel_mcp', 'rueckrufe', 'anliegen', 'SELECT'), 'hotel_mcp darf kein Anliegen lesen';
    ASSERT NOT has_column_privilege('hotel_mcp', 'rueckrufe', 'erreichbar', 'SELECT'), 'hotel_mcp darf nicht lesen, wann jemand erreichbar ist';
    ASSERT NOT has_column_privilege('hotel_mcp', 'anruf_ergebnisse', 'titel', 'SELECT'), 'hotel_mcp darf keine Titel lesen';
    ASSERT NOT has_column_privilege('hotel_mcp', 'anruf_ergebnisse', 'anruf_id', 'SELECT'), 'hotel_mcp braucht keine Gespraechs-ID';
    ASSERT NOT has_table_privilege('hotel_mcp', 'anrufe', 'SELECT'), 'hotel_mcp liest Anrufe nur ueber anruf_ergebnisse';

    -- Nothing changes.
    ASSERT NOT has_table_privilege('hotel_mcp', 'buchungsanfragen', 'INSERT, UPDATE, DELETE, TRUNCATE'), 'hotel_mcp darf Buchungsanfragen nicht aendern';
    ASSERT NOT has_table_privilege('hotel_mcp', 'rueckrufe', 'INSERT, UPDATE, DELETE, TRUNCATE'), 'hotel_mcp darf Rueckrufe nicht aendern';
    ASSERT NOT has_column_privilege('hotel_mcp', 'buchungsanfragen', 'status', 'UPDATE'), 'hotel_mcp darf keinen Status setzen';
    ASSERT NOT has_table_privilege('hotel_mcp', 'belegungen', 'INSERT, UPDATE, DELETE, TRUNCATE'), 'hotel_mcp darf keine Belegungen aendern';
    ASSERT NOT has_function_privilege('hotel_mcp', 'alte_daten_loeschen()', 'EXECUTE'), 'hotel_mcp darf nicht aufraeumen';

    -- Only the hotel database, and hotel_mcp owns nothing.
    ASSERT has_database_privilege('hotel_mcp', 'hotel', 'CONNECT'), 'hotel_mcp muss in hotel';
    ASSERT NOT has_database_privilege('hotel_mcp', 'n8n', 'CONNECT'), 'hotel_mcp darf nicht in n8n';
    ASSERT NOT has_database_privilege('hotel_mcp', 'team', 'CONNECT'), 'hotel_mcp darf nicht in team';
    ASSERT NOT EXISTS (SELECT 1 FROM pg_class WHERE relowner = 'hotel_mcp'::regrole), 'hotel_mcp darf nichts besitzen';
END
$$;

-- The same as real queries, as hotel_mcp.
SET LOCAL ROLE hotel_mcp;

DO $$
BEGIN
    ASSERT (SELECT ergebnis FROM anruf_ergebnisse WHERE beginn > now() - interval '1 minute' AND dauer_sek = 95) = 'buchungsanfrage',
        'Ergebnis des Anrufs nicht lesbar';
    ASSERT (SELECT count(*) FROM buchungsanfragen WHERE status = 'offen' AND anreise = '2027-11-20') = 1,
        'Offene Buchungsanfrage nicht lesbar';
    ASSERT (SELECT count(*) FROM rueckrufe WHERE status = 'offen') >= 1, 'Offener Rueckruf nicht lesbar';
    ASSERT (SELECT count(*) FROM verfuegbarkeit('2027-11-20', '2027-11-22', 2)) > 0, 'verfuegbarkeit() nicht aufrufbar';

    BEGIN
        PERFORM name FROM buchungsanfragen;
        RAISE EXCEPTION 'hotel_mcp konnte Namen lesen';
    EXCEPTION WHEN insufficient_privilege THEN
        NULL;
    END;

    -- SELECT * includes the columns without a grant, so it fails as a whole.
    BEGIN
        PERFORM * FROM buchungsanfragen;
        RAISE EXCEPTION 'hotel_mcp konnte alle Spalten lesen';
    EXCEPTION WHEN insufficient_privilege THEN
        NULL;
    END;

    BEGIN
        PERFORM titel FROM anruf_ergebnisse;
        RAISE EXCEPTION 'hotel_mcp konnte Titel lesen';
    EXCEPTION WHEN insufficient_privilege THEN
        NULL;
    END;

    BEGIN
        UPDATE buchungsanfragen SET status = 'bestaetigt' WHERE anreise = '2027-11-20';
        RAISE EXCEPTION 'hotel_mcp konnte einen Status setzen';
    EXCEPTION WHEN insufficient_privilege THEN
        NULL;
    END;
END
$$;

ROLLBACK;
