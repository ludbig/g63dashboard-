import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { configSchema } from "./config.js";
import { countdownParts, daysUntil, weddingMilestone } from "./wedding.js";

describe("config", () => {
  it("acepta el config del repo", () => {
    const config = JSON.parse(readFileSync(new URL("../../../config.json", import.meta.url), "utf8"));
    const parsed = configSchema.parse(config);
    expect(parsed.cities).toHaveLength(4);
    expect(parsed.cities.find((city) => city.primary)?.id).toBe("dusseldorf");
    expect(parsed.cities.filter((city) => city.detail === "extended")).toHaveLength(1);
    expect(parsed.homeAssistant.temperatureSensors).toHaveLength(3);
  });

  it("temperatureSensors admite humedad opcional por entidad emparejada", () => {
    const config = JSON.parse(readFileSync(new URL("../../../config.json", import.meta.url), "utf8"));
    config.homeAssistant.temperatureSensors = [
      { entityId: "sensor.a", label: "Living" },
      { entityId: "sensor.b", label: "Principal", humidityEntity: "sensor.b_humidity" },
    ];
    const parsed = configSchema.parse(config);
    expect(parsed.homeAssistant.temperatureRefreshSeconds).toBe(60);
    expect(parsed.homeAssistant.temperatureSensors[0]?.humidityEntity).toBeUndefined();
    expect(parsed.homeAssistant.temperatureSensors[1]?.humidityEntity).toBe("sensor.b_humidity");
  });
});

describe("wedding", () => {
  it("cuenta los días en la zona del marco", () => {
    const now = new Date("2026-12-28T12:00:00Z");
    expect(daysUntil("2027-06-25", now, "Europe/Berlin")).toBe(179);
    const parts = countdownParts("2027-06-25", now, "Europe/Berlin");
    expect(parts.days).toBeGreaterThan(170);
    expect(parts.hours).toBeGreaterThan(0);
    expect(weddingMilestone(100)).toBe("Quedan 100 días");
    expect(weddingMilestone(12)).toBeNull();
  });
});
