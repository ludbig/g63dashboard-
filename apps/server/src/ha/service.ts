import type { DashboardConfig, TemperatureSnapshot } from "@home/shared";
import type { HaClient } from "./client.js";
import { mapTemperatures } from "./temperatures.js";

// Espejo de TransitService: refresco periódico, último snapshot válido en cache y notify al store.
// Si HA cae o responde sin lecturas, se conserva el último snapshot (regla de docs/integraciones.md).
export class TemperatureService {
  private current: TemperatureSnapshot = { updatedAt: "", sensors: [] };
  private timer: ReturnType<typeof setInterval> | undefined;
  private inflight: Promise<void> | undefined;

  constructor(
    private readonly config: DashboardConfig,
    private readonly client: HaClient,
    private readonly onChange: () => void,
  ) {}

  snapshot(): TemperatureSnapshot {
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
        const next = mapTemperatures(this.config.homeAssistant.temperatureSensors, await this.client.states(), undefined, true);
        if (next.sensors.length > 0) this.current = next;
      } catch {
        // fuente caída: conservar el último snapshot bueno
      } finally {
        this.inflight = undefined;
        this.onChange();
      }
    })();
    return this.inflight;
  }
}
