import type { ShoppingSnapshot } from "@home/shared";
import type { HaTodoItem } from "./client.js";

// Ítems de todo.get_items → ShoppingSnapshot del panel.
// Sin uid se genera un id estable por posición+nombre.
export function mapShopping(items: HaTodoItem[]): ShoppingSnapshot {
  return {
    items: items.map((item, index) => ({
      id: item.uid ?? `${index}:${item.summary ?? ""}`,
      title: item.summary ?? "—",
      done: item.status === "completed" || Boolean(item.complete),
    })),
  };
}
