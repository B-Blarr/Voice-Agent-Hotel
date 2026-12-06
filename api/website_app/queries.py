"""SQL that the ORM cannot express for hotel_web.

hotel_web may insert a request but not read one, so the insert must not ask
for the new id back (Django's save() would add RETURNING "id" and fail).
"""

from django.db import connections

WEBSITE_DB = "website"


def availability(stay):
    """Every category that fits the guests, with free rooms and price, from verfuegbarkeit()."""
    with connections[WEBSITE_DB].cursor() as cursor:
        cursor.execute(
            """
            SELECT kategorie, freie_zimmer, naechte, preis_pro_nacht, gesamtpreis
            FROM verfuegbarkeit(%s, %s, %s, %s, %s, %s, %s)
            """,
            [
                stay["arrival"],
                stay["departure"],
                stay["adults"],
                stay["children"],
                stay["babies"],
                stay["separate_beds"],
                stay["accessible"],
            ],
        )
        return {
            code: {"free_rooms": free, "nights": nights, "price_per_night": per_night, "total_price": total}
            for code, free, nights, per_night, total in cursor.fetchall()
        }


def insert_booking_request(request):
    """Record a request from the website. It starts as "offen", the database sets the status."""
    with connections[WEBSITE_DB].cursor() as cursor:
        cursor.execute(
            """
            INSERT INTO buchungsanfragen (
                kategorie, anreise, abreise, erwachsene, kinder, babys, betten_getrennt,
                barrierefrei, wuensche, name, telefon, email, quelle
            ) VALUES (%s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s, 'website')
            """,
            [
                request["category"],
                request["arrival"],
                request["departure"],
                request["adults"],
                request["children"],
                request["babies"],
                request["separate_beds"],
                request["accessible"],
                request["wishes"],
                request["name"],
                request["phone"],
                request["email"],
            ],
        )
