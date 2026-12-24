// WeatherFlow Tempest (optioneel): waarnemingen van een eigen weerstation. Vereist RW_WEATHERFLOW_TOKEN en
// RW_WEATHERFLOW_STATION. Niet getest in de ontwikkelomgeving (geen token, host niet toegelaten).
import { getJson } from '../fetcher.mjs';
export function weatherFlow(hub) {
  const token = process.env.RW_WEATHERFLOW_TOKEN, station = process.env.RW_WEATHERFLOW_STATION;
  return {
    id: 'weatherflow', enabled: !!(token && station),
    async observation() {
      if (!token || !station) throw Object.assign(new Error('WeatherFlow niet ingesteld: RW_WEATHERFLOW_TOKEN en RW_WEATHERFLOW_STATION ontbreken'), { status: 503, missingKey: true });
      return hub.cache.cached('wf:obs', 60e3, async () => {
        const { json } = await hub.track('weatherflow', () => getJson(`https://swd.weatherflow.com/swd/rest/observations/station/${encodeURIComponent(station)}?token=${encodeURIComponent(token)}`, { fetchImpl: hub.fetchImpl }));
        const o = json.obs?.[0] || {};
        return { station: json.station_name, lat: json.latitude, lon: json.longitude, temp: o.air_temperature, wind: o.wind_avg != null ? o.wind_avg * 3.6 : null, gusts: o.wind_gust != null ? o.wind_gust * 3.6 : null, windDir: o.wind_direction ?? null, precipRate: o.precip, pressure: o.sea_level_pressure, humidity: o.relative_humidity, lightning: o.lightning_strike_count_last_1hr, observed: o.timestamp ? new Date(o.timestamp * 1000).toISOString() : null };
      }, { staleTtl: 3600e3 });
    },
  };
}
