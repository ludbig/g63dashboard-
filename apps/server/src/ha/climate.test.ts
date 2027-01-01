import { describe, expect, it } from "vitest";
import type { DashboardConfig } from "@home/shared";
import { ClimateService, mapEchoes, mapValves, parseHistory } from "./climate.js";
import type { HaClient, HaHistoryEntry } from "./client.js";
import type { HaEntityState } from "./temperatures.js";

const valves = [
  {
    entityId: "climate.0xa4c138d807d259f4",
    label: "Living",
    icon: "sofa" as const,
    positionEntity: "sensor.0xa4c138d807d259f4_position",
    batteryEntity: "sensor.0xa4c138d807d259f4_battery",
    windowEntity: "binary_sensor.0xa4c138d807d259f4_window",
  },
  {
    entityId: "climate.0xa4c13820bbdc21d0",
    label: "Hab. Principal",
    icon: "bed" as const,
  },
];

// Payloads calcados de /api/states (h25, 2027-01-01): el TRV del salón reporta
// hvac_action y el de principal tiene state=unknown pero atributos válidos.
const states: HaEntityState[] = [
  {
    entity_id: "climate.0xa4c138d807d259f4",
    state: "auto",
    attributes: {
      hvac_modes: ["auto", "heat", "off"],
      min_temp: 5.0,
      max_temp: 35.0,
      target_temp_step: 0.5,
      preset_modes: ["none", "off", "antifrost", "eco", "comfort", "auto", "on"],
      current_temperature: 23.0,
      temperature: 23.5,
      hvac_action: "heating",
      preset_mode: "comfort",
    },
  },
  { entity_id: "sensor.0xa4c138d807d259f4_position", state: "100", attributes: {} },
  { entity_id: "sensor.0xa4c138d807d259f4_battery", state: "100", attributes: {} },
  { entity_id: "binary_sensor.0xa4c138d807d259f4_window", state: "off", attributes: {} },
  {
    entity_id: "climate.0xa4c13820bbdc21d0",
    state: "unknown",
    attributes: {
      min_temp: 5.0,
      max_temp: 35.0,
      preset_modes: ["none", "off", "antifrost", "eco", "comfort", "auto", "on"],
      current_temperature: 24.3,
      temperature: 22.0,
      preset_mode: "eco",
    },
  },
  { entity_id: "media_player.salon_echo_dot_living_h25", state: "idle", attributes: {} },
  { entity_id: "media_player.cocina_echo_dot_cocina_h25", state: "unavailable", attributes: {} },
];

describe("mapValves", () => {
  it("mapea la válvula completa desde climate + sensores satélite", () => {
    const [living] = mapValves(valves, states);
    expect(living).toMatchObject({
      entityId: "climate.0xa4c138d807d259f4",
      label: "Living",
      available: true,
      current: 23.0,
      target: 23.5,
      min: 5,
      max: 35,
      step: 0.5,
      action: "heating",
      preset: "comfort",
      position: 100,
      battery: 100,
      windowOpen: false,
    });
  });

  it("state=unknown con atributos válidos sigue disponible; sin hvac_action, action=unknown", () => {
    const [, principal] = mapValves(valves, states);
    expect(principal.available).toBe(true);
    expect(principal.action).toBe("unknown");
    expect(principal.current).toBe(24.3);
    expect(principal.position).toBeNull();
    expect(principal.windowOpen).toBeNull();
  });

  it("un climate unavailable marca la válvula no disponible", () => {
    const offline = states.map((entity) =>
      entity.entity_id === "climate.0xa4c138d807d259f4" ? { ...entity, state: "unavailable" } : entity,
    );
    const [living] = mapValves(valves, offline);
    expect(living.available).toBe(false);
  });
});

describe("mapEchoes", () => {
  it("online = media_player presente y no unavailable", () => {
    const echoes = mapEchoes(
      [
        { entityId: "media_player.salon_echo_dot_living_h25", label: "Living" },
        { entityId: "media_player.cocina_echo_dot_cocina_h25", label: "Cocina" },
        { entityId: "media_player.no_existe", label: "Fantasma" },
      ],
      states,
    );
    expect(echoes).toEqual([
      { entityId: "media_player.salon_echo_dot_living_h25", label: "Living", online: true },
      { entityId: "media_player.cocina_echo_dot_cocina_h25", label: "Cocina", online: false },
      { entityId: "media_player.no_existe", label: "Fantasma", online: false },
    ]);
  });
});

