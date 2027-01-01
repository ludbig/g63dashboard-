import type { CalendarEvent, CityWeather } from "@home/shared";
import { useMinuteClock } from "../useMinuteClock";
import { AgendaCard } from "./AgendaCard";
import { WeatherIcon } from "./WeatherIcon";

export function TodayCard({
  timeZone,
  locale,
  city,
  events,
  onOpenForecast,
}: {
  timeZone: string;
  locale: string;
  city: CityWeather | undefined;
  events: CalendarEvent[];
  onOpenForecast: () => void;
}) {
  const now = useMinuteClock();
  const hours = city?.hourly ?? [];
  const today = todayKey(now, timeZone);
  const days = (city?.daily ?? []).filter((day) => day.date !== today).slice(0, 3);

  return (
    <section className="card today-card">
      <div className="today-clock">
        <div className="display clock-time">{formatTime(now, timeZone)}</div>
        <div className="today-date">{formatDate(now, timeZone, locale)}</div>
      </div>
      <button
        className="duss-now"
        onClick={onOpenForecast}
        aria-label={city ? dussLabel(city) : "Clima de Düsseldorf"}
      >
        <div>
          <div className="duss-code">DUSS</div>
          <div className="duss-readout">
            <div className="display duss-temp">
            {city ? <>{Math.trunc(city.current.temperature)}<span className="duss-dec">.{Math.abs(Math.round((city.current.temperature % 1) * 10))}°</span></> : "—"}
          </div>
            {city && (
              <div className="duss-meta">
                {city.current.feelsLike !== undefined && <div>Sens. {city.current.feelsLike}°</div>}
                {city.current.windKmh !== undefined && <div>Viento {city.current.windKmh} km/h</div>}
              </div>
            )}
          </div>
        </div>
        {city && <WeatherIcon condition={city.current.condition} size={42} />}
      </button>
      <div className="hour-strip" aria-label="Próximas horas">
        {hours.map((hour) => (
          <div key={hour.time} className="hour-cell">
            <div className="muted">{hourLabel(hour.time, timeZone)}</div>
            <WeatherIcon condition={hour.condition} size={18} />
            <div>{hour.temperature}°</div>
          </div>
        ))}
      </div>
      <div className="day-strip" aria-label="Próximos días">
        {days.map((day) => (
          <div key={day.date} className="day-cell">
            <div className="muted">{weekday(day.date, timeZone)}</div>
            <WeatherIcon condition={day.condition} size={16} />
            <div>{day.max}°</div>
          </div>
        ))}
      </div>
      <AgendaCard events={events} timeZone={timeZone} embedded />
    </section>
  );
}

function formatTime(now: Date, timeZone: string): string {
  return new Intl.DateTimeFormat("es-ES", { timeZone, hour: "2-digit", minute: "2-digit", hour12: false }).format(now);
}

function hourLabel(iso: string, timeZone: string): string {
  return new Intl.DateTimeFormat("es-ES", { timeZone, hour: "2-digit", hour12: false }).format(new Date(iso));
}

function todayKey(now: Date, timeZone: string): string {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(now);
}

function weekday(date: string, timeZone: string): string {
  return new Intl.DateTimeFormat("es-ES", { weekday: "short", timeZone })
    .format(new Date(`${date}T12:00:00Z`))
    .replace(".", "")
    .toUpperCase();
}

function dussLabel(city: CityWeather): string {
  const feels =
    city.current.feelsLike !== undefined
      ? `, sensación ${city.current.feelsLike} ${city.current.feelsLike === 1 ? "grado" : "grados"}`
      : "";
  const wind = city.current.windKmh !== undefined ? `, viento ${city.current.windKmh} kilómetros por hora` : "";
  const tempUnit = city.current.temperature === 1 ? "grado" : "grados";
  return `Düsseldorf, ${city.current.temperature} ${tempUnit}${feels}${wind}`;
}

function formatDate(now: Date, timeZone: string, locale: string): string {
  const weekday = new Intl.DateTimeFormat(locale, { timeZone, weekday: "long" }).format(now);
  const day = new Intl.DateTimeFormat(locale, { timeZone, day: "numeric" }).format(now);
  const month = new Intl.DateTimeFormat(locale, { timeZone, month: "long" }).format(now);
  return `${weekday}, ${day} de ${month}`;
}
