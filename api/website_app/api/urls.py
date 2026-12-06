from django.urls import path

from .views import AvailabilityView, BookingRequestView, RoomCategoryView

urlpatterns = [
    path("rooms/", RoomCategoryView.as_view()),
    path("availability/", AvailabilityView.as_view()),
    path("booking-requests/", BookingRequestView.as_view()),
]
