import type { CityWeather, RainWindow, WeatherCondition, WeatherSnapshot } from "@home/shared";
import { useMinuteClock } from "../useMinuteClock";
import { WeatherIcon } from "./WeatherIcon";

// Pestaña Clima rediseñada (mockup 2026-12-30): Düsseldorf protagonista a la izquierda
// (ahora + indicadores + alerta de lluvia + horas + previsión diaria) y las demás ciudades
// como tarjetas simples en la columna derecha. Sin transporte: Wehrhahn vive en su pestaña.

interface LineIconProps {
  size?: number;
}

function PinIcon({ size = 16 }: LineIconProps) {
  return (
    <svg className="wx-line-icon" width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
      <path d="M12 21.5S5 15.6 5 10a7 7 0 0 1 14 0c0 5.6-7 11.5-7 11.5Z" />
      <circle cx="12" cy="10" r="2.6" />
    </svg>
  );
}

function ThermoIcon({ size = 20 }: LineIconProps) {
  return (
    <svg className="wx-line-icon" width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
      <path d="M10.7 14.3V5a2.3 2.3 0 0 1 4.6 0v9.3a4.3 4.3 0 1 1-4.6 0Z" />
    </svg>
  );
}

function WindIcon({ size = 20 }: LineIconProps) {
  return (
    <svg className="wx-line-icon" width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
      <path d="M3 8.5h10.5a2.75 2.75 0 1 0-2.7-3.3M3 12.5h15a2.75 2.75 0 1 1-2.6 3.5M3 16.5h6.5a2.4 2.4 0 1 1-2.3 3" />
    </svg>
  );
}

function DropIcon({ size = 20 }: LineIconProps) {
  return (
    <svg className="wx-line-icon" width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
      <path d="M12 21.5a6.8 6.8 0 0 0 6.8-6.8c0-2-.9-3.9-2.7-5.7-1.7-1.7-3.1-3.8-3.6-6.2-.5 2.4-1.9 4.5-3.6 6.2-1.8 1.8-2.7 3.7-2.7 5.7A6.8 6.8 0 0 0 12 21.5Z" />
    </svg>
  );
}

function CloudRainIcon({ size = 26 }: LineIconProps) {
  return (
    <svg className="wx-line-icon" width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
      <path d="M7 15h10a4 4 0 0 0 .3-8 5.5 5.5 0 0 0-10.5 1.6A3.4 3.4 0 0 0 7 15Z" />
      <path d="M8.5 18l-1 3M12.5 18l-1 3M16.5 18l-1 3" />
    </svg>
  );
}

export function WeatherTab({
  weather,
  timeZone,
  locale,
}: {
  weather: WeatherSnapshot;
  timeZone: string;
  locale: string;
}) {
  const now = useMinuteClock();
  const primary = weather.cities.find((city) => city.primary);
  const others = weather.cities.filter((city) => city.id !== primary?.id);
  return (
    <div className="wx-grid">
      {primary ? (
        <PrimaryCity city={primary} now={now} timeZone={timeZone} locale={locale} updatedAt={weather.updatedAt} />
      ) : (
        <section className="card wx-main">
          <div className="muted">Sin datos meteorológicos todavía.</div>
        </section>
      )}
      <aside className="wx-side">
        {others.map((city) => (
          <SecondaryCity key={city.id} city={city} locale={locale} />
        ))}
      </aside>
    </div>
  );
}

