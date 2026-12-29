import type { CityWeather } from "@home/shared";
import { WeatherIcon } from "./WeatherIcon";

const INITIALS: Record<string, string> = {
  miggiano: "MIG",
  barcelona: "BCN",
  chascomus: "CHA",
};

const ORDER = ["miggiano", "barcelona", "chascomus"];

function order(id: string): number {
  const index = ORDER.indexOf(id);
  return index === -1 ? ORDER.length : index;
}

export function DusseldorfCard({
  city,
  timeZone,
  onOpen,
}: {
  city: CityWeather | undefined;
  timeZone: string;
  onOpen: () => void;
}) {
  const days = city?.daily?.slice(0, 7) ?? [];
  return (
    <button className="card dus-card" onClick={onOpen}>
      <div className="dus-head">
        <div className="muted">{city?.name ?? "Düsseldorf"}</div>
        <div className="display dus-now">{city ? `${city.current.temperature}°` : "—"}</div>
      </div>
      <div className="dus-week">
        {days.map((day) => (
          <div key={day.date} className="dus-day">
            <div className="muted">{weekday(day.date, timeZone)}</div>
            <WeatherIcon condition={day.condition} size={22} />
            <div className="display">
              {day.min}° <span className="muted">{day.max}°</span>
            </div>
          </div>
        ))}
      </div>
    </button>
  );
}

export function CityStrip({ cities }: { cities: CityWeather[] }) {
  return (
    <section className="card city-strip">
      {[...cities]
        .filter((city) => !city.primary)
        .sort((a, b) => order(a.id) - order(b.id))
        .map((city) => (
          <div key={city.id} className="city-col">
            <div className="display city-code">{INITIALS[city.id] ?? city.name.slice(0, 3).toUpperCase()}</div>
            <div className="city-now">
              <WeatherIcon condition={city.current.condition} size={18} />
              <span className="display city-temp">{city.current.temperature}°</span>
            </div>
          </div>
        ))}
    </section>
  );
}

function weekday(date: string, timeZone: string): string {
  return new Intl.DateTimeFormat("es-ES", { weekday: "short", timeZone })
    .format(new Date(`${date}T12:00:00Z`))
    .replace(".", "");
}
