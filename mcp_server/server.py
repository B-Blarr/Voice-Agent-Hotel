"""MCP server that answers questions about Nina's calls and the open requests.

It only reads, and it connects as hotel_mcp (sql/012_mcp_role.sql). That role
may read numbers, dates and statuses but no names, phone numbers, email
addresses, wishes or call titles, so this server cannot hand them out.
"""

from datetime import date, datetime
from typing import Annotated, Any, Literal, LiteralString

from mcp.server.mcpserver import MCPServer
from mcp.server.mcpserver.exceptions import ToolError
from mcp_types import ToolAnnotations
from pydantic import BaseModel, Field

from db import DatabaseUnavailable, fetch_all

INSTRUCTIONS = (
    "Read-only access to the calls of Nina, the AI receptionist of the fictional Hotel "
    "Elmblick, to the open booking requests, callbacks and wake-up calls and to room "
    "availability. "
    "Values such as 'buchungsanfrage' or 'offen' are German because they come from the "
    "hotel's database. Names, phone numbers, wishes, the concern of a callback and the room "
    "of a wake-up call are left out on purpose: the hotel team sees them in its team area, "
    "this server is for numbers and trends."
)

READ_ONLY = ToolAnnotations(read_only_hint=True, open_world_hint=False)

Days = Annotated[int, Field(ge=1, le=90, description="How many days back from now, at most 90.")]


class CallStatistics(BaseModel):
    days: int
    calls: int
    total_minutes: float
    average_seconds: int
    cost_usd: float | None = Field(
        description="Sum over the calls with a known cost, null if no call has one."
    )
    calls_with_cost: int
    passed: int = Field(description="Calls ElevenLabs rated as successful.")
    failed: int = Field(description="Calls ElevenLabs rated as failed.")
    unrated: int
    booking_requests: int
    callbacks: int
    wake_up_calls: int = Field(description="Guests who ordered a wake-up call.")
    wake_up_calls_made: int = Field(description="Calls Nina made to wake a guest.")
    information_only: int


class Call(BaseModel):
    started_at: datetime
    duration_seconds: int
    outcome: str = Field(
        description="buchungsanfrage, rueckruf, weckruf (ordered), weckanruf (Nina "
        "called the guest) or auskunft (information only)."
    )
    rating: str = Field(description="success, failure or unknown.")
    ended_by: str | None
    sentiment: str | None
    cost_usd: float | None


class OpenBookingRequest(BaseModel):
    id: int
    received_at: datetime
    waiting_hours: int
    category: str
    arrival: date
    departure: date
    adults: int
    children: int
    babies: int
    separate_beds: bool
    accessible: bool
    source: str = Field(description="telefon (from Nina) or website.")


class OpenCallback(BaseModel):
    id: int
    received_at: datetime
    waiting_hours: int


class OpenWakeUpCall(BaseModel):
    id: int
    received_at: datetime
    due_at: datetime
    overdue: bool


class OpenRequests(BaseModel):
    booking_requests: list[OpenBookingRequest]
    callbacks: list[OpenCallback]
    wake_up_calls: list[OpenWakeUpCall]


class RoomOffer(BaseModel):
    category: str
    name: str
    free_rooms: int
    nights: int
    price_per_night: float
    total_price: float


def rows(query: LiteralString, params: dict[str, Any] | None = None) -> list[dict[str, Any]]:
    """Run a query and turn a database problem into an error the model can explain."""
    try:
        return fetch_all(query, params)
    except DatabaseUnavailable as error:
        raise ToolError(str(error)) from error


def call_statistics(days: Days = 7) -> CallStatistics:
    """Count Nina's calls of the last days: rating, duration, cost and what they led to."""
    [result] = rows(
        """
        SELECT count(*) AS calls,
               round(coalesce(sum(dauer_sek), 0) / 60.0, 1) AS total_minutes,
               coalesce(round(avg(dauer_sek)), 0) AS average_seconds,
               sum(kosten_usd) AS cost_usd,
               count(kosten_usd) AS calls_with_cost,
               count(*) FILTER (WHERE erfolgreich = 'success') AS passed,
               count(*) FILTER (WHERE erfolgreich = 'failure') AS failed,
               count(*) FILTER (WHERE erfolgreich IS DISTINCT FROM 'success'
                                  AND erfolgreich IS DISTINCT FROM 'failure') AS unrated,
               count(*) FILTER (WHERE ergebnis = 'buchungsanfrage') AS booking_requests,
               count(*) FILTER (WHERE ergebnis = 'rueckruf') AS callbacks,
               count(*) FILTER (WHERE ergebnis = 'weckruf') AS wake_up_calls,
               count(*) FILTER (WHERE ergebnis = 'weckanruf') AS wake_up_calls_made,
               count(*) FILTER (WHERE ergebnis = 'auskunft') AS information_only
        FROM anruf_ergebnisse
        WHERE beginn >= now() - make_interval(days => %(days)s)
        """,
        {"days": days},
    )
    return CallStatistics(days=days, **result)


