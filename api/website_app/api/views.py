"""The public API of the hotel website.

No login and no session: these views ignore the session cookie, so there is
nothing a foreign site could trigger in someone's name and no CSRF token is
needed. Every query runs as hotel_web, which may read rooms and prices and
insert requests, but never read one.
"""

from rest_framework import status
from rest_framework.permissions import AllowAny
from rest_framework.response import Response
from rest_framework.throttling import ScopedRateThrottle
from rest_framework.views import APIView

from website_app.models import RoomCategory
from website_app.notify import notify_team
from website_app.queries import availability, insert_booking_request

from .serializers import BookingRequestSerializer, RoomCategorySerializer, StaySerializer

AVAILABLE = "available"
BOOKED_OUT = "booked_out"
UNSUITABLE = "unsuitable"


class PublicView(APIView):
    authentication_classes = []
    permission_classes = [AllowAny]
    throttle_classes = [ScopedRateThrottle]
    throttle_scope = "website_read"


class RoomCategoryView(PublicView):
    """All room categories with prices, also before any dates are chosen."""

    def get(self, request):
        categories = RoomCategory.objects.all()
        return Response(RoomCategorySerializer(categories, many=True).data)


class AvailabilityView(PublicView):
    """Every category with its state for the chosen stay.

    verfuegbarkeit() leaves out what does not fit the guests or their needs and
    returns 0 free rooms for what is booked out. Here every category gets a
    state, so the website can say why one cannot be chosen.
    """

    def get(self, request):
        serializer = StaySerializer(data=request.query_params)
        serializer.is_valid(raise_exception=True)
        offers = availability(serializer.validated_data)

        result = []
        for category in RoomCategory.objects.all():
            offer = offers.get(category.code)
            if offer is None:
                state = UNSUITABLE
            elif offer["free_rooms"] > 0:
                state = AVAILABLE
            else:
                state = BOOKED_OUT
            result.append(
                {
                    "code": category.code,
                    "name": category.name,
                    "state": state,
                    "nights": offer["nights"] if offer else None,
                    "price_per_night": offer["price_per_night"] if offer else None,
                    "total_price": offer["total_price"] if offer else None,
                }
            )
        return Response(result)


class BookingRequestView(PublicView):
    """Records a request from the form after checking the room is still free, then tells the team."""

    throttle_scope = "website_request"

    def post(self, request):
        serializer = BookingRequestSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        data = serializer.validated_data

        # A bot filled in the hidden field. It gets the same answer, so it does
        # not learn that it was caught, but nothing is stored.
        if data.get("homepage"):
            return Response(status=status.HTTP_201_CREATED)

        offer = availability(data).get(data["category"])
        if offer is None:
            return Response(
                {"category": ["Diese Zimmerkategorie passt nicht zu den Gästen oder Wünschen."]},
                status=status.HTTP_400_BAD_REQUEST,
            )
        if offer["free_rooms"] == 0:
            return Response(
                {"detail": "Diese Zimmerkategorie ist im gewählten Zeitraum leider nicht mehr frei."},
                status=status.HTTP_409_CONFLICT,
            )

        insert_booking_request(data)
        notify_team(data)
        return Response(status=status.HTTP_201_CREATED)
