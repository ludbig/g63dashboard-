import { describe, expect, it } from "vitest";
import { mapTemperatures, type HaEntityState, type TemperatureSensorConfig } from "./temperatures.js";

const state = (entityId: string, value: string): HaEntityState => ({ entity_id: entityId, state: value, attributes: {} });

const humidity = (entityId: string, value: string): HaEntityState => ({
  entity_id: entityId,
  state: value,
  attributes: { device_class: "humidity", unit_of_measurement: "%" },
});

const sensors: TemperatureSensorConfig[] = [
  { entityId: "sensor.echo_dot_living_h25_temperatura", label: "Living" },
  { entityId: "sensor.hab_principal_temperature", label: "Habitación principal", humidityEntity: "sensor.hab_principal_humidity" },
  { entityId: "sensor.hab_huespedes_temperature", label: "Habitación huéspedes", humidityEntity: "sensor.hab_huespedes_humidity" },
];

describe("mapTemperatures", () => {
  it("mapea la lista config en orden, con humedad emparejada", () => {
    const states = [
      state("sensor.hab_huespedes_temperature", "18.54"),
      state("sensor.hab_huespedes_humidity", "49.2"),
      state("sensor.echo_dot_living_h25_temperatura", "21.25"),
      state("sensor.hab_principal_temperature", "19.5"),
      state("sensor.hab_principal_humidity", "52.6"),
    ];
    const snapshot = mapTemperatures(sensors, states, new Date("2026-12-29T12:00:00Z"));
    expect(snapshot.updatedAt).toBe("2026-12-29T12:00:00.000Z");
    expect(snapshot.sensors).toEqual([
      { entityId: "sensor.echo_dot_living_h25_temperatura", label: "Living", celsius: 21.3 },
      { entityId: "sensor.hab_principal_temperature", label: "Habitación principal", celsius: 19.5, humidity: 53 },
      { entityId: "sensor.hab_huespedes_temperature", label: "Habitación huéspedes", celsius: 18.5, humidity: 49 },
    ]);
  });

  it("omite sensores sin estado numérico y sin humedad si falta el par", () => {
    const states = [
      state("sensor.echo_dot_living_h25_temperatura", "unavailable"),
      state("sensor.hab_principal_temperature", "20"),
    ];
    const snapshot = mapTemperatures(sensors, states);
    expect(snapshot.sensors).toEqual([
      { entityId: "sensor.hab_principal_temperature", label: "Habitación principal", celsius: 20 },
    ]);
  });

  it("con includeOffline, las salas sin lectura salen con celsius null (se muestran con guion)", () => {
    const states = [
      state("sensor.echo_dot_living_h25_temperatura", "unavailable"),
      state("sensor.hab_principal_temperature", "20"),
      humidity("sensor.hab_principal_humidity", "50"),
    ];
    const snapshot = mapTemperatures(sensors, states, new Date(), true);
    expect(snapshot.sensors).toEqual([
      { entityId: "sensor.echo_dot_living_h25_temperatura", label: "Living", celsius: null },
      { entityId: "sensor.hab_principal_temperature", label: "Habitación principal", celsius: 20, humidity: 50 },
      { entityId: "sensor.hab_huespedes_temperature", label: "Habitación huéspedes", celsius: null, humidity: undefined },
    ]);
  });

  it("devuelve lista vacía si HA no responde con nada útil", () => {
    expect(mapTemperatures(sensors, []).sensors).toEqual([]);
  });
});
