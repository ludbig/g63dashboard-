import type { CityWeather, DashboardConfig, WeatherSnapshot } from "@home/shared";
import type { OwmClient } from "./client.js";
import { findRainRuns, mapCurrent, mapDays, mapHours } from "./mapper.js";

// Espejo de TemperatureService: refresco periódico, último snapshot válido y notify al store.
// Cierras de cuota: current para todas las ciudades + forecast solo para la extendida (primary).
export class WeatherService {
  private current: WeatherSnapshot = { updatedAt: "", cities: [] };
  private timer: ReturnType<typeof setInterval> | undefined;
  private inflight: Promise<void> | undefined;

  constructor(
    private readonly config: DashboardConfig,
    private readonly client: OwmClient,
    private readonly onChange: () => void,
  ) {}

  snapshot(): WeatherSnapshot {
    return this.current;
  }

  start(): void {
    void this.refresh();
    this.timer = setInterval(() => void this.refresh(), this.config.weatherRefreshSeconds * 1000);
  }

  stop(): void {
    if (this.timer) clearInterval(this.timer);
  }

  async refresh(): Promise<void> {
    if (this.inflight) return this.inflight;
    this.inflight = (async () => {
      try {
        const cities: CityWeather[] = [];
        let updatedAt = "";
        for (const city of this.config.cities) {
          const data = await this.client.current(city.lat, city.lon);
          const entry: CityWeather = {
            id: city.id,
            name: city.name,
            primary: city.primary,
            detail: city.detail,
            current: mapCurrent(data),
          };
          if (city.detail === "extended") {
            const forecast = await this.client.forecast(city.lat, city.lon);
            entry.hourly = mapHours(forecast.list);
            entry.daily = mapDays(forecast.list, this.config.timezone);
            entry.rainRuns = findRainRuns(forecast.list);
          }
          cities.push(entry);
          updatedAt = new Date(data.dt * 1000).toISOString();
        }
        if (cities.length > 0) this.current = { updatedAt, cities };
      } catch {
        // fuente caída: conservar el último snapshot bueno
      } finally {
        this.inflight = undefined;
        this.onChange();
      }
    })();
    return this.inflight;
  }
}
