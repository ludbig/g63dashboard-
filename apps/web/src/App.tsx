import { useEffect, useState, type CSSProperties } from "react";
import { countdownParts, type DashboardSnapshot } from "@home/shared";
import { getSkin, skinStyle, skins } from "@home/skins";
import { api, type PublicConfig } from "./api";
import { AgendaRows } from "./home/AgendaCard";
import { CallButtons } from "./home/CallButtons";
import { ClimateTab } from "./home/ClimateTab";
import { CountdownEditor } from "./home/CountdownEditor";
import { HomePhotos } from "./home/HomePhotos";
import { HomeTasks } from "./home/HomeTasks";
import { HomeTransit } from "./home/HomeTransit";
import { SpotifyWidget } from "./home/SpotifyWidget";
import { TaskEditor } from "./home/TaskEditor";
import { QrLink } from "./home/QrLink";
import { ThermostatStrip } from "./home/ThermostatStrip";
import { TodayCard } from "./home/TodayCard";
import { WeatherTab } from "./home/WeatherTab";
import { useMinuteClock } from "./useMinuteClock";

type Screen = "home" | "wehrhan" | "house" | "climate" | "weather" | "agenda";

const SCREENS: { id: Screen; label: string }[] = [
  { id: "home", label: "Inicio" },
  { id: "wehrhan", label: "Wehrhahn" },
  { id: "house", label: "Casa" },
  { id: "climate", label: "Calefacción" },
  { id: "weather", label: "Clima" },
  { id: "agenda", label: "Agenda" },
];

// Iconos lineales de la barra inferior (mismo trazo que el resto de la UI).
const NAV_ICONS: Record<Screen | "skin", string> = {
  home: "M3 10.5 12 3l9 7.5M5 9.5V21h14V9.5",
  wehrhan: "M6 3h12v11a3 3 0 0 1-3 3H9a3 3 0 0 1-3-3V3ZM6 8h12M8.5 21l2-4M15.5 21l-2-4M9 11.5h.01M15 11.5h.01",
  house: "M3 10.5 12 3l9 7.5V21H3V10.5Z",
  climate: "M12 21c3.9 0 6.5-2.6 6.5-6.1 0-4.5-4.7-6.7-4.3-12.4-3.2 1.6-4.4 4.4-4.4 6.6 0 1.7-1 2.4-1.9 1.5-.5-.5-.7-1.5-.7-2.4C5.3 9.9 5.5 12.3 5.5 14.9 5.5 18.4 8.1 21 12 21Z",
  weather: "M12 4V2M12 22v-2M4 12H2M22 12h-2M5.6 5.6 4.2 4.2M19.8 19.8l-1.4-1.4M5.6 18.4l-1.4 1.4M19.8 4.2l-1.4 1.4M12 8a4 4 0 1 0 0 8 4 4 0 0 0 0-8Z",
  agenda: "M5 5h14v16H5V5ZM5 10h14M9 3v4M15 3v4",
  skin: "M12 3a9 9 0 1 0 0 18c1.5 0 2-1 2-2s-.5-2 1-2h2a4 4 0 0 0 4-4c0-5.5-4-10-9-10ZM7.5 12h.01M9.5 8h.01M14.5 7h.01",
};

function NavIcon({ id }: { id: Screen | "skin" }) {
  return (
    <svg className="nav-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
      <path d={NAV_ICONS[id]} />
    </svg>
  );
}

export function App() {
  if (window.location.pathname.startsWith("/m/todos")) return <MobileTodos />;
  return <Kiosk />;
}

