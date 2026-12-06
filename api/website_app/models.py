"""What the public hotel website reads.

Like team_app, the table comes from sql/ and Django only describes it
(managed = False). The router in core/routers.py sends every query of this app
to the connection "website", which logs in as hotel_web.
"""

from django.db import models


class RoomCategory(models.Model):
    code = models.TextField(primary_key=True)
    name = models.TextField()
    price_per_night = models.DecimalField(db_column="preis_pro_nacht", max_digits=7, decimal_places=2)
    price_single_use = models.DecimalField(
        db_column="preis_alleinnutzung", max_digits=7, decimal_places=2, null=True
    )
    forest_view_surcharge = models.DecimalField(db_column="aufpreis_waldblick", max_digits=7, decimal_places=2)
    beds = models.SmallIntegerField(db_column="betten")
    extra_bed = models.BooleanField(db_column="zustellbett")

    class Meta:
        managed = False
        db_table = "zimmerkategorien"
        ordering = ["price_per_night"]

    def __str__(self):
        return self.name

    @property
    def price_from(self):
        """The lowest price per night, for "from 89 €" before any dates are chosen."""
        if self.price_single_use is None:
            return self.price_per_night
        return min(self.price_per_night, self.price_single_use)
