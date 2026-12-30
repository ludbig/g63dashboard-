import { describe, expect, it } from "vitest";
import { configSchema } from "@home/shared";
import { readFileSync } from "node:fs";
import { mockWeather } from "./mock.js";

describe("weather mock", () => {
  it("solo Düsseldorf trae 12 horas y 7 días", () => {
    const config = configSchema.parse(
      JSON.parse(readFileSync(new URL("../../../config.json", import.meta.url), "utf8")),
    );
    const weather = mockWeather(config, new Date("2026-12-28T18:00:00Z"));
    const primary = weather.cities.find((city) => city.id === "dusseldorf");
    expect(primary?.current.feelsLike).toBeTypeOf("number");
    expect(primary?.current.windKmh).toBeTypeOf("number");
    expect(primary?.hourly).toHaveLength(12);
    expect(primary?.daily).toHaveLength(7);
    expect(primary?.rainRuns).toHaveLength(1);
    expect(primary?.hourly?.[0]?.precipMm).toBeTypeOf("number");
    for (const city of weather.cities.filter((item) => item.id !== "dusseldorf")) {
      expect(city.hourly).toBeUndefined();
      expect(city.daily).toBeUndefined();
      expect(city.current.feelsLike).toBeUndefined();
    }
  });
});
