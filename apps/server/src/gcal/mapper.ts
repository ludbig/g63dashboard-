export interface GcalEventInput {
  id: string;
  status: string;
  summary?: string;
  start: { dateTime?: string; date?: string };
  end: { dateTime?: string; date?: string };
}

// singleEvents=true: las series ya vienen expandidas. Cancelados fuera; sin título visible
// (calendario compartido solo con free/busy) → "(sin título)" en vez de un hueco mudo.
export function mapEvents(items: GcalEventInput[], calendar: "agenda" | "countdown" = "agenda") {
  return items
    .filter((event) => event.status === "confirmed")
    .map((event) => {
      const allDay = Boolean(event.start.date);
      return {
        id: event.id,
        title: event.summary?.trim() || "(sin título)",
        start: (event.start.dateTime ?? event.start.date) as string,
        end: (event.end.dateTime ?? event.end.date) as string,
        allDay,
        calendar,
      };
    });
}
