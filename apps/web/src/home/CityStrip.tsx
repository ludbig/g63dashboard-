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

export function DusseldorfCard({ city, onOpen }: { city: CityWeather | undefined; onOpen: () => void }) {
  const today = city?.daily?.[0];
  const icons = (city?.hourly ?? []).filter((_, index) => index % 3 === 0).slice(0, 4);
  return (
    <button className="card dus-card" onClick={onOpen}>
      <div className="muted">{city?.name ?? "Düsseldorf"}</div>
      <div className="dus-icons">
        {(icons.length > 0 ? icons : city ? [{ condition: city.current.condition, time: "now" }] : []).map((hour) => (
          <WeatherIcon key={hour.time} condition={hour.condition} size={22} />
        ))}
      </div>
      <div className="display dus-range">
        {today ? `${today.min}°` : "—"}
        <span className="muted"> / </span>
        {today ? `${today.max}°` : "—"}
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
            <WeatherIcon condition={city.current.condition} size={32} />
            <div className="display city-temp">{city.current.temperature}°</div>
            <div className="muted city-label">{city.current.label}</div>
          </div>
        ))}
    </section>
  );
}
