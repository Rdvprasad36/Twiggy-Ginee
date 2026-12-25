/**
 * ETA calculation:
 *   travel_minutes = (haversine_km * ROAD_FACTOR / SPEED_KMH) * 60
 *   eta_minutes    = prep_minutes + Math.ceil(travel_minutes)
 *
 * Constants (documented as assumptions in README.md):
 *   ROAD_FACTOR = 1.3 (urban road curvature vs straight-line distance)
 *   SPEED_KMH   = 20  (average city delivery rider speed)
 */
export const ROAD_FACTOR = 1.3;
export const SPEED_KMH = 20;

const EARTH_RADIUS_KM = 6371;

function toRad(deg: number): number {
  return (deg * Math.PI) / 180;
}

export function haversineKm(
  lat1: number,
  lng1: number,
  lat2: number,
  lng2: number
): number {
  const dLat = toRad(lat2 - lat1);
  const dLng = toRad(lng2 - lng1);
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(toRad(lat1)) *
      Math.cos(toRad(lat2)) *
      Math.sin(dLng / 2) *
      Math.sin(dLng / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return EARTH_RADIUS_KM * c;
}

export function travelMinutes(
  userLat: number,
  userLng: number,
  restLat: number,
  restLng: number
): number {
  const km = haversineKm(userLat, userLng, restLat, restLng);
  return Math.ceil(((km * ROAD_FACTOR) / SPEED_KMH) * 60);
}

export function computeEtaMinutes(
  prepMinutes: number,
  userLat: number,
  userLng: number,
  restLat: number,
  restLng: number
): number {
  return Math.max(0, Math.round(prepMinutes)) + travelMinutes(userLat, userLng, restLat, restLng);
}
