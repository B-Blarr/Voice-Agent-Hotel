import pytest
from django.db import connections
from rest_framework.test import APIClient

pytestmark = pytest.mark.django_db(databases=["default", "hotel"])

ENDPOINTS = ["/api/booking-requests/", "/api/callbacks/", "/api/wake-up-calls/", "/api/calls/"]


@pytest.mark.parametrize("url", ENDPOINTS)
def test_nothing_without_login(hotel_rows, url):
    assert APIClient().get(url).status_code == 403


def test_api_runs_as_hotel_team(hotel_rows):
    with connections["hotel"].cursor() as cursor:
        cursor.execute("SELECT current_user")
        assert cursor.fetchone()[0] == "hotel_team"


def test_list_and_filter_by_status(hotel_rows, team_client):
    # The local database may hold demo rows as well, so only our own row is checked by id.
    response = team_client.get("/api/booking-requests/?status=offen")
    assert response.status_code == 200
    assert hotel_rows["booking_id"] in [row["id"] for row in response.json()]
    assert {row["status"] for row in response.json()} == {"offen"}

    confirmed = team_client.get("/api/booking-requests/?status=bestaetigt").json()
    assert hotel_rows["booking_id"] not in [row["id"] for row in confirmed]


@pytest.mark.parametrize(
    "url, older, newer",
    [
        ("/api/booking-requests/", "older_booking_id", "booking_id"),
        ("/api/callbacks/", "older_callback_id", "callback_id"),
    ],
)
def test_oldest_first(hotel_rows, team_client, url, older, newer):
    ids = [row["id"] for row in team_client.get(url).json()]
    assert ids.index(hotel_rows[older]) < ids.index(hotel_rows[newer])


def test_set_status(hotel_rows, team_client):
    url = f"/api/booking-requests/{hotel_rows['booking_id']}/"
    response = team_client.patch(url, {"status": "bestaetigt"}, format="json")
    assert response.status_code == 200
    assert team_client.get(url).json()["status"] == "bestaetigt"

    url = f"/api/callbacks/{hotel_rows['callback_id']}/"
    response = team_client.patch(url, {"status": "nicht_erreicht"}, format="json")
    assert response.status_code == 200
    assert team_client.get(url).json()["status"] == "nicht_erreicht"


def test_unknown_status_is_refused(hotel_rows, team_client):
    url = f"/api/booking-requests/{hotel_rows['booking_id']}/"
    response = team_client.patch(url, {"status": "storniert"}, format="json")
    assert response.status_code == 400
    assert "status" in response.json()


@pytest.mark.parametrize("body", [{}, {"name": "Jemand anders"}])
def test_patch_needs_a_status(hotel_rows, team_client, body):
    url = f"/api/callbacks/{hotel_rows['callback_id']}/"
    response = team_client.patch(url, body, format="json")
    assert response.status_code == 400
    assert "status" in response.json()


def test_other_fields_stay_unchanged(hotel_rows, team_client):
    url = f"/api/booking-requests/{hotel_rows['booking_id']}/"
    response = team_client.patch(url, {"status": "abgelehnt", "name": "Jemand anders", "phone": "1234"}, format="json")
    assert response.status_code == 200
    data = team_client.get(url).json()
    assert (data["name"], data["phone"], data["status"]) == ("Test Gast", "0000", "abgelehnt")


def test_no_create_replace_or_delete(hotel_rows, team_client):
    url = f"/api/booking-requests/{hotel_rows['booking_id']}/"
    assert team_client.post("/api/booking-requests/", {}, format="json").status_code == 405
    assert team_client.put(url, {"status": "offen"}, format="json").status_code == 405
    assert team_client.delete(url).status_code == 405


def test_wake_up_calls_come_in_the_order_they_are_due(hotel_rows, team_client):
    ids = [row["id"] for row in team_client.get("/api/wake-up-calls/?status=offen").json()]
    assert ids.index(hotel_rows["earlier_wake_up_id"]) < ids.index(hotel_rows["wake_up_id"])
    assert hotel_rows["cancelled_wake_up_id"] not in ids


def test_wake_up_calls_show_whether_the_room_is_occupied(hotel_rows, team_client):
    occupied = {row["id"]: row["room_occupied"] for row in team_client.get("/api/wake-up-calls/").json()}
    assert occupied[hotel_rows["wake_up_id"]] is True
    assert occupied[hotel_rows["earlier_wake_up_id"]] is False


def test_wake_up_calls_show_who_makes_them_but_not_the_number(hotel_rows, team_client):
    response = team_client.get("/api/wake-up-calls/")
    rows = {row["id"]: row for row in response.json()}
    assert rows[hotel_rows["wake_up_id"]]["nina_calls"] is True
    assert rows[hotel_rows["wake_up_id"]]["attempts"] == 0
    assert rows[hotel_rows["earlier_wake_up_id"]]["nina_calls"] is False
    assert "+49151" not in response.content.decode()


def test_nina_does_not_make_a_cancelled_wake_up_call(hotel_rows, team_client):
    url = f"/api/wake-up-calls/{hotel_rows['wake_up_id']}/"
    response = team_client.patch(url, {"status": "storniert"}, format="json")
    assert response.json()["nina_calls"] is False


def test_wake_up_call_changes_only_its_status(hotel_rows, team_client):
    url = f"/api/wake-up-calls/{hotel_rows['wake_up_id']}/"
    before = team_client.get(url).json()
    response = team_client.patch(url, {"status": "erledigt", "room": "102", "last_name": "Anders"}, format="json")
    assert response.status_code == 200
    assert response.json()["status"] == "erledigt"
    assert team_client.get(url).json() == {**before, "status": "erledigt", "nina_calls": False}


def test_wake_up_calls_cannot_be_created_or_deleted(hotel_rows, team_client):
    url = f"/api/wake-up-calls/{hotel_rows['wake_up_id']}/"
    assert team_client.post("/api/wake-up-calls/", {}, format="json").status_code == 405
    assert team_client.delete(url).status_code == 405


def test_reopening_a_call_that_was_ordered_again_is_a_conflict(hotel_rows, team_client):
    url = f"/api/wake-up-calls/{hotel_rows['cancelled_wake_up_id']}/"
    response = team_client.patch(url, {"status": "offen"}, format="json")
    assert response.status_code == 409
    assert team_client.get(url).json()["status"] == "storniert"


def test_calls_are_read_only_and_show_their_outcome(hotel_rows, team_client):
    calls = {row["call_id"]: row["outcome"] for row in team_client.get("/api/calls/").json()}
    assert calls["conv_pytest_1"] == "buchungsanfrage"
    assert calls["conv_pytest_2"] == "auskunft"
    assert calls["conv_pytest_3"] == "weckruf"
    assert team_client.patch("/api/calls/conv_pytest_1/", {"title": "x"}, format="json").status_code == 405


def test_changes_need_a_csrf_token(hotel_rows, team_user):
    browser = APIClient(enforce_csrf_checks=True)
    browser.force_login(team_user)
    url = f"/api/booking-requests/{hotel_rows['booking_id']}/"
    assert browser.get(url).status_code == 200
    assert browser.patch(url, {"status": "bestaetigt"}, format="json").status_code == 403
