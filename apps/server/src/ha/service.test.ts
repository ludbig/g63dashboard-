import { describe, expect, it } from "vitest";
import type { DashboardConfig } from "@home/shared";
import { TemperatureService } from "./service.js";
import type { HaClient } from "./client.js";
import type { HaEntityState } from "./temperatures.js";

const config = {
  homeAssistant: {
    temperatureRefreshSeconds: 60,
    temperatureSensors: [
      { entityId: "sensor.a", label: "Living", humidityEntity: "sensor.a_h" },
    ],
  },
} as unknown as DashboardConfig;

const states: HaEntityState[] = [
  { entity_id: "sensor.a", state: "21", attributes: {} },
  { entity_id: "sensor.a_h", state: "50", attributes: {} },
];

describe("TemperatureService", () => {
  it("cachea el último snapshot válido y conserva el anterior si HA falla", async () => {
    let fail = false;
    const client = {
      states: async () => {
        if (fail) throw new Error("HA 502");
        return states;
      },
    } as unknown as HaClient;
    const service = new TemperatureService(config, client, () => {});
    await service.refresh();
    expect(service.snapshot().sensors).toHaveLength(1);
    const good = service.snapshot();
    fail = true;
    await service.refresh();
    expect(service.snapshot()).toBe(good);
  });

  it("una respuesta vacía deja las salas configuradas como offline (con guion)", async () => {
    const client = { states: async () => [] } as unknown as HaClient;
    const service = new TemperatureService(config, client, () => {});
    await service.refresh();
    expect(service.snapshot().sensors).toEqual([
      { entityId: "sensor.a", label: "Living", celsius: null },
    ]);
  });
});
