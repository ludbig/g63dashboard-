import type { CalendarSnapshot, DashboardConfig } from "@home/shared";
import type { GcalClient } from "./client.js";
import { mapEvents } from "./mapper.js";

// Espejo de TemperatureService/WeatherService: refresco, último snapshot válido, notify.
// Ventana: desde 1 h antes (eventos en curso) hasta +14 días.
const LOOKBEAD_MS = 3_600_000;
const HORIZON_MS = 14 * 86_400_000;

export class CalendarService {
  private current: CalendarSnapshot = { events: [] };
  private timer: ReturnType<typeof setInterval> | undefined;
  private inflight: Promise<void> | undefined;

  constructor(
    private readonly config: DashboardConfig,
    private readonly client: GcalClient,
    private readonly calendarId: string,
    private readonly onChange: () => void,
  ) {}

  snapshot(): CalendarSnapshot {
    return this.current;
  }

  start(): void {
    void this.refresh();
    this.timer = setInterval(() => void this.refresh(), this.config.calendarRefreshSeconds * 1000);
  }

  stop(): void {
    if (this.timer) clearInterval(this.timer);
  }

  async refresh(): Promise<void> {
    if (this.inflight) return this.inflight;
    this.inflight = (async () => {
      try {
        const now = Date.now();
        const response = await this.client.events(
          this.calendarId,
          new Date(now - LOOKBEAD_MS).toISOString(),
          new Date(now + HORIZON_MS).toISOString(),
        );
        this.current = { events: mapEvents(response.items ?? [], "agenda") };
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