def list_calls(
    days: Days = 7,
    rating: Literal["success", "failure", "unknown"] | None = None,
    limit: Annotated[int, Field(ge=1, le=100)] = 50,
) -> list[Call]:
    """List Nina's calls of the last days, newest first, optionally only one rating."""
    result = rows(
        """
        SELECT beginn AS started_at,
               dauer_sek AS duration_seconds,
               ergebnis AS outcome,
               coalesce(erfolgreich, 'unknown') AS rating,
               beendet_durch AS ended_by,
               stimmung AS sentiment,
               kosten_usd AS cost_usd
        FROM anruf_ergebnisse
        WHERE beginn >= now() - make_interval(days => %(days)s)
          AND (%(rating)s::text IS NULL OR coalesce(erfolgreich, 'unknown') = %(rating)s)
        ORDER BY beginn DESC
        LIMIT %(limit)s
        """,
        {"days": days, "rating": rating, "limit": limit},
    )
    return [Call(**row) for row in result]


def open_requests() -> OpenRequests:
    """List the booking requests, callbacks and wake-up calls the team has not handled yet.

    Requests and callbacks come oldest first, wake-up calls in the order they are due.
    Without names, numbers, concerns or rooms, which only the team area shows. A request
    without a stored call (from the website, or entered by hand) appears here but
    not in call_statistics, which counts calls.
    """
    booking_requests = rows(
        """
        SELECT id,
               erstellt_am AS received_at,
               floor(extract(epoch FROM now() - erstellt_am) / 3600) AS waiting_hours,
               kategorie AS category,
               anreise AS arrival,
               abreise AS departure,
               erwachsene AS adults,
               kinder AS children,
               babys AS babies,
               betten_getrennt AS separate_beds,
               barrierefrei AS accessible,
               quelle AS source
        FROM buchungsanfragen
        WHERE status = 'offen'
        ORDER BY erstellt_am, id
        """
    )
    callbacks = rows(
        """
        SELECT id,
               erstellt_am AS received_at,
               floor(extract(epoch FROM now() - erstellt_am) / 3600) AS waiting_hours
        FROM rueckrufe
        WHERE status = 'offen'
        ORDER BY erstellt_am, id
        """
    )
    wake_up_calls = rows(
        """
        SELECT id,
               erstellt_am AS received_at,
               weckzeit AS due_at,
               weckzeit < now() AS overdue
        FROM weckrufe
        WHERE status = 'offen'
        ORDER BY weckzeit, id
        """
    )
    return OpenRequests(
        booking_requests=[OpenBookingRequest(**row) for row in booking_requests],
        callbacks=[OpenCallback(**row) for row in callbacks],
        wake_up_calls=[OpenWakeUpCall(**row) for row in wake_up_calls],
    )


def check_availability(
    arrival: date,
    departure: date,
    adults: Annotated[int, Field(ge=1, le=4)],
    children: Annotated[int, Field(ge=0, le=3)] = 0,
    babies: Annotated[int, Field(ge=0, le=1, description="Babies up to 2 sleep in a cot.")] = 0,
    separate_beds: bool = False,
    accessible: bool = False,
) -> list[RoomOffer]:
    """Check which room categories fit the guests and are free, with the price for the stay.

    Uses the same database function as Nina on the phone. Categories that fit but
    are booked out come back with free_rooms 0.
    """
    if departure <= arrival:
        raise ToolError("The departure has to be after the arrival.")
    if arrival < date.today():
        raise ToolError("The arrival is in the past.")
    result = rows(
        """
        SELECT kategorie AS category,
               name,
               freie_zimmer AS free_rooms,
               naechte AS nights,
               preis_pro_nacht AS price_per_night,
               gesamtpreis AS total_price
        FROM verfuegbarkeit(%(arrival)s, %(departure)s, %(adults)s, %(children)s,
                            %(babies)s, %(separate_beds)s, %(accessible)s)
        """,
        {
            "arrival": arrival,
            "departure": departure,
            "adults": adults,
            "children": children,
            "babies": babies,
            "separate_beds": separate_beds,
            "accessible": accessible,
        },
    )
    return [RoomOffer(**row) for row in result]


def weekly_review() -> str:
    """Review Nina's last seven days: calls, failed ratings, costs and what is still open."""
    return (
        "Werte Ninas letzte sieben Tage aus. Nutze call_statistics und list_calls für die Anrufe "
        "und open_requests für alles, was noch offen ist. Fasse kurz zusammen: wie viele Anrufe "
        "es waren, wie viele bei der Bewertung durchgefallen sind und was sie gekostet haben. "
        "Nenne die Anfragen und Rückrufe mit der längsten Wartezeit und was dir sonst auffällt. "
        "Antworte auf Deutsch."
    )


def build_server(**options: Any) -> MCPServer:
    """Create the server with every tool and the prompt.

    Locally it runs as it is over stdio. On the VPS http_app.py passes the OAuth
    sign-in as options, so both share the same tools.
    """
    built = MCPServer(
        name="hotel-elmblick", title="Hotel Elmblick", instructions=INSTRUCTIONS, **options
    )
    for tool in (call_statistics, list_calls, open_requests, check_availability):
        built.tool(annotations=READ_ONLY)(tool)
    built.prompt(title="Wochenrückblick")(weekly_review)
    return built


server = build_server()


if __name__ == "__main__":
    server.run()
