import { describe, expect, it } from "vitest";
import { findRainRuns, mapCurrent, mapDays, mapHours, owmCondition } from "./mapper.js";
import type { OwmCurrent, OwmSlot } from "./types.js";

const current: OwmCurrent = {
  coord: { lon: 6.77, lat: 51.22 },
  weather: [{ id: 803, main: "Clouds", description: "muy nuboso", icon: "04d" }],
  main: { temp: 9, feels_like: 5.45, temp_min: 7.77, temp_max: 9.9, humidity: 85 },
  wind: { speed: 6.17, deg: 240 },
  dt: 1798556400,
};

const slot = (
  hourIso: string,
  temp: number,
  pop: number,
  id = 500,
  rain?: Record<string, number>,
): OwmSlot => ({
  dt: Math.floor(new Date(hourIso).getTime() / 1000),
  main: { temp, feels_like: temp - 1, temp_min: temp - 0.5, temp_max: temp + 0.5, humidity: 80 },
  weather: [{ id, main: "Rain", description: "lluvia ligera", icon: "10d" }],
  pop,
  ...(rain ? { rain } : {}),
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
    expect(hours[0]).toEqual({ time: "2026-12-29T12:00:00.000Z", temperature: 9, condition: "rain", precipProb: 70, precipMm: 0 });
  });

  it("registra el volumen real de lluvia en precipMm", () => {
    const wet = mapHours([slot("2026-12-29T12:00:00Z", 9, 0.7, 500, { "3h": 2.34 })]);
    expect(wet[0]?.precipMm).toBe(2.3);
  });

  it("agrega por día ISO con min/max, peores probabilidades y condición dominante", () => {
    const days = mapDays(slots, "UTC");
    expect(days.map((d) => d.date)).toEqual(["2026-12-29", "2026-12-30"]);
    expect(days[0]).toMatchObject({ min: 7, max: 10, precipProb: 90, condition: "rain" });
    expect(days[1]).toMatchObject({ min: 5, max: 6, precipProb: 40, condition: "snow" });
  });

  it("agrupa los días en la zona horaria de la pantalla, no en UTC", () => {
    // 23:00Z del 29 = 00:00 CET del 30: debe contar como día 30 en Europe/Berlin.
    const berlin = mapDays([slot("2026-12-29T23:00:00Z", 6, 0.2, 800)], "Europe/Berlin");
    expect(berlin.map((d) => d.date)).toEqual(["2026-12-30"]);
  });
});

describe("findRainRuns", () => {
  const dry = (hourIso: string): OwmSlot => slot(hourIso, 8, 0.05, 800);

  it("agrupa ranuras consecutivas con lluvia en una sola ventana", () => {
    const slots = [
      slot("2026-12-29T12:00:00Z", 9, 0.7, 500, { "3h": 1.2 }),
      slot("2026-12-29T15:00:00Z", 9, 0.8, 501, { "3h": 2.4 }),
      slot("2026-12-29T18:00:00Z", 9, 0.6, 500, { "3h": 0.9 }),
    ];
    const runs = findRainRuns(slots, new Date("2026-12-29T10:00:00Z"));
    expect(runs).toHaveLength(1);
    expect(runs[0]).toEqual({
      start: "2026-12-29T12:00:00.000Z",
      end: "2026-12-29T21:00:00.000Z",
      kind: "rain",
    });
  });

  it("corta la ventana ante un hueco seco y abre otra después", () => {
    const slots = [
      slot("2026-12-29T12:00:00Z", 9, 0.7, 500, { "3h": 1.2 }),
      dry("2026-12-29T15:00:00Z"),
      slot("2026-12-29T18:00:00Z", 9, 0.6, 500, { "3h": 0.9 }),
    ];
    const runs = findRainRuns(slots, new Date("2026-12-29T10:00:00Z"));
    expect(runs.map((r) => [r.start, r.end])).toEqual([
      ["2026-12-29T12:00:00.000Z", "2026-12-29T15:00:00.000Z"],
      ["2026-12-29T18:00:00.000Z", "2026-12-29T21:00:00.000Z"],
    ]);
  });

  it("distingue nieve y descarta ventanas ya terminadas", () => {
    const slots = [
      slot("2026-12-29T06:00:00Z", 1, 0.9, 601),
      dry("2026-12-29T09:00:00Z"),
      slot("2026-12-29T12:00:00Z", 1, 0.9, 600),
      slot("2026-12-29T15:00:00Z", 2, 0.7, 601),
    ];
    const runs = findRainRuns(slots, new Date("2026-12-29T11:00:00Z"));
    expect(runs).toEqual([
      { start: "2026-12-29T12:00:00.000Z", end: "2026-12-29T18:00:00.000Z", kind: "snow" },
    ]);
  });

  it("no inventa lluvia con sola probabilidad: sin volumen ni condición húmeda, no hay ventana", () => {
    const runs = findRainRuns([dry("2026-12-29T12:00:00Z"), dry("2026-12-29T15:00:00Z")], new Date("2026-12-29T10:00:00Z"));
    expect(runs).toEqual([]);
  });
});
