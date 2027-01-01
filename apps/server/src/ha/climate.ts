import type {
  ClimateHistorySnapshot,
  ClimateRange,
  ClimateSnapshot,
  DashboardConfig,
  HistoryPoint,
  RoomHistory,
  ValveReading,
} from "@home/shared";
import type { HaClient, HaHistoryEntry } from "./client.js";
import type { HaEntityState } from "./temperatures.js";

type ValveConfig = DashboardConfig["homeAssistant"]["valves"][number];

// Físicos: descartan centinelas de sensores cloud (el Echo llegó a publicar -280 °C)
// y lecturas absurdas de humedad. Ver docs/dev_diary 2026-12-30 (calibración TRV).
const TEMP_LIMITS = { min: -10, max: 50 };
const HUMIDITY_LIMITS = { min: 0, max: 100 };
const TEMP_SPIKE = 8;
const HUMIDITY_SPIKE = 30;

const RANGE_HOURS: Record<ClimateRange, number> = { "30m": 0.5, "1h": 1, "2h": 2, "3h": 3, "6h": 6, "24h": 24, "7d": 168 };
// TTL escalada: las ventanas cortas se piden al abrir (curiosidad inmediata) y caducan antes.
const RANGE_TTL_MS: Record<ClimateRange, number> = { "30m": 60_000, "1h": 120_000, "2h": 180_000, "3h": 180_000, "6h": 300_000, "24h": 600_000, "7d": 1_800_000 };
const MAX_POINTS = 160;

export type ClimateWrite =
  | { kind: "target"; value: number }
  | { kind: "preset"; value: string }
  | { kind: "power"; value: boolean };

export function mapValves(
  valves: ValveConfig[],
  states: HaEntityState[],
): ValveReading[] {
  const byId = new Map(states.map((entity) => [entity.entity_id, entity]));
  return valves.map((valve) => {
    const climate = byId.get(valve.entityId);
    const attrs = (climate?.attributes ?? {}) as Record<string, unknown>;
    const current = numOrNull(attrs.current_temperature);
    const target = numOrNull(attrs.temperature);
    const preset = typeof attrs.preset_mode === "string" ? attrs.preset_mode : null;
    const hvacAction = typeof attrs.hvac_action === "string" ? attrs.hvac_action : null;
    const unavailable = !climate || climate.state === "unavailable";
    const window = valve.windowEntity ? byId.get(valve.windowEntity)?.state : undefined;
    return {
      entityId: valve.entityId,
      label: valve.label,
      icon: valve.icon,
      available: !unavailable,
      current,
      target,
      min: numOrNull(attrs.min_temp) ?? 5,
      max: numOrNull(attrs.max_temp) ?? 35,
      step: numOrNull(attrs.target_temp_step) ?? 0.5,
      action:
        hvacAction === "heating" || hvacAction === "idle"
          ? hvacAction
          : preset === "off" || climate?.state === "off"
            ? "off"
            : "unknown",
      preset,
      presets: Array.isArray(attrs.preset_modes) ? (attrs.preset_modes as string[]) : [],
      position: valve.positionEntity ? clampPercent(numOrNull(byId.get(valve.positionEntity)?.state)) : null,
      battery: valve.batteryEntity ? clampPercent(numOrNull(byId.get(valve.batteryEntity)?.state)) : null,
      windowOpen: window === "on" ? true : window === "off" ? false : null,
    };
  });
}

export function mapEchoes(
  echoes: DashboardConfig["homeAssistant"]["echoes"],
  states: HaEntityState[],
) {
  const byId = new Map(states.map((entity) => [entity.entity_id, entity]));
  return echoes.map((echo) => ({
    entityId: echo.entityId,
    label: echo.label,
    online: (byId.get(echo.entityId)?.state ?? "unavailable") !== "unavailable",
  }));
}

// Las entradas del Recorder llegan como segmentos [start, end) con valor constante:
// el punto se sitúa en last_changed. Filtra no-numéricos, centinelas fuera del rango
// físico y picos absurdos frente a la mediana (un TRV recién emparejado publica 0 °C
// y 0 % antes de su primera medición real; una habitación no salta 8 °C en 5 minutos).
export function parseHistory(
  entries: HaHistoryEntry[],
  limits: { min: number; max: number },
  spike: number,
): HistoryPoint[] {
  const points: HistoryPoint[] = [];
  for (const entry of entries) {
    const value = Number(entry.state);
    if (!Number.isFinite(value) || value < limits.min || value > limits.max) continue;
    points.push({ t: Date.parse(entry.last_changed), v: Math.round(value * 100) / 100 });
  }
  if (points.length > 2) {
    const sorted = points.map((p) => p.v).sort((a, b) => a - b);
    const median = sorted[Math.floor(sorted.length / 2)]!;
    const kept = points.filter((p) => Math.abs(p.v - median) <= spike);
    // si el filtro se comería casi toda la serie (lectura realmente rara), quedarse con la original
    if (kept.length >= Math.max(2, Math.floor(points.length * 0.2))) {
      points.length = 0;
      points.push(...kept);
    }
  }
  if (points.length <= MAX_POINTS) return points;
  const bucket = Math.ceil(points.length / MAX_POINTS);
  const out: HistoryPoint[] = [];
  for (let i = 0; i < points.length; i += bucket) {
    out.push(points[Math.min(i + bucket - 1, points.length - 1)]!);
  }
  return out;
}

