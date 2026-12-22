from rest_framework.routers import DefaultRouter

from .views import BookingRequestViewSet, CallbackViewSet, CallViewSet, WakeUpCallViewSet

router = DefaultRouter()
router.register("booking-requests", BookingRequestViewSet)
router.register("callbacks", CallbackViewSet)
router.register("wake-up-calls", WakeUpCallViewSet)
router.register("calls", CallViewSet)

urlpatterns = router.urls
