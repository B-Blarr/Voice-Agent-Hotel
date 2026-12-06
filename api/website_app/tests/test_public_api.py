import json
import threading
from datetime import timedelta
from http.server import BaseHTTPRequestHandler, HTTPServer

import pytest
from django.db import connections
from django.utils import timezone
from rest_framework.test import APIClient

pytestmark = pytest.mark.django_db(databases=["default", "website"])

GUEST_NAME = "Web Testgast"


def day(offset):
    """A date relative to today, so the tests never age out of the allowed range."""
    return timezone.localdate() + timedelta(days=offset)


ARRIVAL = day(200)
DEPARTURE = day(202)


@pytest.fixture
def as_hotel_web():
    """Book out both suites as superuser, then continue as hotel_web."""
    with connections["website"].cursor() as cursor:
        cursor.execute(
            "INSERT INTO belegungen (zimmer, anreise, abreise) VALUES ('307', %s, %s), ('308', %s, %s)",
            [ARRIVAL, DEPARTURE, ARRIVAL, DEPARTURE],
        )
        # Until the end of the test transaction, PostgreSQL checks the rights of hotel_web.
        cursor.execute("SET LOCAL ROLE hotel_web")


@pytest.fixture
def fake_n8n(settings):
    """A local HTTP server in place of the n8n webhook. It records what Django posts."""
    received = []

    class Handler(BaseHTTPRequestHandler):
        def do_POST(self):
            body = self.rfile.read(int(self.headers["Content-Length"]))
            received.append({"key": self.headers["X-Elmblick-Key"], "body": json.loads(body)})
            self.send_response(200)
            self.end_headers()

        def log_message(self, *args):
            pass

    server = HTTPServer(("127.0.0.1", 0), Handler)
    threading.Thread(target=server.serve_forever, daemon=True).start()
    settings.WEBSITE_NOTIFY_URL = f"http://127.0.0.1:{server.server_port}/webhook/website-anfrage"
    settings.WEBSITE_NOTIFY_KEY = "pytest-key"
    yield received
    server.shutdown()
    server.server_close()


def stored_requests():
    """What arrived in the table, read as superuser, because hotel_web may not read it."""
    with connections["website"].cursor() as cursor:
        cursor.execute("RESET ROLE")
        cursor.execute(
            "SELECT kategorie, quelle, status, telefon, email, wuensche FROM buchungsanfragen WHERE name = %s",
            [GUEST_NAME],
        )
        return cursor.fetchall()


def booking_request(**changes):
    request = {
        "category": "doppelzimmer",
        "arrival": ARRIVAL.isoformat(),
        "departure": DEPARTURE.isoformat(),
        "adults": 2,
        "name": GUEST_NAME,
        "email": "gast@example.com",
    }
    request.update(changes)
    return request


def stay(**changes):
    params = {"arrival": ARRIVAL.isoformat(), "departure": DEPARTURE.isoformat(), "adults": 2}
    params.update(changes)
    return params


def test_api_runs_as_hotel_web(as_hotel_web):
    with connections["website"].cursor() as cursor:
        cursor.execute("SELECT current_user")
        assert cursor.fetchone()[0] == "hotel_web"


def test_rooms_with_prices_without_login(as_hotel_web):
    response = APIClient().get("/api/public/rooms/")
    assert response.status_code == 200
    rooms = {room["code"]: room for room in response.json()}
    assert set(rooms) == {"einzelzimmer", "doppelzimmer", "suite"}
    assert rooms["doppelzimmer"]["price_per_night"] == 119
    assert rooms["doppelzimmer"]["price_from"] == 99
    assert rooms["einzelzimmer"]["price_from"] == 89


def test_availability_gives_every_category_a_state(as_hotel_web):
    response = APIClient().get("/api/public/availability/", stay())
    assert response.status_code == 200
    states = {row["code"]: row for row in response.json()}

    assert states["einzelzimmer"]["state"] == "unsuitable"
    assert states["einzelzimmer"]["total_price"] is None
    assert states["doppelzimmer"]["state"] == "available"
    assert states["doppelzimmer"]["nights"] == 2
    assert states["doppelzimmer"]["total_price"] == 238
    assert states["suite"]["state"] == "booked_out"


@pytest.mark.parametrize(
    "changes, field",
    [
        ({"arrival": day(-1).isoformat()}, "arrival"),
        ({"arrival": day(400).isoformat(), "departure": day(402).isoformat()}, "arrival"),
        ({"departure": ARRIVAL.isoformat()}, "departure"),
        ({"departure": (ARRIVAL + timedelta(days=31)).isoformat()}, "departure"),
        ({"adults": 0}, "adults"),
        ({"babies": 2}, "babies"),
        ({"arrival": "2027-02-30"}, "arrival"),
    ],
)
def test_availability_checks_the_stay(as_hotel_web, changes, field):
    response = APIClient().get("/api/public/availability/", stay(**changes))
    assert response.status_code == 400
    assert field in response.json()


