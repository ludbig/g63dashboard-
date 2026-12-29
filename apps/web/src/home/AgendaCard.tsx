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
      {upcoming.map((event, index) => {
        const start = new Date(event.allDay ? `${event.start.slice(0, 10)}T12:00:00Z` : event.start);
        const key = dayKey(start, timeZone);
        const when = event.allDay
          ? "Todo el día"
          : new Intl.DateTimeFormat("es-ES", { timeZone, hour: "2-digit", minute: "2-digit", hour12: false }).format(start);
        const month = key === today ? "HOY" : key === tomorrow ? "MAÑANA" : new Intl.DateTimeFormat("es-ES", { timeZone, month: "short" }).format(start).replace(".", "").toUpperCase();
        return (
          <div key={event.id} className="agenda-line">
            <div className={index === 0 ? "agenda-chip next" : "agenda-chip"}>
              <span className="agenda-chip-day">{String(start.getDate()).padStart(2, "0")}</span>
              <span className="agenda-chip-month">{month}</span>
            </div>
            <div className="agenda-info">
              <div className="agenda-title">{event.title}</div>
              <div className="agenda-time">{when}</div>
            </div>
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
        <div className="agenda-label">Próximos eventos</div>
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
