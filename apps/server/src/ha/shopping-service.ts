import type { DashboardConfig, ShoppingSnapshot } from "@home/shared";
import type { HaClient } from "./client.js";
import { mapShopping } from "./shopping.js";

// Espejo de TemperatureService para la lista de la compra (entidad `todo.*` de HA, que a su vez
// se sincroniza con Alexa vía la plataforma nativa de alexa_devices >= 2026.7).
// Toggle = todo.update_item con status completed/needs_action; tras el servicio, refresco.
export class ShoppingService {
  private current: ShoppingSnapshot = { items: [] };
  private timer: ReturnType<typeof setInterval> | undefined;
  private inflight: Promise<void> | undefined;

  constructor(
    private readonly config: DashboardConfig,
    private readonly client: HaClient,
    private readonly onChange: () => void,
  ) {}

  snapshot(): ShoppingSnapshot {
    return this.current;
  }

  start(): void {
    void this.refresh();
    this.timer = setInterval(
      () => void this.refresh(),
      (this.config.homeAssistant.shoppingRefreshSeconds ?? 60) * 1000,
    );
  }

  stop(): void {
    if (this.timer) clearInterval(this.timer);
  }

  async toggle(id: string): Promise<ShoppingSnapshot> {
    const item = this.current.items.find((entry) => entry.id === id);
    if (!item) return this.current;
    // HA acepta uid o nombre de item; los ids sintéticos "N:nombre" llevan el nombre tras el prefijo.
    const nameMatch = /^(-?\d+):(.*)$/.exec(id);
    const entity = nameMatch && !this.hasUid(id) ? nameMatch[2] : id;
    await this.client.callService("todo", "update_item", {
      entity_id: this.config.homeAssistant.shoppingList,
      item: entity,
      status: item.done ? "needs_action" : "completed",
    });
    await this.refresh();
    return this.current;
  }

  private hasUid(id: string): boolean {
    return this.current.items.some((entry) => entry.id === id && !/^-?\d+:/.test(entry.id));
  }

  async refresh(): Promise<void> {
    if (this.inflight) return this.inflight;
    this.inflight = (async () => {
      try {
        const next = mapShopping(await this.client.getTodoItems(this.config.homeAssistant.shoppingList));
        this.current = next;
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
