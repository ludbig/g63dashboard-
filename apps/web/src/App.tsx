import { useEffect, useMemo, useState, type CSSProperties } from "react";
import { countdownParts, type CityWeather, type DashboardSnapshot } from "@home/shared";
import { getSkin, skinStyle, skins } from "@home/skins";
import { api, type PublicConfig } from "./api";
import { TransitPanel } from "./transit/TransitPanel";
import { liveMinutes } from "./transit/time";

type Screen = "home" | "house" | "weather" | "agenda" | "photos";

const SCREENS: { id: Screen; label: string }[] = [
  { id: "home", label: "Inicio" },
  { id: "house", label: "Casa" },
  { id: "weather", label: "Clima" },
  { id: "agenda", label: "Agenda" },
  { id: "photos", label: "Fotos" },
];

export function App() {
  if (window.location.pathname.startsWith("/m/todos")) return <MobileTodos />;
  return <Kiosk />;
}

function Kiosk() {
  const [config, setConfig] = useState<PublicConfig | null>(null);
  const [snap, setSnap] = useState<DashboardSnapshot | null>(null);
  const [screen, setScreen] = useState<Screen>("home");
  const [skinsOpen, setSkinsOpen] = useState(false);
  const [forecastOpen, setForecastOpen] = useState(false);
  const [photoFull, setPhotoFull] = useState(false);
  const [transitOpen, setTransitOpen] = useState(false);
  const [now, setNow] = useState(() => new Date());
  const kiosk = new URLSearchParams(window.location.search).get("kiosk") === "1";

  useEffect(() => {
    void api.config().then(setConfig);
    void api.snapshot().then(setSnap);
    const source = new EventSource("/api/stream");
    source.addEventListener("snapshot", (event) => {
      setSnap(JSON.parse((event as MessageEvent).data) as DashboardSnapshot);
    });
    const clock = window.setInterval(() => setNow(new Date()), 1000);
    const poll = window.setInterval(() => {
      void api.snapshot().then(setSnap);
    }, 30_000);
    return () => {
      source.close();
      window.clearInterval(clock);
      window.clearInterval(poll);
    };
  }, []);

  useEffect(() => {
    if (!config) return;
    let timer = window.setTimeout(() => setScreen("home"), config.idleReturnSeconds * 1000);
    const bump = () => {
      window.clearTimeout(timer);
      timer = window.setTimeout(() => setScreen("home"), config.idleReturnSeconds * 1000);
    };
    window.addEventListener("pointerdown", bump);
    return () => {
      window.clearTimeout(timer);
      window.removeEventListener("pointerdown", bump);
    };
  }, [config, screen]);

  const skin = getSkin(snap?.settings.skin ?? "nothing-os");
  const style = skinStyle(skin.tokens) as CSSProperties;
  const night = config ? nightOpacity(now, config) : 0;

  if (!snap || !config) {
    return (
      <div className="stage">
        <div className="frame" style={style}>
          <div className="screen">Cargando</div>
        </div>
      </div>
    );
  }

  return (
    <div className={kiosk ? "stage kiosk" : "stage"}>
      <div className="frame" style={style}>
        <div className="dash">
          <div className="screen">
            {screen === "home" && !transitOpen && (
              <Home
                snap={snap}
                config={config}
                now={now}
                onOpenForecast={() => {
                  setScreen("weather");
                  setForecastOpen(true);
                }}
                onOpenTransit={() => setTransitOpen(true)}
              />
            )}
            {screen === "house" && !transitOpen && <House snap={snap} onChange={setSnap} />}
            {screen === "weather" && !transitOpen && (
              <Weather
                snap={snap}
                timeZone={config.timezone}
                forecastOpen={forecastOpen}
                onForecast={setForecastOpen}
                onOpenTransit={() => setTransitOpen(true)}
              />
            )}
            {transitOpen && (
              <TransitPanel
                board={snap.departures}
                now={now}
                timeZone={config.timezone}
                onClose={() => setTransitOpen(false)}
                onBoard={(board) => setSnap((current) => (current ? { ...current, departures: board } : current))}
              />
            )}
            {screen === "agenda" && !transitOpen && <Agenda snap={snap} config={config} />}
            {screen === "photos" && !transitOpen && (
              <Photos snap={snap} full={photoFull} onFull={setPhotoFull} />
            )}
          </div>
          <nav className="nav">
            {SCREENS.map((item) => (
              <button
                key={item.id}
                className={screen === item.id ? "active" : ""}
                onClick={() => {
                  setScreen(item.id);
                  setForecastOpen(false);
                  setPhotoFull(false);
                  setTransitOpen(false);
                }}
              >
                <span>{item.label}</span>
              </button>
            ))}
            <button onClick={() => setSkinsOpen((open) => !open)}>Skin</button>
          </nav>
        </div>
        {skinsOpen && (
          <div className="skin-sheet">
            {skins.map((item) => (
              <button
                key={item.id}
                className={item.id === skin.id ? "chip active" : "chip"}
                onClick={() => {
                  void api.setSkin(item.id).then(() => api.snapshot().then(setSnap));
                  setSkinsOpen(false);
                }}
              >
                {item.name}
              </button>
            ))}
          </div>
        )}
        {night > 0 && <div className="night" style={{ opacity: night }} />}
      </div>
    </div>
  );
}

