import { describe, expect, it } from "vitest";
import { mapCurrent, mapDays, mapHours, owmCondition } from "./mapper.js";
import type { OwmCurrent, OwmSlot } from "./types.js";

const current: OwmCurrent = {
  coord: { lon: 6.77, lat: 51.22 },
  weather: [{ id: 803, main: "Clouds", description: "muy nuboso", icon: "04d" }],
  main: { temp: 9, feels_like: 5.45, temp_min: 7.77, temp_max: 9.9, humidity: 85 },
  wind: { speed: 6.17, deg: 240 },
  dt: 1798556400,
};

const slot = (hourIso: string, temp: number, pop: number, id = 500): OwmSlot => ({
  dt: Math.floor(new Date(hourIso).getTime() / 1000),
  main: { temp, feels_like: temp - 1, temp_min: temp - 0.5, temp_max: temp + 0.5, humidity: 80 },
  weather: [{ id, main: "Rain", description: "lluvia ligera", icon: "10d" }],
  pop,
});

describe("owmCondition", () => {
  it.each([
    [211, "storm"],
    [321, "rain"],
    [501, "rain"],
    [600, "snow"],
    [741, "fog"],
    [800, "clear"],
    [801, "partly"],
    [804, "cloudy"],
  ] as const)("id %i → %s", (id, expected) => {
    expect(owmCondition(id)).toBe(expected);
  });
});

describe("mapCurrent", () => {
  it("mapea temp, feels, viento km/h, humedad y label en español", () => {
    expect(mapCurrent(current)).toEqual({
      temperature: 9,
      condition: "cloudy",
      label: "Muy nuboso",
      feelsLike: 5.5,
      windKmh: 22.2,
      humidity: 85,
    });
  });
});

describe("mapHours / mapDays", () => {
  const slots = [
    slot("2026-12-29T12:00:00Z", 9, 0.7),
    slot("2026-12-29T15:00:00Z", 10, 0.2, 800),
    slot("2026-12-29T18:00:00Z", 8, 0.9),
    slot("2026-12-29T21:00:00Z", 7, 0.1, 801),
    slot("2026-12-30T00:00:00Z", 6, 0, 800),
    slot("2026-12-30T03:00:00Z", 5, 0.4, 600),
  ];

  it("devuelve 12 horas como máximo en ISO", () => {
    const hours = mapHours(slots);
    expect(hours).toHaveLength(6);
    expect(hours[0]).toEqual({ time: "2026-12-29T12:00:00.000Z", temperature: 9, condition: "rain", precipProb: 70 });
  });

  it("agrega por día ISO con min/max, peores probabilidades y condición dominante", () => {
    const days = mapDays(slots);
    expect(days.map((d) => d.date)).toEqual(["2026-12-29", "2026-12-30"]);
    expect(days[0]).toMatchObject({ min: 7, max: 10, precipProb: 90, condition: "rain" });
    expect(days[1]).toMatchObject({ min: 5, max: 6, precipProb: 40, condition: "snow" });
  });
});