function PrimaryCity({
  city,
  now,
  timeZone,
  locale,
  updatedAt,
}: {
  city: CityWeather;
  now: Date;
  timeZone: string;
  locale: string;
  updatedAt: string;
}) {
  const current = city.current;
  const nextRun = (city.rainRuns ?? [])[0];
  const cells = buildHourCells(city, now, timeZone);
  const days = city.daily ?? [];
  // Foto de cielo según la condición actual (assets en apps/web/public, licencias Pexels).
  const heroClass = current.condition === "clear" || current.condition === "partly" ? "hero-clear" : "hero-storm";
  return (
    <section className="card wx-main">
      <div className={`wx-hero ${heroClass}`}>
        <div className="wx-head">
          <div className="wx-head-text">
            <div className="wx-city-name">
              <PinIcon size={18} />
              <span>{city.name}</span>
            </div>
            <div className="muted wx-dates">
              {formatLongDate(now, timeZone, locale)} · {formatClock(now, timeZone)}
            </div>
            {updatedAt && <div className="muted wx-updated">Actualizado {formatClock(new Date(updatedAt), timeZone)}</div>}
          </div>
          <RainAlert run={nextRun} now={now} timeZone={timeZone} />
        </div>
        <div className="wx-now">
          <div className="display wx-temp">{formatTemp(current.temperature, locale)}°</div>
          <div className="wx-now-icon">
            <WeatherIcon condition={current.condition} size={56} />
            <div className="wx-now-label">{current.label}</div>
          </div>
        </div>
      </div>
      <div className="wx-body">
      <div className="wx-metrics">
        {current.feelsLike !== undefined && (
          <Metric icon={<ThermoIcon />} label="Sensación" value={`${formatTemp(current.feelsLike, locale)}°`} />
        )}
        {current.windKmh !== undefined && <Metric icon={<WindIcon />} label="Viento" value={`${formatTemp(current.windKmh, locale)} km/h`} />}
        {current.humidity !== undefined && <Metric icon={<DropIcon />} label="Humedad" value={`${current.humidity}%`} />}
      </div>
      <div className="wx-section-title">Próximas horas</div>
      <div className="wx-hours" aria-label="Próximas horas">
        {cells.map((cell, index) => {
          const wet = cell.wet;
          const prevWet = index > 0 && cells[index - 1]!.wet;
          const nextWet = index < cells.length - 1 && cells[index + 1]!.wet;
          const classes = ["wx-hour-cell"];
          if (cell.now) classes.push("is-now");
          if (wet) classes.push("wet");
          if (wet && !prevWet) classes.push("wet-start");
          if (wet && !nextWet) classes.push("wet-end");
          return (
            <div key={cell.key} className={classes.join(" ")}>
              <div className="muted">{cell.now ? "Ahora" : cell.hour}</div>
              <WeatherIcon condition={cell.condition} size={20} />
              <div className="wx-hour-temp">{formatTemp(cell.temperature, locale)}°</div>
            </div>
          );
        })}
      </div>
      {days.length > 0 && (
        <>
          <div className="wx-section-title">Previsión diaria</div>
          <div className="wx-days" aria-label="Previsión diaria">
            {days.map((day) => (
              <div key={day.date} className="wx-day-cell">
                <div className="wx-day-name">{dayName(day.date, now, timeZone, locale)}</div>
                <WeatherIcon condition={day.condition} size={20} />
                <div className="wx-day-temps">
                  <span className="wx-day-max">{Math.round(day.max)}°</span>
                  <span className="muted"> / {Math.round(day.min)}°</span>
                </div>
                <div className="muted wx-day-pop">
                  <DropIcon size={12} />
                  {day.precipProb}%
                </div>
              </div>
            ))}
          </div>
        </>
      )}
      </div>
    </section>
  );
}

interface HourCell {
  key: string;
  now: boolean;
  hour: string;
  temperature: number;
  condition: WeatherCondition;
  wet: boolean;
}

// Primera celda = momento actual (datos de ahora); luego las ranuras de previsión pendientes.
// OWM free tier entrega ranuras de 3 h: se muestran tal cual, sin interpolar horas falsas.
function buildHourCells(city: CityWeather, now: Date, timeZone: string): HourCell[] {
  const upcoming = (city.hourly ?? [])
    .filter((hour) => new Date(hour.time).getTime() > now.getTime() - 30 * 60_000)
    .slice(0, 8);
  const cells: HourCell[] = [
    {
      key: "now",
      now: true,
      hour: "",
      temperature: city.current.temperature,
      condition: city.current.condition,
      wet: isWet(city.current.condition, 0),
    },
    ...upcoming.map((hour) => ({
      key: hour.time,
      now: false,
      hour: formatClock(new Date(hour.time), timeZone),
      temperature: hour.temperature,
      condition: hour.condition,
      wet: isWet(hour.condition, hour.precipMm),
    })),
  ];
  return cells;
}

function isWet(condition: string, precipMm: number): boolean {
  return precipMm > 0 || condition === "rain" || condition === "storm" || condition === "snow";
}