function Home({
  snap,
  config,
  now,
  onOpenForecast,
  onOpenTransit,
}: {
  snap: DashboardSnapshot;
  config: PublicConfig;
  now: Date;
  onOpenForecast: () => void;
  onOpenTransit: () => void;
}) {
  const primary = snap.weather.cities.find((city) => city.primary) ?? snap.weather.cities[0];
  const next = snap.calendar.events[0];
  const journey = snap.departures.journeys[0];
  const departure = snap.departures.departures[0];
  const nextRide = journey?.legs.find((leg) => !leg.walk);
  const parts = countdownParts(config.wedding.date, now, config.timezone);
  return (
    <div className="home">
      <section className="card clock-card">
        <div className="muted">{dayMoment(now, config.timezone)}</div>
        <div className="display clock-time">{formatTime(now, config.timezone)}</div>
        <div>{formatDate(now, config.timezone, config.locale)}</div>
      </section>
      <section className="card wedding-card">
        <div>
          <div className="muted">Cuenta atrás</div>
          <h1 className="display" style={{ margin: "6px 0 0", fontSize: 28 }}>
            {snap.wedding.title}
          </h1>
        </div>
        <div className="display wedding-days">{parts.days}</div>
        <div>
          <div className="muted">días · 25.06.2027</div>
          <div className="display wedding-hms">
            <span>{parts.hours} h</span>
            <span>{parts.minutes} min</span>
            <span>{parts.seconds} s</span>
          </div>
          {snap.wedding.milestone && <div className="accent">{snap.wedding.milestone}</div>}
        </div>
      </section>
      <div className="side-stack">
        <button className="card" style={{ textAlign: "left", color: "inherit" }} onClick={onOpenForecast}>
          <div className="muted">{primary?.name}</div>
          <div className="display" style={{ fontSize: 48 }}>
            {primary?.current.temperature}°
          </div>
          <div>{primary?.current.label}</div>
          <div className="muted">
            Sensación {primary?.current.feelsLike}° · Viento {primary?.current.windKmh} km/h
          </div>
        </button>
        <section className="card">
          <div className="muted">Ahora suena</div>
          <div style={{ display: "flex", gap: 12, marginTop: 8 }}>
            <div className="art" />
            <div>
              <div>{snap.spotify.title}</div>
              <div className="muted">{snap.spotify.artist}</div>
            </div>
          </div>
        </section>
      </div>
      <div className="bottom-row">
        <section className="card">
          <div className="muted">Próximo evento</div>
          <div style={{ fontSize: 22, marginTop: 6 }}>{next?.title ?? "Nada en agenda"}</div>
          <div className="muted">{next ? formatEvent(next.start, config.timezone) : ""}</div>
        </section>
        <button className="card" style={{ textAlign: "left", color: "inherit" }} onClick={onOpenTransit}>
          <div className="muted">{snap.departures.preset.name}</div>
          <div className="display" style={{ fontSize: 32 }}>
            {journey && nextRide
              ? `${nextRide.line} · ${liveMinutes(journey.departureEstimated, now)} min`
              : departure
                ? `${departure.line} · ${liveMinutes(departure.estimatedAt, now)} min`
                : "Sin salidas"}
          </div>
          <div className="muted">
            {journey
              ? journey.direct
                ? `Directo · ${nextRide?.destination ?? ""}`
                : `${journey.transfers} transbordo · llega ${journey.legs.at(-1)?.to ?? ""}`
              : (departure?.destination ?? snap.departures.stopName)}
          </div>
        </button>
        <section className="card">
          <div className="muted">Otras ciudades</div>
          {snap.weather.cities
            .filter((city) => !city.primary)
            .map((city) => (
              <div key={city.id} style={{ display: "flex", justifyContent: "space-between", marginTop: 6 }}>
                <span>{city.name}</span>
                <span className="display">{city.current.temperature}°</span>
              </div>
            ))}
        </section>
      </div>
    </div>
  );
}

