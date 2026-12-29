import type { CityWeather } from "@home/shared";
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
  onOpenForecast,
}: {
  timeZone: string;
  locale: string;
  city: CityWeather | undefined;
  cities: CityWeather[];
  onOpenForecast: () => void;
}) {
  const now = useMinuteClock();
  const hours = city?.hourly ?? [];
  const others = [...cities]
    .filter((item) => !item.primary)
    .sort((a, b) => cityOrder(a.id) - cityOrder(b.id));

  return (
    <section className="card today-card">
      <div className="today-clock">
        <div className="display clock-time">{formatTime(now, timeZone)}</div>
        <div className="today-date">{formatDate(now, timeZone, locale)}</div>
      </div>
      <button className="duss-now" onClick={onOpenForecast}>
        <div>
          <div className="duss-code">DUSS</div>
          <div className="display duss-temp">{city ? `${city.current.temperature}°` : "—"}</div>
        </div>
        {city && <WeatherIcon condition={city.current.condition} size={36} />}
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
      <div className="other-cities" aria-label="Otras ciudades">
        {others.map((item) => (
          <div key={item.id} className="other-city">
            <div className="city-code">{INITIALS[item.id] ?? item.name.slice(0, 3).toUpperCase()}</div>
            <WeatherIcon condition={item.current.condition} size={18} />
            <div className="display">{item.current.temperature}°</div>
          </div>
        ))}
      </div>
    </section>
  );
}

function cityOrder(id: string): number {
  const index = CITY_ORDER.indexOf(id);
  return index === -1 ? CITY_ORDER.length : index;
}

function formatTime(now: Date, timeZone: string): string {
  return new Intl.DateTimeFormat("es-ES", { timeZone, hour: "2-digit", minute: "2-digit", hour12: false }).format(now);
}

function hourLabel(iso: string, timeZone: string): string {
  return new Intl.DateTimeFormat("es-ES", { timeZone, hour: "2-digit", hour12: false }).format(new Date(iso));
}

function formatDate(now: Date, timeZone: string, locale: string): string {
  const weekday = new Intl.DateTimeFormat(locale, { timeZone, weekday: "long" }).format(now);
  const day = new Intl.DateTimeFormat(locale, { timeZone, day: "numeric" }).format(now);
  const month = new Intl.DateTimeFormat(locale, { timeZone, month: "long" }).format(now);
  return `${weekday}, ${day} ${month}`;
}
