import type { CalendarEvent } from "@home/shared";
import { useMinuteClock } from "../useMinuteClock";

// Los próximos eventos (en curso incluidos) en una línea por evento: badge rojo de fecha
// (Hoy/Mañana/fecha corta), hora atenuada y título con elipsis. Reutilizado por Inicio y Agenda.
export function AgendaRows({
  events,
  timeZone,
  limit = 5,
  now = new Date(),
}: {
  events: CalendarEvent[];
  timeZone: string;
  limit?: number;
  now?: Date;
}) {
  const today = dayKey(now, timeZone);
  const tomorrow = dayKey(new Date(now.getTime() + 86_400_000), timeZone);
  const upcoming = events
    .filter((event) => new Date(endOf(event, timeZone)) > now)
    .sort((a, b) => new Date(a.start).getTime() - new Date(b.start).getTime())
    .slice(0, limit);
  if (upcoming.length === 0) return <div className="muted">Nada en la agenda</div>;
  return (
    <>
      {upcoming.map((event) => {
        const key = dayKey(new Date(event.start), timeZone);
        const label = key === today ? "Hoy" : key === tomorrow ? "Mañana" : shortDate(new Date(event.start), timeZone);
        return (
          <div key={event.id} className="agenda-line">
            <span className="agenda-badge">{label}</span>
            <span className="agenda-time">{event.allDay ? "todo el día" : formatTime(new Date(event.start), timeZone)}</span>
            <span className="agenda-title">{event.title}</span>
          </div>
        );
      })}
    </>
  );
}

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
  return (
    <section className={embedded ? "agenda-card embedded" : "card agenda-card"}>
      <div className="agenda-group">
        <div className="agenda-label">Próximos</div>
        <AgendaRows events={events} timeZone={timeZone} limit={5} now={now} />
      </div>
    </section>
  );
}

function endOf(event: CalendarEvent, timeZone: string): string {
  if (event.allDay) {
    // las todo-el-día cuentan hasta el final de su día de cierre en la zona del marco
    const day = new Date(`${event.end ?? event.start}T12:00:00Z`);
    return new Date(day.getTime() + 12 * 3_600_000).toISOString();
  }
  return event.end;
}

function dayKey(date: Date, timeZone: string): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone, year: "numeric", month: "2-digit", day: "2-digit" }).format(date);
}

function shortDate(date: Date, timeZone: string): string {
  return new Intl.DateTimeFormat("es-ES", { timeZone, weekday: "short", day: "numeric", month: "short" }).format(date);
}

function formatTime(now: Date, timeZone: string): string {
  return new Intl.DateTimeFormat("es-ES", { timeZone, hour: "2-digit", minute: "2-digit", hour12: false }).format(now);
}