describe("parseHistory", () => {
  const entry = (minutesAgo: number, value: string): HaHistoryEntry => ({
    state: value,
    last_changed: new Date(Date.parse("2027-01-01T12:00:00Z") - minutesAgo * 60_000).toISOString(),
  });

  it("filtra no-numéricos y centinelas fuera del rango físico", () => {
    const points = parseHistory(
      [entry(0, "-280.0"), entry(5, "21.5"), entry(10, "unavailable"), entry(15, "unknown"), entry(20, "22.0")],
      { min: -10, max: 50 },
      8,
    );
    expect(points.map((p) => p.v)).toEqual([21.5, 22.0]);
    expect(points[0]!.t).toBe(Date.parse("2027-01-01T11:55:00Z"));
  });

  it("descarta el cero de emparejamiento (spike frente a la mediana) sin tocar series estables", () => {
    const paired = [entry(0, "0"), entry(5, "0"), entry(10, "22.6"), entry(15, "22.7"), entry(20, "22.5")];
    expect(parseHistory(paired, { min: -10, max: 50 }, 8).map((p) => p.v)).toEqual([22.6, 22.7, 22.5]);
    // una subida real de 4° en una habitación no es un pico: se queda
    const warming = Array.from({ length: 10 }, (_, i) => entry(i * 10, String(18 + i / 3)));
    expect(parseHistory(warming, { min: -10, max: 50 }, 8)).toHaveLength(10);
  });

  it("reduce a 160 puntos manteniendo el último de cada bucket", () => {
    const many = Array.from({ length: 1000 }, (_, i) => entry(i, String(20 + (i % 10) / 10)));
    const points = parseHistory(many, { min: -10, max: 50 }, 8);
    expect(points.length).toBeLessThanOrEqual(160);
    expect(points[points.length - 1]!.v).toBe(Number(many[many.length - 1]!.state));
  });
});

function fakeClient(calls: { domain: string; service: string; data: Record<string, unknown> }[]) {
  return {
    states: async () => states,
    callService: async (domain: string, service: string, data: Record<string, unknown>) => {
      calls.push({ domain, service, data });
    },
    history: async () => [],
    getTodoItems: async () => [],
  } as unknown as HaClient;
}

const serviceConfig = {
  homeAssistant: {
    valves,
    historyRooms: [{ id: "living", label: "Living", temperatureEntity: "sensor.x_temperature", humidityEntity: "sensor.x_humidity" }],
    echoes: [{ entityId: "media_player.salon_echo_dot_living_h25", label: "Living" }],
    temperatureRefreshSeconds: 60,
  },
} as unknown as DashboardConfig;

describe("ClimateService.write", () => {
  it("objetivo: set_temperature recortado al rango y a paso 0,5", async () => {
    const calls: { domain: string; service: string; data: Record<string, unknown> }[] = [];
    const service = new ClimateService(serviceConfig, fakeClient(calls), () => {});
    await service.refresh();
    await service.write("climate.0xa4c138d807d259f4", { kind: "target", value: 23.7 });
    expect(calls[0]).toEqual({
      domain: "climate",
      service: "set_temperature",
      data: { entity_id: "climate.0xa4c138d807d259f4", temperature: 23.5 },
    });
  });

  it("preset no admitido no llega a HA", async () => {
    const calls: { domain: string; service: string; data: Record<string, unknown> }[] = [];
    const service = new ClimateService(serviceConfig, fakeClient(calls), () => {});
    await service.refresh();
    await expect(service.write("climate.0xa4c138d807d259f4", { kind: "preset", value: "turbo" })).rejects.toThrow(/preset no admitido/);
    expect(calls).toHaveLength(0);
  });

  it("power off usa preset «off» y power on reanuda el último preset no-off", async () => {
    const calls: { domain: string; service: string; data: Record<string, unknown> }[] = [];
    const service = new ClimateService(serviceConfig, fakeClient(calls), () => {});
    await service.refresh();
    await service.write("climate.0xa4c138d807d259f4", { kind: "power", value: false });
    await service.write("climate.0xa4c138d807d259f4", { kind: "power", value: true });
    expect(calls.map((call) => call.data)).toEqual([
      { entity_id: "climate.0xa4c138d807d259f4", preset_mode: "off" },
      { entity_id: "climate.0xa4c138d807d259f4", preset_mode: "comfort" },
    ]);
  });

  it("válvula fuera de config: error sin tocar HA", async () => {
    const calls: { domain: string; service: string; data: Record<string, unknown> }[] = [];
    const service = new ClimateService(serviceConfig, fakeClient(calls), () => {});
    await service.refresh();
    await expect(service.write("climate.otra", { kind: "target", value: 20 })).rejects.toThrow(/desconocida/);
    expect(calls).toHaveLength(0);
  });
});