function Kiosk() {
  const [config, setConfig] = useState<PublicConfig | null>(null);
  const [snap, setSnap] = useState<DashboardSnapshot | null>(null);
  const [screen, setScreen] = useState<Screen>("home");
  const [skinsOpen, setSkinsOpen] = useState(false);
  const now = useMinuteClock();
  const [mounted, setMounted] = useState<Record<Screen, boolean>>({
    home: true,
    wehrhan: false,
    house: false,
    climate: false,
    weather: false,
    agenda: false,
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

  // Auto-actualización del marco: si el servidor publica otro build, recargar con URL nueva
  // (query `v` rompe hasta la caché del WebView sin necesidad de ADB).
  useEffect(() => {
    if (!import.meta.env.PROD) return;
    let stopped = false;
    const check = async () => {
      try {
        const response = await fetch("/api/version", { cache: "no-store" });
        if (!response.ok) return;
        const data = (await response.json()) as { version?: string };
        if (stopped || !data.version || data.version === __BUILD__) return;
        const url = new URL(window.location.href);
        url.searchParams.set("v", data.version);
        window.location.replace(url.toString());
      } catch {
        // backend no disponible: reintentar en el próximo ciclo
      }
    };
    const timer = window.setInterval(() => void check(), 5 * 60_000);
    const onFocus = () => void check();
    window.addEventListener("focus", onFocus);
    return () => {
      stopped = true;
      window.clearInterval(timer);
      window.removeEventListener("focus", onFocus);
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
                  onOpenForecast={() => setScreen("weather")}
                  onSpotify={setSnap}
                  onTodos={(todos) => setSnap((current) => (current ? { ...current, todos } : current))}
                />
              </div>
            )}
            {mounted.wehrhan && (
              <div className="pane wehrhan-pane" hidden={screen !== "wehrhan"}>
                <HomeTransit station={snap.stationBoard} work={snap.workBoard} koeln={snap.koelnBoard} cgn={snap.cgnBoard} timeZone={config.timezone} />
              </div>
            )}
            {mounted.house && (
              <div className="pane" hidden={screen !== "house"}>
                <House snap={snap} onChange={setSnap} timeZone={config.timezone} mobileUiUrl={config.mobileUiUrl} />
              </div>
            )}
            {mounted.climate && (
              <div className="pane" hidden={screen !== "climate"}>
                <ClimateTab snap={snap} timeZone={config.timezone} locale={config.locale} onChange={setSnap} />
              </div>
            )}
            {mounted.weather && (
              <div className="pane" hidden={screen !== "weather"}>
                <WeatherTab weather={snap.weather} timeZone={config.timezone} locale={config.locale} />
              </div>
            )}
            {mounted.agenda && (
              <div className="pane" hidden={screen !== "agenda"}>
                <Agenda snap={snap} config={config} onChange={setSnap} />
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
                }}
              >
                <NavIcon id={item.id} />
                <span>{item.label}</span>
              </button>
            ))}
            <button className={skinsOpen ? "active" : ""} onClick={() => setSkinsOpen((open) => !open)}>
              <NavIcon id="skin" />
              <span>Skin</span>
            </button>
          </nav>
        </div>
        {skinsOpen && (
          <>
            <div className="skin-backdrop" onClick={() => setSkinsOpen(false)} />
            <div className="skin-sheet">
              <div className="skin-sheet-title muted">Skin</div>
              {skins.map((item) => (
                <button
                  key={item.id}
                  className={item.id === skin.id ? "skin-row active" : "skin-row"}
                  onClick={() => {
                    void api.setSkin(item.id).then(() => api.snapshot().then(setSnap));
                    setSkinsOpen(false);
                  }}
                >
                  <span className="skin-swatch" style={{ background: item.tokens.bg, borderColor: item.tokens.border }} />
                  <span className="skin-name">{item.name}</span>
                  {item.id === skin.id && <span className="skin-check accent">✓</span>}
                </button>
              ))}
            </div>
          </>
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
          events={snap.calendar.events}
          onOpenForecast={onOpenForecast}
        />
      </div>
      <div className="home-center">
        <section className="card wedding-card">
          <div>
            <h1 className="wedding-title">{snap.wedding.title}</h1>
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
        <ThermostatStrip temps={snap.temperatures} />
        <HomePhotos photos={snap.photos} active={photosActive} />
      </div>
    </div>
  );
}

function House({ snap, onChange, timeZone, mobileUiUrl }: { snap: DashboardSnapshot; onChange: (snap: DashboardSnapshot) => void; timeZone: string; mobileUiUrl: string }) {
  const [filter, setFilter] = useState<"open" | "done">("open");
  const todos = snap.todos.items.filter((item) => (filter === "open" ? !item.done : item.done));
  return (
    <div className="house-wrap">
      <div className="card house-head">
        <div className="wehrhahn-id">
          <span className="wehrhahn-icon">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
              <path d="M3 10.5 12 3l9 7.5V21H3V10.5Z" />
            </svg>
          </span>
          <span>
            <span className="display wehrhahn-title">Casa</span>
          </span>
        </div>
        <CallButtons />
      </div>
      <div className="grid-2 house-grid">
      <section className="card">
        <h2 className="display" style={{ marginTop: 0 }}>
          Lista de la compra
        </h2>
        <div className="task-rows">
          {snap.shopping.items.length === 0 && <div className="muted">La lista está vacía.</div>}
          {snap.shopping.items.map((item) => (
            <div key={item.id} className={item.done ? "task-row done" : "task-row"}>
              <button
                className={item.done ? "task-check done" : "task-check"}
                aria-label={item.done ? "Quitar de hecha" : "Marcar hecha"}
                onClick={() => void api.toggleShopping(item.id).then(() => api.snapshot().then(onChange))}
              />
              <span className={item.done ? "task-name done" : "task-name"}>{item.title}</span>
            </div>
          ))}
        </div>
      </section>
      <section className="card house-tasks">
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
          <TaskEditor todos={{ items: todos }} timeZone={timeZone} onSync={onChange} />
        </div>
        <QrLink url={mobileUiUrl} />
      </section>
      </div>
    </div>
  );
}

function Agenda({ snap, config, onChange }: { snap: DashboardSnapshot; config: PublicConfig; onChange: (snap: DashboardSnapshot) => void }) {
  return (
    <div className="grid-2">
      <section className="card">
        <div className="wehrhahn-id agenda-id">
          <span className="wehrhahn-icon">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
              <path d="M5 5h14v16H5V5ZM5 10h14M9 3v4M15 3v4" />
            </svg>
          </span>
          <span>
            <span className="display wehrhahn-title">Calendario</span>
            <span className="muted wehrhahn-sub">Próximos eventos</span>
          </span>
        </div>
        <AgendaRows events={snap.calendar.events} timeZone={config.timezone} limit={5} />
      </section>
      <section className="card">
        <div className="wehrhahn-id agenda-id">
          <span className="wehrhahn-icon">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
              <path d="M7 3h10M7 21h10M8 3c0 4 8 5 8 9s-8 5-8 9M16 3c0 4-8 5-8 9s8 5 8 9" />
            </svg>
          </span>
          <span>
            <span className="display wehrhahn-title">Cuentas atrás</span>
            <span className="muted wehrhahn-sub">Días restantes</span>
          </span>
        </div>
        <CountdownEditor countdowns={snap.countdowns} onSync={onChange} />
      </section>
    </div>
  );
}

function MobileTodos() {
  const [snap, setSnap] = useState<DashboardSnapshot | null>(null);
  const [timeZone, setTimeZone] = useState("Europe/Berlin");
  useEffect(() => {
    void api.snapshot().then(setSnap);
    void api.config().then((c) => setTimeZone(c.timezone));
  }, []);
  return (
    <div className="mobile">
      <h1>Tareas</h1>
      {snap && <TaskEditor todos={snap.todos} timeZone={timeZone} onSync={setSnap} />}
    </div>
  );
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