export class ClimateService {
  private current: ClimateSnapshot = { updatedAt: "", valves: [], echoes: [] };
  private histories = new Map<ClimateRange, { at: number; snapshot: ClimateHistorySnapshot }>();
  private lastPreset = new Map<string, string>();
  private timer: ReturnType<typeof setInterval> | undefined;
  private inflight: Promise<void> | undefined;
  private historyInflight = new Map<ClimateRange, Promise<ClimateHistorySnapshot>>();

  constructor(
    private readonly config: DashboardConfig,
    private readonly client: HaClient,
    private readonly onChange: () => void,
  ) {}

  snapshot(): ClimateSnapshot {
    return this.current;
  }

  start(): void {
    void this.refresh();
    this.timer = setInterval(
      () => void this.refresh(),
      this.config.homeAssistant.temperatureRefreshSeconds * 1000,
    );
  }

  stop(): void {
    if (this.timer) clearInterval(this.timer);
  }

  async refresh(): Promise<void> {
    if (this.inflight) return this.inflight;
    this.inflight = (async () => {
      try {
        const states = await this.client.states();
        const valves = mapValves(this.config.homeAssistant.valves, states);
        for (const valve of valves) {
          if (valve.preset && valve.preset !== "off") this.lastPreset.set(valve.entityId, valve.preset);
        }
        this.current = {
          updatedAt: new Date().toISOString(),
          valves,
          echoes: mapEchoes(this.config.homeAssistant.echoes, states),
        };
      } catch {
        // fuente caída: conservar el último snapshot bueno
      } finally {
        this.inflight = undefined;
        this.onChange();
      }
    })();
    return this.inflight;
  }

  async history(range: ClimateRange): Promise<ClimateHistorySnapshot> {
    const cached = this.histories.get(range);
    if (cached && Date.now() - cached.at < RANGE_TTL_MS[range]) return cached.snapshot;
    const pending = this.historyInflight.get(range);
    if (pending) return pending;
    const job = (async () => {
      try {
        const end = new Date();
        const start = new Date(end.getTime() - RANGE_HOURS[range] * 3600_000);
        const rooms = await Promise.all(
          this.config.homeAssistant.historyRooms.map(async (room): Promise<RoomHistory> => {
            const [temperature, humidity] = await Promise.all([
              this.fetchSeries(room.temperatureEntity, start, end, TEMP_LIMITS, TEMP_SPIKE),
              room.humidityEntity
                ? this.fetchSeries(room.humidityEntity, start, end, HUMIDITY_LIMITS, HUMIDITY_SPIKE)
                : Promise.resolve<HistoryPoint[]>([]),
            ]);
            return { id: room.id, label: room.label, temperature, humidity };
          }),
        );
        const snapshot: ClimateHistorySnapshot = { range, updatedAt: end.toISOString(), rooms };
        this.histories.set(range, { at: Date.now(), snapshot });
        return snapshot;
      } catch {
        // HA caído: servir el último histórico bueno (aunque haya vencido la TTL)
        return cached?.snapshot ?? { range, updatedAt: "", rooms: [] };
      } finally {
        this.historyInflight.delete(range);
      }
    })();
    this.historyInflight.set(range, job);
    return job;
  }

  private async fetchSeries(
    entityId: string,
    start: Date,
    end: Date,
    limits: { min: number; max: number },
    spike: number,
  ): Promise<HistoryPoint[]> {
    const entries = await this.client.history(entityId, start.toISOString(), end.toISOString());
    return parseHistory(entries, limits, spike);
  }

  // Escritura en el TRV y releémos inmediato: z2m tarda ~20 s en re-reportar, así que
  // el optimistic update lo remata el frontal; aquí solo aseguramos un refresh pronto.
  async write(entityId: string, op: ClimateWrite): Promise<void> {
    const known = this.current.valves.find((valve) => valve.entityId === entityId);
    if (!known) throw new Error(`válvula desconocida: ${entityId}`);
    if (op.kind === "target") {
      const target = Math.min(known.max, Math.max(known.min, Math.round(op.value * 2) / 2));
      await this.client.callService("climate", "set_temperature", { entity_id: entityId, temperature: target });
    } else if (op.kind === "preset") {
      if (!known.presets.includes(op.value)) throw new Error(`preset no admitido: ${op.value}`);
      await this.client.callService("climate", "set_preset_mode", { entity_id: entityId, preset_mode: op.value });
    } else {
      // El TRV801Z no admite system_mode por set: on/off se gestiona por preset
      // (off ↔ último preset no-off, con auto como reanudar-horario de fallback).
      const preset = op.value ? (this.lastPreset.get(entityId) ?? "auto") : "off";
      await this.client.callService("climate", "set_preset_mode", { entity_id: entityId, preset_mode: preset });
    }
    void this.refresh();
  }
}

function numOrNull(value: unknown): number | null {
  const n = typeof value === "string" ? Number(value) : typeof value === "number" ? value : NaN;
  return Number.isFinite(n) ? n : null;
}

function clampPercent(value: number | null): number | null {
  if (value === null) return null;
  return Math.min(100, Math.max(0, Math.round(value)));
}
