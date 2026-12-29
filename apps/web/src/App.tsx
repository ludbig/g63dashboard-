import { useEffect, useMemo, useState, type CSSProperties } from "react";
import { countdownParts, type CityWeather, type DashboardSnapshot } from "@home/shared";
import { getSkin, skinStyle, skins } from "@home/skins";
import { api, type PublicConfig } from "./api";
import { AgendaCard } from "./home/AgendaCard";
import { HomePhotos } from "./home/HomePhotos";
import { HomeTasks } from "./home/HomeTasks";
import { HomeTransit } from "./home/HomeTransit";
import { SpotifyWidget } from "./home/SpotifyWidget";
import { ThermostatStrip } from "./home/ThermostatStrip";
import { TodayCard } from "./home/TodayCard";
import { useMinuteClock } from "./useMinuteClock";

type Screen = "home" | "wehrhan" | "house" | "weather" | "agenda" | "photos";

const SCREENS: { id: Screen; label: string }[] = [
  { id: "home", label: "Inicio" },
  { id: "wehrhan", label: "Wehrhan" },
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
  const now = useMinuteClock();
  const [mounted, setMounted] = useState<Record<Screen, boolean>>({
    home: true,
    wehrhan: false,
    house: false,
    weather: false,
    agenda: false,
    photos: false,
  });
  const kiosk = new URLSearchParams(window.location.search).get("kiosk") === "1";

  useEffect(() => {
    const apply = (next: DashboardSnapshot) => {
      setSnap((current) => (current && JSON.stringify(current) === JSON.stringify(next) ? current : next));
    };
    void api.config().then(setConfig);
    void api.snapshot().then(apply);
    const source = new EventSource("/api/stream");
    source.addEventListener("snapshot", (event) => {
      apply(JSON.parse((event as MessageEvent).data) as DashboardSnapshot);
    });
    const poll = window.setInterval(() => {
      void api.snapshot().then(apply);
    }, 30_000);
    return () => {
      source.close();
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

  useEffect(() => {
    setMounted((current) => (current[screen] ? current : { ...current, [screen]: true }));
  }, [screen]);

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
            {mounted.home && (
              <div className="pane" hidden={screen !== "home"}>
                <Home
                  snap={snap}
                  config={config}
                  photosActive={screen === "home"}
                  onOpenForecast={() => {
                    setScreen("weather");
                    setForecastOpen(true);
                  }}
                  onSpotify={setSnap}
                  onTodos={(todos) => setSnap((current) => (current ? { ...current, todos } : current))}
                />
              </div>
            )}
            {mounted.wehrhan && (
              <div className="pane wehrhan-pane" hidden={screen !== "wehrhan"}>
                <HomeTransit station={snap.stationBoard} work={snap.workBoard} timeZone={config.timezone} />
              </div>
            )}
            {mounted.house && (
              <div className="pane" hidden={screen !== "house"}>
                <House snap={snap} onChange={setSnap} />
              </div>
            )}
            {mounted.weather && (
              <div className="pane" hidden={screen !== "weather"}>
                <Weather
                  snap={snap}
                  timeZone={config.timezone}
                  forecastOpen={forecastOpen}
                  onForecast={setForecastOpen}
                  onOpenTransit={() => setScreen("wehrhan")}
                />
              </div>
            )}
            {mounted.agenda && (
              <div className="pane" hidden={screen !== "agenda"}>
                <Agenda snap={snap} config={config} />
              </div>
            )}
            {mounted.photos && (
              <div className="pane" hidden={screen !== "photos"}>
                <Photos snap={snap} full={photoFull} active={screen === "photos"} onFull={setPhotoFull} />
              </div>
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
  photosActive,
  onOpenForecast,
  onSpotify,
  onTodos,
}: {
  snap: DashboardSnapshot;
  config: PublicConfig;
  photosActive: boolean;
  onOpenForecast: () => void;
  onSpotify: (snap: DashboardSnapshot) => void;
  onTodos: (todos: DashboardSnapshot["todos"]) => void;
}) {
  const primary = snap.weather.cities.find((city) => city.primary) ?? snap.weather.cities[0];
  const parts = countdownParts(config.wedding.date, new Date(), config.timezone);
  return (
    <div className="home">
      <div className="home-left">
        <TodayCard
          timeZone={config.timezone}
          locale={config.locale}
          city={primary}
          cities={snap.weather.cities}
          onOpenForecast={onOpenForecast}
        />
        <AgendaCard events={snap.calendar.events} timeZone={config.timezone} />
      </div>
      <div className="home-center">
        <section className="card wedding-card">
          <div>
            <div className="muted">Cuenta atrás</div>
            <h1 className="display wedding-title">{snap.wedding.title}</h1>
          </div>
          <div className="wedding-count">
            <div className="display wedding-days">{parts.days}</div>
            <div className="muted">días · 25.06.2027</div>
          </div>
        </section>
        <HomeTasks todos={snap.todos} timeZone={config.timezone} onChange={onTodos} />
        <SpotifyWidget snap={snap} onChange={onSpotify} home />
      </div>
      <div className="home-side">
        <ThermostatStrip devices={snap.climate.devices} />
        <HomePhotos photos={snap.photos} active={photosActive} />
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
                {device.current.toFixed(1)}° · {device.humidity}% · objetivo {device.target.toFixed(1)}° ·{" "}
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
        <SpotifyWidget snap={snap} onChange={onChange} />
      </section>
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
  active,
  onFull,
}: {
  snap: DashboardSnapshot;
  full: boolean;
  active: boolean;
  onFull: (full: boolean) => void;
}) {
  const [index, setIndex] = useState(0);
  useEffect(() => {
    if (!active || snap.photos.items.length === 0) return;
    const timer = window.setInterval(() => setIndex((value) => (value + 1) % snap.photos.items.length), 8000);
    return () => window.clearInterval(timer);
  }, [active, snap.photos.items.length]);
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

function formatEvent(iso: string, timeZone: string): string {
  return new Intl.DateTimeFormat("es-ES", { timeZone, hour: "2-digit", minute: "2-digit", hour12: false }).format(new Date(iso));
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