function House({ snap, onChange }: { snap: DashboardSnapshot; onChange: (snap: DashboardSnapshot) => void }) {
  const [filter, setFilter] = useState<"open" | "done">("open");
  const todos = snap.todos.items.filter((item) => (filter === "open" ? !item.done : item.done));
  return (
    <div className="grid-2">
      <section className="card">
        <h2 className="display" style={{ marginTop: 0 }}>
          Termostatos
        </h2>
        {snap.climate.devices.map((device) => (
          <div className="thermo" key={device.entityId}>
            <div>
              <div>{device.name}</div>
              <div className="muted">
                {device.current.toFixed(1)}° · objetivo {device.target.toFixed(1)}° ·{" "}
                <span className={device.state === "heat" ? "accent" : ""}>
                  {device.state === "heat" ? "calentando" : "en reposo"}
                </span>
              </div>
            </div>
            <div className="steps">
              <button
                className="step"
                onClick={() =>
                  void api.setClimate(device.entityId, device.target - 0.5).then(() => api.snapshot().then(onChange))
                }
              >
                −
              </button>
              <button
                className="step"
                onClick={() =>
                  void api.setClimate(device.entityId, device.target + 0.5).then(() => api.snapshot().then(onChange))
                }
              >
                +
              </button>
            </div>
          </div>
        ))}
        <h2 className="display">Compra</h2>
        <div className="list">
          {snap.shopping.items.map((item) => (
            <button
              key={item.id}
              className={item.done ? "row-btn done" : "row-btn"}
              onClick={() => void api.toggleShopping(item.id).then(() => api.snapshot().then(onChange))}
            >
              <span>{item.title}</span>
              <span>{item.done ? "Hecho" : "Pendiente"}</span>
            </button>
          ))}
        </div>
      </section>
      <section className="card">
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
          <h2 className="display" style={{ marginTop: 0 }}>
            Tareas
          </h2>
          <div style={{ display: "flex", gap: 8 }}>
            <button className={filter === "open" ? "chip active" : "chip"} onClick={() => setFilter("open")}>
              Pendientes
            </button>
            <button className={filter === "done" ? "chip active" : "chip"} onClick={() => setFilter("done")}>
              Hechas
            </button>
          </div>
        </div>
        <div className="list">
          {todos.map((item) => (
            <button
              key={item.id}
              className={item.done ? "row-btn done" : "row-btn"}
              onClick={() => void api.toggleTodo(item.id).then(() => api.snapshot().then(onChange))}
            >
              <span>{item.title}</span>
            </button>
          ))}
        </div>
        <SpotifyPanel snap={snap} onChange={onChange} />
      </section>
    </div>
  );
}

function SpotifyPanel({ snap, onChange }: { snap: DashboardSnapshot; onChange: (snap: DashboardSnapshot) => void }) {
  const progress = Math.round((snap.spotify.progressMs / snap.spotify.durationMs) * 100);
  return (
    <div style={{ marginTop: 18 }}>
      <h2 className="display">Spotify</h2>
      <div>
        {snap.spotify.title} · {snap.spotify.artist}
      </div>
      <div className="progress">
        <span style={{ width: `${progress}%` }} />
      </div>
      <div style={{ display: "flex", gap: 8, marginTop: 10 }}>
        <button className="chip" onClick={() => void api.spotifyControl("previous").then(() => api.snapshot().then(onChange))}>
          Anterior
        </button>
        <button
          className="chip"
          onClick={() =>
            void api.spotifyControl(snap.spotify.playing ? "pause" : "play").then(() => api.snapshot().then(onChange))
          }
        >
          {snap.spotify.playing ? "Pausa" : "Play"}
        </button>
        <button className="chip" onClick={() => void api.spotifyControl("next").then(() => api.snapshot().then(onChange))}>
          Siguiente
        </button>
        <button
          className="chip"
          onClick={() => void api.spotifyControl("volume", snap.spotify.volume - 5).then(() => api.snapshot().then(onChange))}
        >
          Vol −
        </button>
        <button
          className="chip"
          onClick={() => void api.spotifyControl("volume", snap.spotify.volume + 5).then(() => api.snapshot().then(onChange))}
        >
          Vol +
        </button>
      </div>
      <div style={{ display: "flex", gap: 8, marginTop: 10 }}>
        {snap.spotify.devices.map((device) => (
          <button
            key={device.id}
            className={device.active ? "chip active" : "chip"}
            onClick={() => void api.spotifyTransfer(device.id).then(() => api.snapshot().then(onChange))}
          >
            {device.name}
          </button>
        ))}
      </div>
    </div>
  );
}

