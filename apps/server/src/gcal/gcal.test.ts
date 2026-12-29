import { describe, expect, it } from "vitest";
import type { DashboardConfig } from "@home/shared";
import { GcalClient } from "./client.js";
import { CalendarService } from "./service.js";
import { mapEvents } from "./mapper.js";

describe("mapEvents", () => {
  it("filtra cancelados, marca todo-el-día y pone título de relleno", () => {
    const events = mapEvents([
      { id: "a", status: "confirmed", summary: "Reunión", start: { dateTime: "2026-12-29T10:00:00Z" }, end: { dateTime: "2026-12-29T11:00:00Z" } },
      { id: "b", status: "cancelled", summary: "Fuera", start: { dateTime: "2026-12-30T10:00:00Z" }, end: { dateTime: "2026-12-30T11:00:00Z" } },
      { id: "c", status: "confirmed", start: { date: "2027-01-05" }, end: { date: "2027-01-06" } },
    ]);
    expect(events).toEqual([
      { id: "a", title: "Reunión", start: "2026-12-29T10:00:00Z", end: "2026-12-29T11:00:00Z", allDay: false, calendar: "agenda" },
      { id: "c", title: "(sin título)", start: "2027-01-05", end: "2027-01-06", allDay: true, calendar: "agenda" },
    ]);
  });
});

describe("CalendarService", () => {
  const config = { calendarRefreshSeconds: 900 } as unknown as DashboardConfig;

  it("cachea eventos y conserva el último snapshot si la API falla", async () => {
    let fail = false;
    const client = {
      events: async () => {
        if (fail) throw new Error("gcal_events 403");
        return { items: [{ id: "a", status: "confirmed", summary: "Stand-up", start: { dateTime: "2026-12-29T09:00:00Z" }, end: { dateTime: "2026-12-29T09:15:00Z" } }] };
      },
    } as unknown as GcalClient;
    const service = new CalendarService(config, client, "cid@group.calendar.google.com", () => {});
    await service.refresh();
    expect(service.snapshot().events).toHaveLength(1);
    const good = service.snapshot();
    fail = true;
    await service.refresh();
    expect(service.snapshot()).toBe(good);
  });
});
