import { describe, expect, it } from "vitest";
import { mapShopping } from "./shopping.js";

describe("mapShopping", () => {
  it("mapea los ítems de todo.get_items conservando el orden", () => {
    expect(
      mapShopping([
        { summary: "Leche", status: "needs_action", uid: "u1" },
        { summary: "Pan", status: "completed", uid: "u2" },
        { summary: "Café", status: "needs_action" },
      ]),
    ).toEqual({
      items: [
        { id: "u1", title: "Leche", done: false },
        { id: "u2", title: "Pan", done: true },
        { id: "2:Café", title: "Café", done: false },
      ],
    });
  });

  it("si la respuesta viene vacía, lista vacía", () => {
    expect(mapShopping([]).items).toEqual([]);
  });
});
