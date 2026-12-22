import * as Location from 'expo-location';

/**
 * Formats a geocoded address object into a human-readable Russian address string.
 * Example outputs:
 *   "Екатеринбург, ул. Ленина, 10"
 *   "Москва, Тверская ул., 12к1"
 *   "Екатеринбург, БЦ Высоцкий"
 */
export function formatGeocodedAddress(addr: Location.LocationGeocodedAddress): string {
  const parts: string[] = [];

  // City or region
  if (addr.city) {
    parts.push(addr.city);
  } else if (addr.region) {
    parts.push(addr.region);
  }

  // Street and house number
  if (addr.street) {
    const streetWithNumber = addr.streetNumber ? `${addr.street}, ${addr.streetNumber}` : addr.street;
    parts.push(streetWithNumber);
  } else if (addr.name && addr.name !== addr.city && addr.name !== addr.region) {
    parts.push(addr.name);
  }

  const composed = parts.join(', ').trim();
  if (composed) {
    return composed;
  }

  return (addr.formattedAddress || '').trim();
}

/**
 * Retrieves foreground coordinates and attempts reverse geocoding via expo-location.
 * Guaranteed safe: if permission is denied, GPS is disabled, or geocoding fails,
 * it returns nulls gracefully without throwing.
 */
export async function getWorkerLocationWithAddress(): Promise<{
  latitude: number | null;
  longitude: number | null;
  location: string | null;
}> {
  let latitude: number | null = null;
  let longitude: number | null = null;
  let location: string | null = null;

  try {
    const perm = await Location.requestForegroundPermissionsAsync();
    if (perm.granted) {
      const pos = await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Balanced });
      latitude = pos.coords.latitude;
      longitude = pos.coords.longitude;

      try {
        const addresses = await Location.reverseGeocodeAsync({ latitude, longitude });
        if (addresses && addresses.length > 0) {
          const formatted = formatGeocodedAddress(addresses[0]);
          if (formatted) {
            location = formatted;
          }
        }
      } catch {
        // Reverse geocoding failed (e.g. offline or geocoder unavailable) — keep raw coordinates
      }
    }
  } catch {
    // Location permission denied or sensor error — proceed without coords
  }

  return { latitude, longitude, location };
}
