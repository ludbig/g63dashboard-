import { describe, expect, it } from "vitest";
import { mapShopping } from "./shopping.js";
import type { HaEntityState } from "./temperatures.js";

const todoEntity: HaEntityState = {
  entity_id: "todo.casa",
  state: "3",
  attributes: {
    friendly_name: "Compra",
    list: [
      { summary: "Leche", complete: false, uid: "u1" },
      { summary: "Pan", complete: true, uid: "u2" },
      { summary: "Café", complete: false },
    ],
  },
};

describe("mapShopping", () => {
  it("mapea la lista del atributo attributes.list conservando el orden", () => {
    expect(mapShopping("todo.casa", [todoEntity])).toEqual({
      items: [
        { id: "u1", title: "Leche", done: false },
        { id: "u2", title: "Pan", done: true },
        { id: "2:Café", title: "Café", done: false },
      ],
    });
  });

  it("si la entidad no existe o viene vacía, lista vacía", () => {
    expect(mapShopping("todo.casa", []).items).toEqual([]);
    expect(mapShopping("todo.casa", [{ entity_id: "todo.casa", state: "0", attributes: {} }]).items).toEqual([]);
  });
});
