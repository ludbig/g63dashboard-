import type { CalendarEvent } from "@home/shared";
import { useMinuteClock } from "../useMinuteClock";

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
  const todayEvents = events.filter((event) => dayKey(new Date(event.start), timeZone) === today).slice(0, 3);
  const tomorrowEvents = events.filter((event) => dayKey(new Date(event.start), timeZone) === tomorrow).slice(0, 2);
  return (
    <section className={embedded ? "agenda-card embedded" : "card agenda-card"}>
      <AgendaGroup label="Hoy" events={todayEvents} timeZone={timeZone} empty="Nada más hoy" />
      <AgendaGroup label="Mañana" events={tomorrowEvents} timeZone={timeZone} empty="Nada mañana" />
    </section>
  );
}

function AgendaGroup({
  label,
  events,
  timeZone,
  empty,
}: {
  label: string;
  events: CalendarEvent[];
  timeZone: string;
  empty: string;
}) {
  return (
    <div className="agenda-group">
      <div className="agenda-label">{label}</div>
      {events.length === 0 && <div className="muted">{empty}</div>}
      {events.map((event) => (
        <div key={event.id} className="agenda-line">
          <span>{event.allDay ? "Todo el día" : formatTime(new Date(event.start), timeZone)}</span>
          <span>{event.title}</span>
        </div>
      ))}
    </div>
  );
}

function dayKey(date: Date, timeZone: string): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone, year: "numeric", month: "2-digit", day: "2-digit" }).format(date);
}

function formatTime(now: Date, timeZone: string): string {
  return new Intl.DateTimeFormat("es-ES", { timeZone, hour: "2-digit", minute: "2-digit", hour12: false }).format(now);
}
