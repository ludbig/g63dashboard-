import type { TemperatureReading, TemperatureSnapshot } from "@home/shared";

export interface HaEntityState {
  entity_id: string;
  state: string;
  attributes?: Record<string, unknown>;
}

export interface TemperatureSensorConfig {
  entityId: string;
  label: string;
  humidityEntity?: string | undefined;
}

// Lista config-driven (config.json → homeAssistant.temperatureSensors): solo se muestran los
// sensores dados de alta, en el orden configurado. Un sensor sin estado numérico se omite;
// la humedad es opcional (el Echo del salón no expone sensor de humedad).
export function mapTemperatures(
  sensors: TemperatureSensorConfig[],
  states: HaEntityState[],
  now = new Date(),
  includeOffline = false,
): TemperatureSnapshot {
  const byId = new Map(states.map((entity) => [entity.entity_id, entity]));
  const rows: TemperatureReading[] = [];
  for (const sensor of sensors) {
    const celsius = numericState(byId.get(sensor.entityId));
    const humidity = sensor.humidityEntity ? numericState(byId.get(sensor.humidityEntity)) : null;
    if (celsius === null && !includeOffline) continue;
    if (celsius === null && includeOffline) {
      rows.push({
        entityId: sensor.entityId,
        label: sensor.label,
        celsius: null,
        ...(humidity === null ? {} : { humidity: Math.round(humidity) }),
      });
      continue;
    }
    rows.push({
      entityId: sensor.entityId,
      label: sensor.label,
      celsius: Math.round(celsius! * 10) / 10,
      ...(humidity === null ? {} : { humidity: Math.round(humidity) }),
    });
  }
  return { updatedAt: now.toISOString(), sensors: rows };
}

function numericState(entity: HaEntityState | undefined): number | null {
  if (!entity) return null;
  const value = Number(entity.state);
  return Number.isFinite(value) ? value : null;
}
