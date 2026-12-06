"""Input and output of the public website API.

The rules for a stay are the same ones Nina's tools check in n8n. A form on the
web also gets limits that a phone call never needs, such as maximum lengths.
"""

from datetime import timedelta

from django.utils import timezone
from rest_framework import serializers

from website_app.models import RoomCategory

MAX_NIGHTS = 30
MAX_DAYS_AHEAD = 365
PHONE_PATTERN = r"^\+?[0-9 ()/-]{5,30}$"


class RoomCategorySerializer(serializers.ModelSerializer):
    price_per_night = serializers.DecimalField(max_digits=7, decimal_places=2, coerce_to_string=False)
    price_single_use = serializers.DecimalField(
        max_digits=7, decimal_places=2, coerce_to_string=False, allow_null=True
    )
    forest_view_surcharge = serializers.DecimalField(max_digits=7, decimal_places=2, coerce_to_string=False)
    price_from = serializers.DecimalField(max_digits=7, decimal_places=2, coerce_to_string=False)

    class Meta:
        model = RoomCategory
        fields = [
            "code",
            "name",
            "beds",
            "extra_bed",
            "price_per_night",
            "price_single_use",
            "forest_view_surcharge",
            "price_from",
        ]


class StaySerializer(serializers.Serializer):
    """Dates and guests, as the website sends them to check the free rooms."""

    arrival = serializers.DateField()
    departure = serializers.DateField()
    adults = serializers.IntegerField(min_value=1, max_value=10)
    children = serializers.IntegerField(min_value=0, max_value=10, default=0)
    babies = serializers.IntegerField(min_value=0, max_value=1, default=0)
    separate_beds = serializers.BooleanField(default=False)
    accessible = serializers.BooleanField(default=False)

    def validate(self, attrs):
        today = timezone.localdate()
        arrival, departure = attrs["arrival"], attrs["departure"]
        if arrival < today:
            raise serializers.ValidationError({"arrival": ["Die Anreise liegt in der Vergangenheit."]})
        if arrival > today + timedelta(days=MAX_DAYS_AHEAD):
            raise serializers.ValidationError({"arrival": ["Anfragen sind bis ein Jahr im Voraus möglich."]})
        if departure <= arrival:
            raise serializers.ValidationError({"departure": ["Die Abreise muss nach der Anreise liegen."]})
        if (departure - arrival).days > MAX_NIGHTS:
            raise serializers.ValidationError(
                {"departure": [f"Online sind höchstens {MAX_NIGHTS} Nächte möglich."]}
            )
        return attrs


class BookingRequestSerializer(StaySerializer):
    """A request from the form. homepage is the honeypot: hidden from people, filled in by bots."""

    category = serializers.CharField()
    name = serializers.CharField(max_length=100)
    phone = serializers.RegexField(PHONE_PATTERN, max_length=30, required=False, allow_blank=True)
    email = serializers.EmailField(max_length=254, required=False, allow_blank=True)
    wishes = serializers.CharField(max_length=500, required=False, allow_blank=True)
    homepage = serializers.CharField(required=False, allow_blank=True)

    def validate_category(self, value):
        if not RoomCategory.objects.filter(code=value).exists():
            raise serializers.ValidationError("Diese Zimmerkategorie gibt es nicht.")
        return value

    def validate(self, attrs):
        attrs = super().validate(attrs)
        # Empty optional fields are stored as NULL, like in Nina's requests.
        for field in ("phone", "email", "wishes"):
            attrs[field] = attrs.get(field) or None
        if not attrs["phone"] and not attrs["email"]:
            raise serializers.ValidationError(
                {"phone": ["Bitte eine Telefonnummer oder eine E-Mail-Adresse angeben."]}
            )
        return attrs