def test_request_is_stored_as_open_website_request(as_hotel_web):
    response = APIClient().post(
        "/api/public/booking-requests/", booking_request(wishes="  Ruhiges Zimmer  "), format="json"
    )
    assert response.status_code == 201
    assert stored_requests() == [
        ("doppelzimmer", "website", "offen", None, "gast@example.com", "Ruhiges Zimmer")
    ]


def test_no_csrf_token_needed_because_no_session_is_used(as_hotel_web):
    browser = APIClient(enforce_csrf_checks=True)
    response = browser.post("/api/public/booking-requests/", booking_request(), format="json")
    assert response.status_code == 201


def test_honeypot_answers_like_success_but_stores_nothing(as_hotel_web):
    response = APIClient().post(
        "/api/public/booking-requests/", booking_request(homepage="https://spam.example"), format="json"
    )
    assert response.status_code == 201
    assert stored_requests() == []


def test_booked_out_category_is_refused_with_409(as_hotel_web):
    response = APIClient().post(
        "/api/public/booking-requests/", booking_request(category="suite"), format="json"
    )
    assert response.status_code == 409
    assert "nicht mehr frei" in response.json()["detail"]
    assert stored_requests() == []


def test_category_that_does_not_fit_is_refused(as_hotel_web):
    response = APIClient().post(
        "/api/public/booking-requests/", booking_request(category="einzelzimmer"), format="json"
    )
    assert response.status_code == 400
    assert "category" in response.json()
    assert stored_requests() == []


@pytest.mark.parametrize(
    "changes, field",
    [
        ({"email": ""}, "phone"),
        ({"email": "keine-adresse"}, "email"),
        ({"phone": "bitte anrufen", "email": ""}, "phone"),
        ({"name": ""}, "name"),
        ({"name": "x" * 101}, "name"),
        ({"wishes": "x" * 501}, "wishes"),
        ({"category": "penthouse"}, "category"),
    ],
)
def test_request_checks_the_form(as_hotel_web, changes, field):
    response = APIClient().post("/api/public/booking-requests/", booking_request(**changes), format="json")
    assert response.status_code == 400
    assert field in response.json()
    assert stored_requests() == []


def test_at_most_five_requests_an_hour(as_hotel_web):
    client = APIClient()
    for _ in range(5):
        response = client.post("/api/public/booking-requests/", booking_request(), format="json")
        assert response.status_code == 201
    response = client.post("/api/public/booking-requests/", booking_request(), format="json")
    assert response.status_code == 429
    assert len(stored_requests()) == 5


def test_new_request_is_reported_to_n8n(as_hotel_web, fake_n8n):
    response = APIClient().post("/api/public/booking-requests/", booking_request(phone="05352 1234"), format="json")
    assert response.status_code == 201
    assert len(fake_n8n) == 1
    assert fake_n8n[0]["key"] == "pytest-key"
    assert fake_n8n[0]["body"] == {
        "kategorie": "doppelzimmer",
        "anreise": ARRIVAL.isoformat(),
        "abreise": DEPARTURE.isoformat(),
        "erwachsene": 2,
        "kinder": 0,
        "babys": 0,
        "betten_getrennt": False,
        "barrierefrei": False,
        "wuensche": None,
        "name": GUEST_NAME,
        "telefon": "05352 1234",
        "email": "gast@example.com",
    }


@pytest.mark.parametrize("changes", [{"homepage": "https://spam.example"}, {"category": "suite"}])
def test_nothing_is_reported_without_a_stored_request(as_hotel_web, fake_n8n, changes):
    APIClient().post("/api/public/booking-requests/", booking_request(**changes), format="json")
    assert fake_n8n == []


def test_request_is_kept_when_n8n_cannot_be_reached(as_hotel_web, settings, caplog):
    # Nothing listens on port 9 of this machine, so the connection is refused at once.
    settings.WEBSITE_NOTIFY_URL = "http://127.0.0.1:9/webhook/website-anfrage"
    settings.WEBSITE_NOTIFY_KEY = "pytest-key"
    response = APIClient().post("/api/public/booking-requests/", booking_request(), format="json")
    assert response.status_code == 201
    assert len(stored_requests()) == 1
    assert "Could not notify n8n" in caplog.text
    assert GUEST_NAME not in caplog.text