function Weather({
  snap,
  timeZone,
  forecastOpen,
  onForecast,
  onOpenTransit,
}: {
  snap: DashboardSnapshot;
  timeZone: string;
  forecastOpen: boolean;
  onForecast: (open: boolean) => void;
  onOpenTransit: () => void;
}) {
  const primary = snap.weather.cities.find((city) => city.primary);
  if (forecastOpen && primary) {
    return <Forecast city={primary} timeZone={timeZone} onBack={() => onForecast(false)} />;
  }
  return (
    <div className="grid-cities">
      {snap.weather.cities.map((city) => (
        <button
          key={city.id}
          className={city.primary ? "card city-primary" : "card"}
          style={{ textAlign: "left", color: "inherit" }}
          onClick={() => {
            if (city.detail === "extended") onForecast(true);
          }}
        >
          <div className="muted">{city.name}</div>
          <div className="display" style={{ fontSize: city.primary ? 84 : 48 }}>
            {city.current.temperature}°
          </div>
          <div>{city.current.label}</div>
          {city.detail === "extended" && (
            <div className="muted" style={{ marginTop: 12 }}>
              Sensación {city.current.feelsLike}°
              <br />
              Viento {city.current.windKmh} km/h
              <br />
              Humedad {city.current.humidity}%
              <br />
              Toca para 12 horas y 7 días
            </div>
          )}
        </button>
      ))}
      <button className="card departures-card" style={{ textAlign: "left", color: "inherit" }} onClick={onOpenTransit}>
        <div className="muted">{snap.departures.stopName}</div>
        <div className="display" style={{ fontSize: 28, marginTop: 6 }}>
          {snap.departures.mode === "journeys"
            ? `${snap.departures.journeys.length} combinaciones`
            : `${snap.departures.departures.length} salidas`}
        </div>
        <div className="muted">5 a la vista, el resto con scroll</div>
      </button>
    </div>
  );
}

