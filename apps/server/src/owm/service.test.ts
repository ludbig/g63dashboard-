import { describe, expect, it, vi } from "vitest";
import type { DashboardConfig } from "@home/shared";
import { WeatherService } from "./service.js";
import type { OwmClient } from "./client.js";
import type { OwmCurrent } from "./types.js";

const current: OwmCurrent = {
  coord: { lon: 6.77, lat: 51.22 },
  weather: [{ id: 800, main: "Clear", description: "despejado", icon: "01d" }],
  main: { temp: 4.2, feels_like: 1, temp_min: 4, temp_max: 5, humidity: 80 },
  wind: { speed: 3 },
  dt: 1798556400,
};

const config = {
  cities: [
    { id: "dusseldorf", name: "Düsseldorf", lat: 51.22, lon: 6.77, primary: true, detail: "extended" },
    { id: "barcelona", name: "Barcelona", lat: 41.38, lon: 2.16, primary: false, detail: "current" },
  ],
  weatherRefreshSeconds: 600,
} as unknown as DashboardConfig;

const okClient = {
  current: vi.fn(async () => current),
  forecast: vi.fn(async () => ({ list: [] })),
} as unknown as OwmClient;

describe("WeatherService", () => {
  it("construye todas las ciudades y solo amplía la primaria", async () => {
    const service = new WeatherService(config, okClient, () => {});
    await service.refresh();
    const snap = service.snapshot();
    expect(snap.cities).toHaveLength(2);
    expect(snap.cities[0]?.hourly).toEqual([]);
    expect(snap.cities[0]?.rainRuns).toEqual([]);
    expect(snap.cities[1]?.hourly).toBeUndefined();
    expect(snap.cities[1]?.rainRuns).toBeUndefined();
    expect(okClient.forecast).toHaveBeenCalledTimes(1);
  });

  it("conserva el último snapshot si OWM falla", async () => {
    let fail = false;
    const client = {
      current: async () => {
        if (fail) throw new Error("OWM 401");
        return current;
      },
      forecast: async () => ({ list: [] }),
    } as unknown as OwmClient;
    const service = new WeatherService(config, client, () => {});
    await service.refresh();
    const good = service.snapshot();
    expect(good.cities).toHaveLength(2);
    fail = true;
    await service.refresh();
    expect(service.snapshot()).toBe(good);
  });
});
