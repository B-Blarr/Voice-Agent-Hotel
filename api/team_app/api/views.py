from django.db import IntegrityError, transaction
from rest_framework import mixins, status, viewsets
from rest_framework.exceptions import APIException

from team_app.models import BookingRequest, Call, Callback, WakeUpCall

from .serializers import BookingRequestSerializer, CallbackSerializer, CallSerializer, WakeUpCallSerializer


class WakeUpCallExists(APIException):
    status_code = status.HTTP_409_CONFLICT
    default_detail = "Für dieses Zimmer gibt es zu dieser Zeit schon einen Weckruf."
    default_code = "wake_up_call_exists"


class StatusFilterMixin:
    """?status=offen shows only what the team still has to handle."""

    def get_queryset(self):
        queryset = super().get_queryset()
        wanted = self.request.query_params.get("status")
        if wanted:
            queryset = queryset.filter(status=wanted)
        return queryset


class StatusUpdateViewSet(
    StatusFilterMixin,
    mixins.ListModelMixin,
    mixins.RetrieveModelMixin,
    mixins.UpdateModelMixin,
    viewsets.GenericViewSet,
):
    """List, show one and change the status. No create, no delete, no PUT."""

    http_method_names = ["get", "patch", "head", "options"]

    def perform_update(self, serializer):
        # A normal save() writes every column, which hotel_team may not do.
        serializer.instance.set_status(serializer.validated_data["status"])


class BookingRequestViewSet(StatusUpdateViewSet):
    queryset = BookingRequest.objects.all()
    serializer_class = BookingRequestSerializer


class CallbackViewSet(StatusUpdateViewSet):
    queryset = Callback.objects.all()
    serializer_class = CallbackSerializer


class WakeUpCallViewSet(StatusUpdateViewSet):
    queryset = WakeUpCall.objects.all()
    serializer_class = WakeUpCallSerializer

    def perform_update(self, serializer):
        # Reopening a cancelled call fails if the guest has ordered the same one again.
        try:
            with transaction.atomic(using="hotel"):
                super().perform_update(serializer)
        except IntegrityError as error:
            raise WakeUpCallExists from error


class CallViewSet(viewsets.ReadOnlyModelViewSet):
    queryset = Call.objects.all()
    serializer_class = CallSerializer