function Forecast({ city, timeZone, onBack }: { city: CityWeather; timeZone: string; onBack: () => void }) {
  return (
    <div style={{ height: "100%", display: "grid", gridTemplateRows: "auto 1fr", gap: 14 }}>
      <button className="chip" style={{ justifySelf: "start" }} onClick={onBack}>
        Volver
      </button>
      <section className="card">
        <div className="muted">{city.name}</div>
        <div className="display" style={{ fontSize: 72 }}>
          {city.current.temperature}°
        </div>
        <div>
          {city.current.label} · sensación {city.current.feelsLike}° · viento {city.current.windKmh} km/h
        </div>
        <div className="hours">
          {city.hourly?.map((hour) => (
            <div key={hour.time}>
              <div className="muted">{formatEvent(hour.time, timeZone)}</div>
              <div className="display">{hour.temperature}°</div>
              <div className="muted">{hour.precipProb}%</div>
            </div>
          ))}
        </div>
        <div className="days">
          {city.daily?.map((day) => (
            <div key={day.date}>
              <div className="muted">{day.date.slice(5)}</div>
              <div>{day.label}</div>
              <div className="display">
                {day.min}° / {day.max}°
              </div>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
}

function Agenda({ snap, config }: { snap: DashboardSnapshot; config: PublicConfig }) {
  const groups = useMemo(() => groupEvents(snap, config.timezone), [snap, config.timezone]);
  return (
    <div className="grid-2">
      <section className="card">
        <h2 className="display" style={{ marginTop: 0 }}>
          Calendario
        </h2>
        {groups.map((group) => (
          <div key={group.label} style={{ marginBottom: 14 }}>
            <div className="muted">{group.label}</div>
            {group.events.map((event) => (
              <div key={event.id} style={{ marginTop: 6 }}>
                {formatEvent(event.start, config.timezone)} · {event.title}
              </div>
            ))}
          </div>
        ))}
      </section>
      <section className="card">
        <h2 className="display" style={{ marginTop: 0 }}>
          Cuentas atrás
        </h2>
        {snap.countdowns.items.map((item) => (
          <div key={item.id} style={{ display: "flex", justifyContent: "space-between", marginTop: 12 }}>
            <span>{item.title}</span>
            <span className="display" style={{ fontSize: 28 }}>
              {item.daysRemaining} d
            </span>
          </div>
        ))}
      </section>
    </div>
  );
}

function Photos({
  snap,
  full,
  onFull,
}: {
  snap: DashboardSnapshot;
  full: boolean;
  onFull: (full: boolean) => void;
}) {
  const [index, setIndex] = useState(0);
  useEffect(() => {
    if (snap.photos.items.length === 0) return;
    const timer = window.setInterval(() => setIndex((value) => (value + 1) % snap.photos.items.length), 8000);
    return () => window.clearInterval(timer);
  }, [snap.photos.items.length]);
  const photo = snap.photos.items[index];
  if (!photo) return <div className="card">Sin fotos</div>;
  return (
    <button className={full ? "photo-stage full" : "photo-stage"} onClick={() => onFull(!full)} style={{ padding: 0, width: "100%" }}>
      <img src={`/api/photos/${photo.id}`} alt={photo.title} />
    </button>
  );
}

function MobileTodos() {
  const [snap, setSnap] = useState<DashboardSnapshot | null>(null);
  const [title, setTitle] = useState("");
  useEffect(() => {
    void api.snapshot().then(setSnap);
  }, []);
  return (
    <div className="mobile">
      <h1>Tareas</h1>
      <form
        onSubmit={(event) => {
          event.preventDefault();
          if (!title.trim()) return;
          void api.addTodo(title).then(() => api.snapshot().then(setSnap));
          setTitle("");
        }}
      >
        <input value={title} onChange={(event) => setTitle(event.target.value)} placeholder="Nueva tarea" />
      </form>
      <div className="list" style={{ marginTop: 16 }}>
        {snap?.todos.items.map((item) => (
          <button
            key={item.id}
            className={item.done ? "row-btn done" : "row-btn"}
            onClick={() => void api.toggleTodo(item.id).then(() => api.snapshot().then(setSnap))}
          >
            {item.title}
          </button>
        ))}
      </div>
    </div>
  );
}

function formatTime(now: Date, timeZone: string): string {
  return new Intl.DateTimeFormat("es-ES", { timeZone, hour: "2-digit", minute: "2-digit", hour12: false }).format(now);
}

function formatDate(now: Date, timeZone: string, locale: string): string {
  return new Intl.DateTimeFormat(locale, { timeZone, weekday: "long", day: "numeric", month: "long" }).format(now);
}

function formatEvent(iso: string, timeZone: string): string {
  return new Intl.DateTimeFormat("es-ES", { timeZone, hour: "2-digit", minute: "2-digit", hour12: false }).format(new Date(iso));
}

function dayMoment(now: Date, timeZone: string): string {
  const hour = Number(new Intl.DateTimeFormat("en-GB", { timeZone, hour: "2-digit", hour12: false }).format(now));
  if (hour < 7) return "Noche";
  if (hour < 13) return "Mañana";
  if (hour < 20) return "Tarde";
  return "Noche";
}

function nightOpacity(now: Date, config: PublicConfig): number {
  const hour = new Intl.DateTimeFormat("en-GB", {
    timeZone: config.timezone,
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  }).format(now);
  const start = config.night.start;
  const end = config.night.end;
  const inNight = start > end ? hour >= start || hour < end : hour >= start && hour < end;
  return inNight ? config.night.dim : 0;
}

function groupEvents(snap: DashboardSnapshot, timeZone: string) {
  const today = new Intl.DateTimeFormat("en-CA", { timeZone, year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date());
  const tomorrowDate = new Date();
  tomorrowDate.setDate(tomorrowDate.getDate() + 1);
  const tomorrow = new Intl.DateTimeFormat("en-CA", { timeZone, year: "numeric", month: "2-digit", day: "2-digit" }).format(tomorrowDate);
  const buckets = { Hoy: [] as DashboardSnapshot["calendar"]["events"], Mañana: [] as DashboardSnapshot["calendar"]["events"], Después: [] as DashboardSnapshot["calendar"]["events"] };
  for (const event of snap.calendar.events) {
    const day = new Intl.DateTimeFormat("en-CA", { timeZone, year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date(event.start));
    if (day === today) buckets.Hoy.push(event);
    else if (day === tomorrow) buckets.Mañana.push(event);
    else buckets.Después.push(event);
  }
  return Object.entries(buckets)
    .filter(([, events]) => events.length > 0)
    .map(([label, events]) => ({ label, events }));
}
