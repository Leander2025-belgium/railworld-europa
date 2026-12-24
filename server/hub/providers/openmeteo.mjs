// Open-Meteo: actueel weer per locatie (afgerond op 0,1° ≈ 10 km, 10 min cache).
// Met RW_OPENMETEO_KEY wordt de commerciële API (customer-api.open-meteo.com) gebruikt.
import { getJson } from '../fetcher.mjs'; import { wmoToType } from '../../../src/live/wmo.js';
export function openMeteo(hub) {
  return {
    id: 'open-meteo',
    async weather(lat, lon) {
      if (!Number.isFinite(lat) || !Number.isFinite(lon) || Math.abs(lat) > 90 || Math.abs(lon) > 180) throw Object.assign(new Error('ongeldige coördinaten'), { status: 400 });
      const la = Math.round(lat * 10) / 10, lo = Math.round(lon * 10) / 10, key = process.env.RW_OPENMETEO_KEY;
      return hub.cache.cached(`wx:${la},${lo}`, 10 * 60e3, async () => {
        const base = key ? 'https://customer-api.open-meteo.com/v1/forecast' : 'https://api.open-meteo.com/v1/forecast';
        const u = `${base}?latitude=${la}&longitude=${lo}&current=weather_code,temperature_2m,wind_speed_10m,wind_direction_10m,wind_gusts_10m,precipitation,cloud_cover,visibility,relative_humidity_2m,is_day&timezone=UTC${key ? '&apikey=' + encodeURIComponent(key) : ''}`;
        const { json } = await hub.track('open-meteo', () => getJson(u, { fetchImpl: hub.fetchImpl, timeout: 6000, retries: 1 }));
        const c = json.current || {}; if (c.weather_code == null) throw new Error('Open-Meteo: geen actuele waarden');
        return { type: wmoToType(c.weather_code, c.wind_speed_10m, c.temperature_2m), code: c.weather_code, temp: c.temperature_2m, wind: c.wind_speed_10m, windDir: c.wind_direction_10m ?? null, gusts: c.wind_gusts_10m, precip: c.precipitation, cloud: c.cloud_cover, visibility: c.visibility, humidity: c.relative_humidity_2m, isDay: c.is_day === 1, observed: c.time ? c.time + 'Z' : null, lat: la, lon: lo, commercialKey: !!key };
      }, { persist: true, staleTtl: 6 * 3600e3 });
    },
  };
}