function RainAlert({ run, now, timeZone }: { run: RainWindow | undefined; now: Date; timeZone: string }) {
  if (!run) {
    return (
      <div className="wx-alert wx-alert-none">
        <CloudRainIcon size={22} />
        <div>
          <div className="wx-alert-title">Sin precipitación prevista</div>
          <div className="wx-alert-sub muted">Próximos días secos según la previsión horaria</div>
        </div>
      </div>
    );
  }
  const startsPast = new Date(run.start).getTime() <= now.getTime();
  const start = new Date(run.start);
  const end = new Date(run.end);
  const startKey = dayKey(start, timeZone);
  const endKey = dayKey(end, timeZone);
  // Una ventana que cruza la medianoche se lee fatal con solo la hora: se añade el día de cierre.
  const endSuffix = endKey !== startKey ? ` del ${weekdayShort(end, now, timeZone)}` : "";
  const range = startsPast
    ? `Desde ahora hasta las ${formatClock(end, timeZone)}${endSuffix}`
    : `Entre las ${formatClock(start, timeZone)} y las ${formatClock(end, timeZone)}${endSuffix}`;
  return (
    <div className="wx-alert wx-alert-wet">
      <CloudRainIcon />
      <div>
        <div className="wx-alert-title">{run.kind === "snow" ? "Nieve prevista" : "Lluvia prevista"}</div>
        <div className="wx-alert-sub">{range}</div>
      </div>
    </div>
  );
}

function Metric({ icon, label, value }: { icon: React.ReactNode; label: string; value: string }) {
  return (
    <div className="wx-metric">
      <span className="wx-metric-icon">{icon}</span>
      <div>
        <div className="muted wx-metric-label">{label}</div>
        <div className="wx-metric-value">{value}</div>
      </div>
    </div>
  );
}

function SecondaryCity({ city, locale }: { city: CityWeather; locale: string }) {
  return (
    <section className="card wx-city">
      <div className="wx-city-name">
        <PinIcon size={15} />
        <span>{city.name}</span>
      </div>
      <div className="display wx-city-temp">{formatTemp(city.current.temperature, locale)}°</div>
      <div className="wx-city-cond">
        <WeatherIcon condition={city.current.condition} size={20} />
        <span>{city.current.label}</span>
      </div>
    </section>
  );
}

const numberCache = new Map<string, Intl.NumberFormat>();

function formatTemp(value: number, locale: string): string {
  let fmt = numberCache.get(locale);
  if (!fmt) {
    fmt = new Intl.NumberFormat(locale, { minimumFractionDigits: 1, maximumFractionDigits: 1 });
    numberCache.set(locale, fmt);
  }
  return fmt.format(value);
}

function formatClock(date: Date, timeZone: string): string {
  return new Intl.DateTimeFormat("es-ES", { timeZone, hour: "2-digit", minute: "2-digit", hour12: false }).format(date);
}

function formatLongDate(date: Date, timeZone: string, locale: string): string {
  const text = new Intl.DateTimeFormat(locale, { timeZone, weekday: "long", day: "numeric", month: "long" }).format(date);
  return text.charAt(0).toUpperCase() + text.slice(1);
}

function weekdayShort(date: Date, now: Date, timeZone: string): string {
  const key = dayKey(date, timeZone);
  if (key === dayKey(now, timeZone)) return "hoy";
  if (key === dayKey(new Date(now.getTime() + 86_400_000), timeZone)) return "mañana";
  return new Intl.DateTimeFormat("es-ES", { weekday: "short", timeZone }).format(date).replace(".", "");
}

function dayName(date: string, now: Date, timeZone: string, locale: string): string {
  const today = dayKey(now, timeZone);
  const tomorrow = dayKey(new Date(now.getTime() + 86_400_000), timeZone);
  if (date === today) return "Hoy";
  if (date === tomorrow) return "Mañana";
  const text = new Intl.DateTimeFormat(locale, { weekday: "short", timeZone }).format(new Date(`${date}T12:00:00Z`));
  return text.charAt(0).toUpperCase() + text.slice(1).replace(".", "");
}

function dayKey(date: Date, timeZone: string): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone, year: "numeric", month: "2-digit", day: "2-digit" }).format(date);
}
