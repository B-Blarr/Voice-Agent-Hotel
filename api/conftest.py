import pytest
from django.contrib.auth.models import User
from django.core.cache import cache
from django.db import connections
from rest_framework.test import APIClient


@pytest.fixture(scope="session")
def django_db_setup():
    """Use the existing databases instead of creating test copies.

    team is migrated by Django, hotel is built from sql/. Tests only ever run
    inside transactions that are rolled back.
    """


@pytest.fixture(autouse=True)
def fresh_login_limit():
    """The login limit counts in the cache, so every test starts with a clean count."""
    cache.clear()


@pytest.fixture
def hotel_rows():
    """Insert made-up rows as superuser, then continue as hotel_team."""
    with connections["hotel"].cursor() as cursor:
        cursor.execute(
            """
            INSERT INTO anrufe (anruf_id, beginn, dauer_sek, kanal, erfolgreich) VALUES
                ('conv_pytest_1', now(), 120, 'sip_trunk', 'success'),
                ('conv_pytest_2', now(),  40, 'sip_trunk', 'failure'),
                ('conv_pytest_3', now(),  50, 'sip_trunk', 'success')
            """
        )
        cursor.execute(
            """
            INSERT INTO buchungsanfragen (kategorie, anreise, abreise, erwachsene, name, telefon, quelle, anruf_id)
            VALUES ('doppelzimmer', '2027-11-20', '2027-11-22', 2, 'Test Gast', '0000', 'telefon', 'conv_pytest_1')
            RETURNING id
            """
        )
        booking_id = cursor.fetchone()[0]
        cursor.execute(
            """
            INSERT INTO buchungsanfragen (erstellt_am, kategorie, anreise, abreise, erwachsene, name, email, quelle)
            VALUES (now() - interval '1 day', 'einzelzimmer', '2027-12-01', '2027-12-03', 1, 'Frueher Gast', 'gast@example.com', 'website')
            RETURNING id
            """
        )
        older_booking_id = cursor.fetchone()[0]
        cursor.execute(
            "INSERT INTO rueckrufe (name, telefon, anliegen) VALUES ('Test Gast', '0000', 'Frage zum Parken') RETURNING id"
        )
        callback_id = cursor.fetchone()[0]
        cursor.execute(
            "INSERT INTO rueckrufe (erstellt_am, name, telefon, anliegen) "
            "VALUES (now() - interval '1 day', 'Frueher Gast', '0000', 'Frage zum Fruehstueck') RETURNING id"
        )
        older_callback_id = cursor.fetchone()[0]
        cursor.execute(
            """
            INSERT INTO weckrufe (zimmer, nachname, weckzeit, anruf_id, status, telefon) VALUES
                ('101', 'Spaeter', date_trunc('hour', now()) + interval '30 hours', NULL, 'offen', '+4915100000001'),
                ('102', 'Frueher', date_trunc('hour', now()) + interval '29 hours', 'conv_pytest_3', 'offen', NULL),
                ('102', 'Frueher', date_trunc('hour', now()) + interval '29 hours', NULL, 'storniert', NULL)
            RETURNING id
            """
        )
        wake_up_id, earlier_wake_up_id, cancelled_wake_up_id = (row[0] for row in cursor.fetchall())
        cursor.execute(
            "INSERT INTO belegungen (zimmer, anreise, abreise) VALUES ('101', current_date, current_date + 3)"
        )
        # Until the end of the test transaction, PostgreSQL checks the rights of hotel_team.
        cursor.execute("SET LOCAL ROLE hotel_team")
    return {
        "booking_id": booking_id,
        "older_booking_id": older_booking_id,
        "callback_id": callback_id,
        "older_callback_id": older_callback_id,
        "wake_up_id": wake_up_id,
        "earlier_wake_up_id": earlier_wake_up_id,
        "cancelled_wake_up_id": cancelled_wake_up_id,
    }


@pytest.fixture
def team_user():
    return User.objects.create_user(username="pytest_team", password="pytest")


@pytest.fixture
def team_client(team_user):
    """Logged in like the team. CSRF is tested on its own in test_api.py."""
    api_client = APIClient()
    api_client.force_login(team_user)
    return api_client
