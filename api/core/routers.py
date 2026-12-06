"""Send each app's models to its own database connection.

team_app works on the hotel database as hotel_team, website_app as hotel_web.
Everything else (users, sessions) lives in Django's own database, default.
"""

DATABASE_FOR_APP = {
    "team_app": "hotel",
    "website_app": "website",
}


class HotelRouter:
    def db_for_read(self, model, **hints):
        return DATABASE_FOR_APP.get(model._meta.app_label)

    def db_for_write(self, model, **hints):
        return DATABASE_FOR_APP.get(model._meta.app_label)

    def allow_relation(self, obj1, obj2, **hints):
        # Rows from two different connections can never point at each other.
        return obj1._state.db == obj2._state.db

    def allow_migrate(self, db, app_label, **hints):
        # The hotel schema lives in sql/, Django never migrates the hotel database.
        if db in DATABASE_FOR_APP.values():
            return False
        # And the hotel models never end up in Django's own database.
        if app_label in DATABASE_FOR_APP:
            return False
        return None
