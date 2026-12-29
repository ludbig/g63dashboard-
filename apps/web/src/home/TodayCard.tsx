import { useEffect, useState } from "react";
import type { CalendarEvent, CityWeather } from "@home/shared";
import { WeatherIcon } from "./WeatherIcon";

export function TodayCard({
  timeZone,
  locale,
  city,
  events,
}: {
  timeZone: string;
  locale: string;
  city: CityWeather | undefined;
  events: CalendarEvent[];
}) {
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    const timer = window.setInterval(() => setNow(new Date()), 1000);
    return () => window.clearInterval(timer);
  }, []);
  const today = dayKey(now, timeZone);
  const tomorrow = dayKey(new Date(now.getTime() + 86_400_000), timeZone);
  const todayEvents = events.filter((event) => dayKey(new Date(event.start), timeZone) === today).slice(0, 3);
  const tomorrowEvents = events.filter((event) => dayKey(new Date(event.start), timeZone) === tomorrow).slice(0, 2);
  return (
    <section className="card today-card">
      <div>
        <div className="display clock-time">{formatTime(now, timeZone)}</div>
        <div className="today-date">{formatDate(now, timeZone, locale)}</div>
      </div>
      <div className="hour-strip">
        {(city?.hourly ?? []).slice(0, 6).map((hour) => (
          <div key={hour.time} className="hour-cell">
            <div className="muted">{hourLabel(hour.time, timeZone)}</div>
            <WeatherIcon condition={hour.condition} size={22} />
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

function hourLabel(iso: string, timeZone: string): string {
  return new Intl.DateTimeFormat("es-ES", { timeZone, hour: "2-digit", hour12: false }).format(new Date(iso));
}

function formatDate(now: Date, timeZone: string, locale: string): string {
  return new Intl.DateTimeFormat(locale, { timeZone, weekday: "long", day: "numeric", month: "long" }).format(now);
}

