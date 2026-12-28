import type { CalendarEvent, CityWeather } from "@home/shared";
import { WeatherIcon } from "./WeatherIcon";

export function TodayCard({
  now,
  timeZone,
  locale,
  city,
  events,
}: {
  now: Date;
  timeZone: string;
  locale: string;
  city: CityWeather | undefined;
  events: CalendarEvent[];
}) {
  const today = dayKey(now, timeZone);
  const tomorrow = dayKey(new Date(now.getTime() + 86_400_000), timeZone);
  const todayEvents = events.filter((event) => dayKey(new Date(event.start), timeZone) === today).slice(0, 3);
  const tomorrowEvents = events.filter((event) => dayKey(new Date(event.start), timeZone) === tomorrow).slice(0, 2);
  return (
    <section className="card today-card">
      <div className="muted">{moment(now, timeZone)}</div>
      <div className="display clock-time">{formatTime(now, timeZone)}</div>
      <div className="today-date">{formatDate(now, timeZone, locale)}</div>
      <div className="hour-strip">
        {(city?.hourly ?? []).slice(0, 6).map((hour) => (
          <div key={hour.time} className="hour-cell">
            <div className="muted">{formatTime(new Date(hour.time), timeZone)}</div>
            <WeatherIcon condition={hour.condition} size={18} />
            <div className="display">{hour.temperature}°</div>
          </div>
        ))}
      </div>
      <div className="agenda-mini">
        <AgendaGroup label="Hoy" events={todayEvents} timeZone={timeZone} empty="Nada más hoy" />
        <AgendaGroup label="Mañana" events={tomorrowEvents} timeZone={timeZone} empty="Nada mañana" />
      </div>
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
    <div>
      <div className="muted">{label}</div>
      {events.length === 0 && <div className="muted">{empty}</div>}
      {events.map((event) => (
        <div key={event.id} className="agenda-line">
          <span className="display">{event.allDay ? "Todo el día" : formatTime(new Date(event.start), timeZone)}</span>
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

function formatDate(now: Date, timeZone: string, locale: string): string {
  return new Intl.DateTimeFormat(locale, { timeZone, weekday: "long", day: "numeric", month: "long" }).format(now);
}

function moment(now: Date, timeZone: string): string {
  const hour = Number(new Intl.DateTimeFormat("en-GB", { timeZone, hour: "2-digit", hour12: false }).format(now));
  if (hour < 7) return "Noche";
  if (hour < 13) return "Mañana";
  if (hour < 20) return "Tarde";
  return "Noche";
}
