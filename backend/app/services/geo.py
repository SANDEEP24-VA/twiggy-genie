"""Deterministic geospatial ETA and Asia/Kolkata operating-hours utilities."""

from __future__ import annotations

import math
from datetime import datetime, time
from zoneinfo import ZoneInfo

IST = ZoneInfo("Asia/Kolkata")

# Deterministic city reference coordinates computed from the 20-restaurant
# centroids per city in restaurants.json (used when user coordinates are absent).
CITY_REFERENCE_COORDS: dict[str, tuple[float, float]] = {
    "Bengaluru": (12.96801, 77.58710),
    "Chennai": (13.06893, 80.27467),
    "Delhi": (28.62248, 77.21457),
    "Hyderabad": (17.38923, 78.48036),
    "Mumbai": (19.05897, 72.87822),
    "Pune": (18.51159, 73.87447),
}


def haversine_km(lat1: float, lng1: float, lat2: float, lng2: float) -> float:
    """Calculate great-circle distance in kilometers between two WGS84 coordinates."""
    r = 6371.0
    phi1, phi2 = math.radians(lat1), math.radians(lat2)
    d_phi = math.radians(lat2 - lat1)
    d_lambda = math.radians(lng2 - lng1)
    a = math.sin(d_phi / 2.0) ** 2 + math.cos(phi1) * math.cos(phi2) * math.sin(d_lambda / 2.0) ** 2
    return 2.0 * r * math.atan2(math.sqrt(a), math.sqrt(1.0 - a))


def calculate_travel_minutes(
    lat1: float,
    lng1: float,
    lat2: float,
    lng2: float,
    speed_kmh: float = 25.0,
) -> int:
    """Deterministic travel time in whole minutes (minimum 5 min, no live traffic claims)."""
    if speed_kmh <= 0:
        raise ValueError("speed_kmh must be positive")
    km = haversine_km(lat1, lng1, lat2, lng2)
    return max(5, round((km / speed_kmh) * 60.0))


def resolve_reference_coordinates(
    *,
    city: str,
    delivery_lat: float | None = None,
    delivery_lng: float | None = None,
) -> tuple[float, float]:
    """Use saved user coordinates if both exist, else deterministic city centroid."""
    if delivery_lat is not None and delivery_lng is not None:
        return delivery_lat, delivery_lng
    if city not in CITY_REFERENCE_COORDS:
        raise ValueError(f"Unsupported city for coordinate lookup: {city}")
    return CITY_REFERENCE_COORDS[city]


def _parse_hhmm(raw: str) -> time:
    hh, mm = raw.strip().split(":")
    return time(hour=int(hh), minute=int(mm))


def is_within_open_hours(open_hours: str, now_ist: datetime | None = None) -> bool:
    """Check whether local Asia/Kolkata time falls within 'HH:MM-HH:MM' (supports overnight)."""
    current_dt = now_ist.astimezone(IST) if now_ist else datetime.now(IST)
    current_t = current_dt.time()
    start_str, end_str = open_hours.split("-", 1)
    start_t = _parse_hhmm(start_str)
    end_t = _parse_hhmm(end_str)

    if start_t <= end_t:
        return start_t <= current_t <= end_t
    # Overnight window such as 18:00-02:00
    return current_t >= start_t or current_t <= end_t


def is_restaurant_available(is_open: bool, open_hours: str, now_ist: datetime | None = None) -> bool:
    """Restaurant is available only when both is_open=True and within Asia/Kolkata open_hours."""
    return bool(is_open) and is_within_open_hours(open_hours, now_ist)
