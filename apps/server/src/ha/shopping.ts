import type { ShoppingSnapshot } from "@home/shared";
import type { HaEntityState } from "./temperatures.js";

interface HaTodoItem {
  summary?: string;
  complete?: boolean;
  uid?: string;
}

// attributes.list de una entidad `todo.*` de HA → ShoppingSnapshot del panel.
// Sin uid (algunas integraciones no lo exponen) se genera un id estable por posición+nombre.
export function mapShopping(entityId: string, states: HaEntityState[]): ShoppingSnapshot {
  const entity = states.find((item) => item.entity_id === entityId);
  const list = (entity?.attributes as { list?: HaTodoItem[] } | undefined)?.list ?? [];
  return {
    items: list.map((item, index) => ({
      id: item.uid ?? `${index}:${item.summary ?? ""}`,
      title: item.summary ?? "—",
      done: Boolean(item.complete),
    })),
  };
}
