"""Tests for the MCP server, through a real MCP client against the hotel database."""

import json
import os
from datetime import date, timedelta

import psycopg
import pytest
from mcp import Client

from server import server

pytestmark = pytest.mark.anyio

GUEST_NAME = "Anna Beispiel"
GUEST_PHONE = "+49 000 0000099"
WAKE_UP_PHONE = "+4915100000001"


@pytest.fixture
def anyio_backend():
    return "asyncio"


@pytest.fixture
def hotel_rows():
    """Insert calls with a booking request, a callback and a wake-up call, then remove them."""
    with psycopg.connect(
        host=os.environ["MCP_DB_HOST"],
        port=int(os.environ["MCP_DB_PORT"]),
        dbname=os.getenv("MCP_DB_NAME", "hotel"),
        user=os.environ["TEST_DB_SUPERUSER"],
        password=os.environ["TEST_DB_SUPERUSER_PASSWORD"],
        autocommit=True,
    ) as connection:
        connection.execute(
            """
            INSERT INTO anrufe
                (anruf_id, beginn, dauer_sek, kosten_usd, kanal, erfolgreich, titel, richtung)
            VALUES
                ('conv_test_mcp_1', now() - interval '1 hour', 120, 0.20, 'sip_trunk', 'success',
                 'Anna Beispiel fragt nach einem Doppelzimmer', 'eingehend'),
                ('conv_test_mcp_2', now() - interval '2 hours', 60, 0.10, 'sip_trunk', 'failure',
                 'Anna Beispiel bittet um Rueckruf', 'eingehend'),
                ('conv_test_mcp_3', now() - interval '3 hours', 45, 0.05, 'sip_trunk', 'success',
                 'Anna Beispiel bestellt einen Weckruf', 'eingehend'),
                ('conv_test_mcp_4', now() - interval '4 hours', 20, 0.02, 'sip_trunk', 'success',
                 'Nina weckt Anna Beispiel', 'ausgehend')
            """
        )
        connection.execute(
            """
            INSERT INTO buchungsanfragen
                (kategorie, anreise, abreise, erwachsene, name, telefon, wuensche, quelle, anruf_id)
            VALUES ('doppelzimmer', '2027-11-20', '2027-11-22', 2, %s, %s, 'Waldblick', 'telefon',
                    'conv_test_mcp_1')
            """,
            (GUEST_NAME, GUEST_PHONE),
        )
        connection.execute(
            """
            INSERT INTO rueckrufe (name, telefon, anliegen, anruf_id)
            VALUES (%s, %s, 'Frage zur Anreise', 'conv_test_mcp_2')
            """,
            (GUEST_NAME, GUEST_PHONE),
        )
        connection.execute(
            """
            INSERT INTO weckrufe (erstellt_am, zimmer, nachname, weckzeit, anruf_id, telefon)
            VALUES (now() - interval '3 hours', '101', %s, now() - interval '1 hour',
                    'conv_test_mcp_3', %s)
            """,
            (GUEST_NAME, WAKE_UP_PHONE),
        )
        yield
        connection.execute("DELETE FROM weckrufe WHERE anruf_id LIKE 'conv_test_mcp_%'")
        connection.execute("DELETE FROM buchungsanfragen WHERE anruf_id LIKE 'conv_test_mcp_%'")
        connection.execute("DELETE FROM rueckrufe WHERE anruf_id LIKE 'conv_test_mcp_%'")
        connection.execute("DELETE FROM anrufe WHERE anruf_id LIKE 'conv_test_mcp_%'")


def assert_no_personal_data(result):
    text = json.dumps(result.structured_content, default=str)
    assert GUEST_NAME not in text
    assert GUEST_PHONE not in text
    assert WAKE_UP_PHONE not in text
    assert "Waldblick" not in text


async def test_every_tool_is_marked_read_only():
    async with Client(server) as client:
        tools = (await client.list_tools()).tools

    assert {tool.name for tool in tools} == {
        "call_statistics",
        "list_calls",
        "open_requests",
        "check_availability",
    }
    assert all(tool.annotations.read_only_hint for tool in tools)


async def test_call_statistics_counts_ratings_and_outcomes(hotel_rows):
    async with Client(server) as client:
        result = await client.call_tool("call_statistics", {"days": 1})

    statistics = result.structured_content
    assert not result.is_error
    assert statistics["calls"] >= 2
    assert statistics["passed"] >= 1
    assert statistics["failed"] >= 1
    assert statistics["booking_requests"] >= 1
    assert statistics["callbacks"] >= 1
    assert statistics["wake_up_calls"] >= 1
    assert statistics["wake_up_calls_made"] >= 1
    outcomes = (
        "booking_requests",
        "callbacks",
        "wake_up_calls",
        "wake_up_calls_made",
        "information_only",
    )
    assert sum(statistics[outcome] for outcome in outcomes) == statistics["calls"]
    assert statistics["calls_with_cost"] >= 3
    assert statistics["cost_usd"] >= 0.3


async def test_list_calls_filters_by_rating_without_titles(hotel_rows):
    async with Client(server) as client:
        result = await client.call_tool("list_calls", {"days": 1, "rating": "failure"})

    calls = result.structured_content["result"]
    assert not result.is_error
    assert calls
    assert {call["rating"] for call in calls} == {"failure"}
    assert any(call["duration_seconds"] == 60 and call["outcome"] == "rueckruf" for call in calls)
    assert_no_personal_data(result)


async def test_open_requests_leaves_out_names_and_numbers(hotel_rows):
    async with Client(server) as client:
        result = await client.call_tool("open_requests", {})

    requests = result.structured_content
    assert not result.is_error
    assert any(request["arrival"] == "2027-11-20" for request in requests["booking_requests"])
    assert requests["callbacks"]
    assert any(wake_up_call["overdue"] for wake_up_call in requests["wake_up_calls"])
    assert set(requests["wake_up_calls"][0]) == {"id", "received_at", "due_at", "overdue"}
    assert "name" not in requests["booking_requests"][0]
    assert_no_personal_data(result)


async def test_check_availability_returns_prices():
    arrival = date.today() + timedelta(days=400)
    departure = arrival + timedelta(days=2)
    async with Client(server) as client:
        result = await client.call_tool(
            "check_availability",
            {"arrival": arrival.isoformat(), "departure": departure.isoformat(), "adults": 2},
        )

    offers = result.structured_content["result"]
    assert not result.is_error
    assert {offer["category"] for offer in offers} >= {"doppelzimmer", "suite"}
    assert all(offer["nights"] == 2 for offer in offers)


async def test_check_availability_refuses_a_departure_before_the_arrival():
    arrival = date.today() + timedelta(days=30)
    async with Client(server) as client:
        result = await client.call_tool(
            "check_availability",
            {"arrival": arrival.isoformat(), "departure": arrival.isoformat(), "adults": 2},
        )

    assert result.is_error
    assert "departure" in result.content[0].text


async def test_weekly_review_prompt_points_to_the_tools():
    async with Client(server) as client:
        prompts = (await client.list_prompts()).prompts
        prompt = await client.get_prompt("weekly_review")

    assert [entry.name for entry in prompts] == ["weekly_review"]
    text = prompt.messages[0].content.text
    assert "call_statistics" in text
    assert "open_requests" in text
