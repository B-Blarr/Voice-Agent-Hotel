"""Tell n8n about a new request from the website, so it emails the team.

n8n already emails every request Nina records. A request from the website goes
the same way: Django posts it to an n8n webhook inside the Docker network and
n8n sends the mail. The request is stored before this runs, so a failed
notification never loses it. The error goes to the log and Sentry, which
receive the reason only, never the guest's data.
"""

import json
import logging
from urllib.request import Request, urlopen

from django.conf import settings

logger = logging.getLogger(__name__)

TIMEOUT_SECONDS = 3
FIELDS = {
    "category": "kategorie",
    "arrival": "anreise",
    "departure": "abreise",
    "adults": "erwachsene",
    "children": "kinder",
    "babies": "babys",
    "separate_beds": "betten_getrennt",
    "accessible": "barrierefrei",
    "wishes": "wuensche",
    "name": "name",
    "phone": "telefon",
    "email": "email",
}


def notify_team(booking_request):
    """Post the request to n8n with the German names of Nina's mails. Without a URL, do nothing."""
    url = settings.WEBSITE_NOTIFY_URL
    if not url:
        return
    payload = {german: booking_request[english] for english, german in FIELDS.items()}
    request = Request(
        url,
        data=json.dumps(payload, default=str).encode(),
        headers={"Content-Type": "application/json", "X-Elmblick-Key": settings.WEBSITE_NOTIFY_KEY},
        method="POST",
    )
    try:
        with urlopen(request, timeout=TIMEOUT_SECONDS):
            pass
    except OSError as error:
        # An HTTP status, a timeout or a refused connection. Never the payload.
        reason = getattr(error, "code", None) or getattr(error, "reason", None) or type(error).__name__
        logger.error("Could not notify n8n about a website request: %s", reason)
