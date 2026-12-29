import type { CalendarEvent } from "@home/shared";
import { useMinuteClock } from "../useMinuteClock";

// Los 5 próximos eventos (en curso incluidos). Etiqueta: "Hoy" o "Mañana" si corresponde;
// si no, fecha corta (mié 7 feb). Hora tras la etiqueta; los todo-el-día dicen "todo el día".
export function AgendaCard({
  events,
  timeZone,
  embedded = false,
}: {
  events: CalendarEvent[];
  timeZone: string;
  embedded?: boolean;
}) {
  const now = useMinuteClock();
  const today = dayKey(now, timeZone);
  const tomorrow = dayKey(new Date(now.getTime() + 86_400_000), timeZone);
  const upcoming = events
    .filter((event) => stillUpcoming(event, now, timeZone))
    .sort((a, b) => startMs(a) - startMs(b))
    .slice(0, 5);
  return (
    <section className={embedded ? "agenda-card embedded" : "card agenda-card"}>
      <div className="agenda-group">
        <div className="agenda-label">Próximos</div>
        {upcoming.length === 0 && <div className="muted">Nada en la agenda</div>}
        {upcoming.map((event) => {
          const key = event.allDay ? event.start.slice(0, 10) : dayKey(new Date(event.start), timeZone);
          const when = event.allDay ? "todo el día" : formatTime(new Date(event.start), timeZone);
          const label = key === today ? "Hoy" : key === tomorrow ? "Mañana" : shortDate(event, timeZone);
          return (
            <div key={event.id} className="agenda-line">
              <span>{`${label} · ${when}`}</span>
              <span>{event.title}</span>
            </div>
          );
        })}
      </div>
    </section>
  );
}

function stillUpcoming(event: CalendarEvent, now: Date, timeZone: string): boolean {
  if (event.allDay) {
    // Google entrega el fin como fecha exclusiva: el evento dura hasta el día anterior.
    const endDate = event.end?.slice(0, 10) || nextDate(event.start.slice(0, 10));
    return dayKey(now, timeZone) < endDate;
  }
  return new Date(event.end).getTime() > now.getTime();
}

function startMs(event: CalendarEvent): number {
  if (event.allDay) return new Date(`${event.start.slice(0, 10)}T00:00:00Z`).getTime();
  return new Date(event.start).getTime();
}

function nextDate(isoDate: string): string {
  const [year, month, day] = isoDate.split("-").map(Number);
  return new Date(Date.UTC(year ?? 1970, (month ?? 1) - 1, (day ?? 1) + 1)).toISOString().slice(0, 10);
}

function dayKey(date: Date, timeZone: string): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone, year: "numeric", month: "2-digit", day: "2-digit" }).format(date);
}

function shortDate(event: CalendarEvent, timeZone: string): string {
  const date = event.allDay ? new Date(`${event.start.slice(0, 10)}T12:00:00Z`) : new Date(event.start);
  return new Intl.DateTimeFormat("es-ES", { timeZone, weekday: "short", day: "numeric", month: "short" }).format(date);
}

function formatTime(now: Date, timeZone: string): string {
  return new Intl.DateTimeFormat("es-ES", { timeZone, hour: "2-digit", minute: "2-digit", hour12: false }).format(now);
}
