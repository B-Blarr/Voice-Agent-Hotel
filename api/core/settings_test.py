"""Settings for pytest.

The tests use the databases as they are, because the hotel schema comes from
the SQL migrations and Django cannot build it. Every test runs in a transaction
that is rolled back at the end, so nothing stays behind.

To insert test rows, the hotel connections log in as the database superuser and
switch to hotel_team or hotel_web with SET LOCAL ROLE before the API is called.
From then on PostgreSQL checks exactly the rights of that role, like in tests/*.sql.
"""

from .settings import *  # noqa: F401,F403
from .settings import DATABASES, env_required, os

DATABASES["hotel"]["USER"] = os.getenv("TEST_DB_SUPERUSER", "n8n")
DATABASES["hotel"]["PASSWORD"] = env_required("TEST_DB_SUPERUSER_PASSWORD")
DATABASES["website"]["USER"] = DATABASES["hotel"]["USER"]
DATABASES["website"]["PASSWORD"] = DATABASES["hotel"]["PASSWORD"]

# The tests count throttled requests in memory, not in the file cache that a
# local development server reads as well.
CACHES = {"default": {"BACKEND": "django.core.cache.backends.locmem.LocMemCache"}}

# The tests never reach n8n; test_public_api.py replaces the call where it checks it.
WEBSITE_NOTIFY_URL = ""
WEBSITE_NOTIFY_KEY = ""
