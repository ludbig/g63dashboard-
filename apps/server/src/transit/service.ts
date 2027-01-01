import type { DashboardConfig, DeparturesSnapshot, TransitPreset, TransitStop } from "@home/shared";
import { VrrClient } from "@home/transit";
import type { PresetStore } from "./presets.js";

const BOARD_SIZE = 10;

export class TransitService {
  private current: DeparturesSnapshot;
  private boards = new Map<string, DeparturesSnapshot>();
  private timer: ReturnType<typeof setInterval> | undefined;
  private inflight: Promise<void> | undefined;

  constructor(
    private readonly config: DashboardConfig,
    private readonly presets: PresetStore,
    private readonly client: VrrClient,
    private readonly onChange: () => void,
  ) {
    this.current = emptySnapshot(config, presets);
  }

  snapshot(): DeparturesSnapshot {
    return this.current;
  }

  board(id: string): DeparturesSnapshot {
    const cached = this.boards.get(id);
    if (cached) return cached;
    const preset = this.presets.get(id) ?? this.presets.active();
    return emptySnapshot(this.config, this.presets, preset);
  }

  start(): void {
    void this.refresh();
    this.timer = setInterval(() => void this.refresh(), this.config.transit.refreshSeconds * 1000);
  }

  stop(): void {
    if (this.timer) clearInterval(this.timer);
  }

  async activate(id: string): Promise<DeparturesSnapshot> {
    this.presets.activate(id);
    await this.refresh();
    return this.current;
  }

  async addPreset(input: { name: string; destinationStopId: string; destinationName: string }): Promise<TransitPreset> {
    const origin = this.presets.list()[0];
    if (!origin) throw new Error("No hay parada de origen");
    const preset = this.presets.add({
      name: input.name,
      originStopId: origin.originStopId,
      originName: origin.originName,
      destinationStopId: input.destinationStopId,
      destinationName: input.destinationName,
    });
    await this.activate(preset.id);
    return preset;
  }

  async removePreset(id: string): Promise<void> {
    this.presets.remove(id);
    await this.refresh();
  }

  searchStops(query: string): Promise<TransitStop[]> {
    return this.client.searchStops(query);
  }

  refresh(): Promise<void> {
    if (this.inflight) return this.inflight;
    this.inflight = this.load().finally(() => {
      this.inflight = undefined;
    });
    return this.inflight;
  }

  private async load(): Promise<void> {
    const ids = new Set(["todas", "trabajo", "koeln", "cgn", this.presets.active().id]);
    await Promise.all([...ids].map((id) => this.loadOne(id)));
    this.current = this.board(this.presets.active().id);
    this.onChange();
  }

  private async loadOne(id: string): Promise<void> {
    const preset = this.presets.get(id);
    if (!preset) return;
    const presets = this.presets.list();
    const now = new Date();
    try {
      if (preset.destinationStopId) {
        const journeys = (await this.client.journeys(preset.originStopId, preset.destinationStopId, BOARD_SIZE, now)).sort(
          (a, b) => Date.parse(a.departureEstimated) - Date.parse(b.departureEstimated),
        );
        this.boards.set(id, {
          stopName: preset.destinationName ? `${preset.originName} → ${preset.destinationName}` : preset.originName,
          updatedAt: now.toISOString(),
          stale: false,
          refreshSeconds: this.config.transit.refreshSeconds,
          preset,
          presets,
          mode: "journeys",
          departures: [],
          journeys,
        });
      } else {
        const departures = (await this.client.departures(preset.originStopId, BOARD_SIZE, now)).sort(
          (a, b) => Date.parse(a.estimatedAt) - Date.parse(b.estimatedAt),
        );
        this.boards.set(id, {
          stopName: preset.originName,
          updatedAt: now.toISOString(),
          stale: false,
          refreshSeconds: this.config.transit.refreshSeconds,
          preset,
          presets,
          mode: "departures",
          departures,
          journeys: [],
        });
      }
    } catch (error) {
      console.error("No se pudo actualizar el transporte", error);
      const previous = this.boards.get(id) ?? emptySnapshot(this.config, this.presets, preset);
      this.boards.set(id, { ...previous, stale: true, preset, presets });
    }
  }
}

function emptySnapshot(config: DashboardConfig, presets: PresetStore, preset = presets.active()): DeparturesSnapshot {
  return {
    stopName: preset.originName,
    updatedAt: new Date(0).toISOString(),
    stale: true,
    refreshSeconds: config.transit.refreshSeconds,
    preset,
    presets: presets.list(),
    mode: preset.destinationStopId ? "journeys" : "departures",
    departures: [],
    journeys: [],
  };
}
