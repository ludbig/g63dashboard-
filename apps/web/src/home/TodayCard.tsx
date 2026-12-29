import type { CalendarEvent, CityWeather } from "@home/shared";
import { useMinuteClock } from "../useMinuteClock";
import { WeatherIcon } from "./WeatherIcon";

const INITIALS: Record<string, string> = {
  miggiano: "MIG",
  barcelona: "BCN",
  chascomus: "CHA",
};

const CITY_ORDER = ["miggiano", "barcelona", "chascomus"];

export function TodayCard({
  timeZone,
  locale,
  city,
  cities,
  events,
  onOpenForecast,
}: {
  timeZone: string;
  locale: string;
  city: CityWeather | undefined;
  cities: CityWeather[];
  events: CalendarEvent[];
  onOpenForecast: () => void;
}) {
  const now = useMinuteClock();
  const today = dayKey(now, timeZone);
  const tomorrow = dayKey(new Date(now.getTime() + 86_400_000), timeZone);
  const todayEvents = events.filter((event) => dayKey(new Date(event.start), timeZone) === today).slice(0, 3);
  const tomorrowEvents = events.filter((event) => dayKey(new Date(event.start), timeZone) === tomorrow).slice(0, 2);
  const hours = city?.hourly ?? [];
  const days = city?.daily?.slice(0, 7) ?? [];
  const others = [...cities]
    .filter((item) => !item.primary)
    .sort((a, b) => cityOrder(a.id) - cityOrder(b.id));

  return (
    <section className="card today-card">
      <div>
        <div className="display clock-time">{formatTime(now, timeZone)}</div>
        <div className="today-date">{formatDate(now, timeZone, locale)}</div>
      </div>
      <div className="today-weather">
        <button className="today-now" onClick={onOpenForecast}>
          {city && <WeatherIcon condition={city.current.condition} size={28} />}
          <div className="display today-temp">{city ? `${city.current.temperature}°` : "—"}</div>
          <div className="muted today-place">{city?.current.label ?? city?.name ?? "Düsseldorf"}</div>
        </button>
        <div className="hour-strip" aria-label="Próximas horas">
          {hours.map((hour) => (
            <div key={hour.time} className="hour-cell">
              <div className="muted">{hourLabel(hour.time, timeZone)}</div>
              <WeatherIcon condition={hour.condition} size={18} />
              <div className="display">{hour.temperature}°</div>
            </div>
          ))}
        </div>
        <div className="day-strip" aria-label="Próximos días">
          {days.map((day) => (
            <div key={day.date} className="day-cell">
              <div className="muted">{weekday(day.date, timeZone)}</div>
              <WeatherIcon condition={day.condition} size={18} />
              <div className="display day-range">
                {day.min}°<span className="muted">{day.max}°</span>
              </div>
            </div>
          ))}
        </div>
        <div className="other-cities" aria-label="Otras ciudades">
          {others.map((item) => (
            <div key={item.id} className="other-city">
              <div className="display city-code">{INITIALS[item.id] ?? item.name.slice(0, 3).toUpperCase()}</div>
              <WeatherIcon condition={item.current.condition} size={16} />
              <div className="display">{item.current.temperature}°</div>
            </div>
          ))}
        </div>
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

function cityOrder(id: string): number {
  const index = CITY_ORDER.indexOf(id);
  return index === -1 ? CITY_ORDER.length : index;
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

function weekday(date: string, timeZone: string): string {
  return new Intl.DateTimeFormat("es-ES", { weekday: "short", timeZone })
    .format(new Date(`${date}T12:00:00Z`))
    .replace(".", "");
}
