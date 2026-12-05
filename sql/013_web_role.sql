-- Stage 6: a role for the public hotel website (run once, after 012).
-- The website shows rooms and prices, checks free rooms and records booking
-- requests. It connects as hotel_web, which may read the hotel and write new
-- requests, but never read one: even someone who takes over the website's API
-- gets no guest's name. A request from the website always starts as "offen",
-- because hotel_web cannot fill in the status or a call ID.
--
-- Connect as the superuser from compose.yaml:
--   sudo docker compose exec postgres psql -U n8n -d hotel
--
-- The password for hotel_web is set interactively with \password,
-- so it never ends up in this file or in the psql history.

CREATE ROLE hotel_web LOGIN;
\password hotel_web

GRANT CONNECT ON DATABASE hotel TO hotel_web;

-- Rooms and prices are public. verfuegbarkeit() runs with the rights of the
-- caller and also reads the stays, which hold room numbers and dates only.
GRANT SELECT ON zimmerkategorien, zimmer, belegungen TO hotel_web;
GRANT EXECUTE ON FUNCTION verfuegbarkeit TO hotel_web;

-- New requests only. No SELECT, so no RETURNING either.
GRANT INSERT (kategorie, anreise, abreise, erwachsene, kinder, babys, betten_getrennt,
              barrierefrei, wuensche, name, telefon, email, quelle)
    ON buchungsanfragen TO hotel_web;

-- Check: the columns listed above appear as hotel_web=a/hotel_owner
\dp buchungsanfragen
