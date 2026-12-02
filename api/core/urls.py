"""URLs of the team area API.

The admin and the login pages of the browsable API only exist while
developing. On the server the team logs in through the React app, and users
are created with manage.py.
"""

from django.conf import settings
from django.contrib import admin
from django.urls import include, path

urlpatterns = [
    path("api/auth/", include("auth_app.api.urls")),
    path("api/", include("team_app.api.urls")),
]

if settings.DEBUG:
    urlpatterns += [
        path("admin/", admin.site.urls),
        path("api-auth/", include("rest_framework.urls")),
    ]
