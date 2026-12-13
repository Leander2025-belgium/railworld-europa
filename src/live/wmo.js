// Gedeeld tussen spel en API Hub (server/hub): WMO-weercode → weertype van het spel.
export function wmoToType(code, wind = 0, temp = null) {
  if (code == null) return null; if (wind > 60) return 'storm'; if (code <= 3 && temp != null && temp < -1) return 'frost';
  if (code === 96 || code === 99) return 'hail'; if (code >= 95) return 'thunder'; if (code === 56 || code === 57 || code === 66 || code === 67) return 'freezingRain';
  if ((code >= 71 && code <= 77) || code === 85 || code === 86) return 'snow'; if (code >= 63 && code <= 65 || code === 81 || code === 82) return 'heavyRain';
  if (code >= 51 && code <= 55) return 'drizzle'; if (code === 61 || code === 80) return 'lightRain'; if (code === 45 || code === 48) return 'fog'; if (code >= 2) return 'cloudy'; return 'clear';
}
