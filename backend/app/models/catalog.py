"""SQLAlchemy ORM models for the Twiggy Genie catalog (M1)."""

from sqlalchemy import (
    Boolean,
    CheckConstraint,
    Float,
    ForeignKey,
    Index,
    Integer,
    SmallInteger,
    String,
    Text,
)
from sqlalchemy.orm import Mapped, mapped_column, relationship

from backend.app.database.session import Base


class Restaurant(Base):
    """Restaurant catalog record preserving original dataset ID (e.g., R001)."""

    __tablename__ = "restaurants"
    __table_args__ = (
        CheckConstraint("rating >= 0.0 AND rating <= 5.0", name="ck_restaurants_rating"),
        CheckConstraint("price_band >= 1 AND price_band <= 4", name="ck_restaurants_price_band"),
        Index("ix_restaurants_city_open", "city", "is_open"),
        Index("ix_restaurants_cuisine", "cuisine"),
    )

    id: Mapped[str] = mapped_column(String(16), primary_key=True)
    name: Mapped[str] = mapped_column(Text, nullable=False)
    city: Mapped[str] = mapped_column(String(64), nullable=False)
    cuisine: Mapped[str] = mapped_column(String(64), nullable=False)
    # Preserved verbatim from dataset; treated strictly as untrusted data by AI agents.
    description: Mapped[str] = mapped_column(Text, nullable=False)
    lat: Mapped[float] = mapped_column(Float, nullable=False)
    lng: Mapped[float] = mapped_column(Float, nullable=False)
    rating: Mapped[float] = mapped_column(Float, nullable=False)
    open_hours: Mapped[str] = mapped_column(String(32), nullable=False)
    is_open: Mapped[bool] = mapped_column(Boolean, nullable=False)
    price_band: Mapped[int] = mapped_column(SmallInteger, nullable=False)

    dishes: Mapped[list["Dish"]] = relationship(
        back_populates="restaurant",
        cascade="all, delete-orphan",
    )


class Dish(Base):
    """Dish catalog record preserving original dataset ID (e.g., D0001)."""

    __tablename__ = "dishes"
    __table_args__ = (
        CheckConstraint("veg_type IN ('veg', 'egg', 'nonveg')", name="ck_dishes_veg_type"),
        # Dataset contains spice_level 0..5 despite README stating 1..5.
        CheckConstraint("spice_level >= 0 AND spice_level <= 5", name="ck_dishes_spice_level"),
        CheckConstraint("price > 0", name="ck_dishes_price"),
        CheckConstraint("prep_minutes > 0", name="ck_dishes_prep_minutes"),
        CheckConstraint("rating >= 0.0 AND rating <= 5.0", name="ck_dishes_rating"),
        Index("ix_dishes_restaurant_id", "restaurant_id"),
        Index("ix_dishes_diet_price", "veg_type", "jain_friendly", "price"),
    )

    id: Mapped[str] = mapped_column(String(16), primary_key=True)
    restaurant_id: Mapped[str] = mapped_column(
        String(16),
        ForeignKey("restaurants.id", ondelete="CASCADE"),
        nullable=False,
    )
    name: Mapped[str] = mapped_column(Text, nullable=False)
    veg_type: Mapped[str] = mapped_column(String(16), nullable=False)
    jain_friendly: Mapped[bool] = mapped_column(Boolean, nullable=False)
    spice_level: Mapped[int] = mapped_column(SmallInteger, nullable=False)
    price: Mapped[int] = mapped_column(Integer, nullable=False)
    prep_minutes: Mapped[int] = mapped_column(SmallInteger, nullable=False)
    rating: Mapped[float] = mapped_column(Float, nullable=False)

    restaurant: Mapped["Restaurant"] = relationship(back_populates="dishes")
    # Normalized association table chosen for referential integrity, fast SQL exclusion
    # queries (NOT EXISTS), and cross-database portability across Postgres & test DBs.
    allergen_links: Mapped[list["DishAllergen"]] = relationship(
        back_populates="dish",
        cascade="all, delete-orphan",
    )

    @property
    def allergens(self) -> list[str]:
        """Return sorted list of allergen names for this dish."""
        return sorted(link.allergen for link in self.allergen_links)


class DishAllergen(Base):
    """Normalized many-to-many allergen tag for a dish."""

    __tablename__ = "dish_allergens"
    __table_args__ = (Index("ix_dish_allergens_allergen", "allergen"),)

    dish_id: Mapped[str] = mapped_column(
        String(16),
        ForeignKey("dishes.id", ondelete="CASCADE"),
        primary_key=True,
    )
    allergen: Mapped[str] = mapped_column(String(64), primary_key=True)

    dish: Mapped["Dish"] = relationship(back_populates="allergen_links")
