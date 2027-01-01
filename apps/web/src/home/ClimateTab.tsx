import { useEffect, useMemo, useRef, useState } from "react";
import { CLIMATE_RANGE_LABELS, CLIMATE_RANGES } from "@home/shared";
import type {
  ClimateHistorySnapshot,
  ClimateRange,
  DashboardSnapshot,
  RoomHistory,
  ValveReading,
} from "@home/shared";
import { api } from "../api";

// Pestaña Climatización (mockup 2027-01-01): resumen exterior/interior, control de las
// dos válvulas TRV801Z (objetivo, preset, on/off, apertura, batería, ventana) y las
// gráficas de temperatura+humedad de las tres habitaciones con ventana 30m/1h/2h/3h/6h/24h/7d.
// Datos reales de Home Assistant vía /api/climate y /api/climate/history.

const RANGE_HOURS: Record<ClimateRange, number> = { "30m": 0.5, "1h": 1, "2h": 2, "3h": 3, "6h": 6, "24h": 24, "7d": 168 };

// Presets del TRV801Z que tienen sentido en la UI: on/off viven en el botón de
// alimentación y «none»/«on» forzado no se ofrecen.
const VISIBLE_PRESETS = ["comfort", "eco", "auto", "antifrost"];

const PRESET_LABELS: Record<string, string> = {
  comfort: "COMFORT",
  eco: "ECO",
  auto: "AUTO",
  antifrost: "ANTIFROST",
};

export function ClimateTab({
  snap,
  timeZone,
  locale,
  onChange,
}: {
  snap: DashboardSnapshot;
  timeZone: string;
  locale: string;
  onChange: (snap: DashboardSnapshot) => void;
}) {
  const [range, setRange] = useState<ClimateRange>("24h");
  const [history, setHistory] = useState<ClimateHistorySnapshot | null>(null);
  const [historyError, setHistoryError] = useState(false);
  const primary = snap.weather.cities.find((city) => city.primary) ?? snap.weather.cities[0];
  const indoor = snap.temperatures.sensors.filter((sensor) => sensor.celsius != null);
  const avgTemp = indoor.length ? indoor.reduce((sum, s) => sum + (s.celsius ?? 0), 0) / indoor.length : null;
  const avgHum = (() => {
    const rows = indoor.filter((s) => s.humidity != null);
    return rows.length ? rows.reduce((sum, s) => sum + (s.humidity ?? 0), 0) / rows.length : null;
  })();
  const sensorsOnline = snap.temperatures.sensors.filter((s) => s.celsius != null).length;

  useEffect(() => {
    let alive = true;
    setHistory(null);
    setHistoryError(false);
    const load = () =>
      api
        .climateHistory(range)
        .then((next) => alive && (setHistory(next), setHistoryError(false)))
        .catch(() => alive && setHistoryError(true));
    load();
    // el histórico cambia lento; 5 min bastan mientras la pestaña está montada
    const timer = window.setInterval(load, 300_000);
    return () => {
      alive = false;
      window.clearInterval(timer);
    };
  }, [range]);

  return (
    <div className="climate-wrap">
      <div className="card climate-head">
        <div className="house-head-title">
          <span className="icon-tile">
            <ThermoIcon size={20} />
          </span>
          <div>
            <h2 className="display" style={{ margin: 0 }}>
              Climatización
            </h2>
          </div>
        </div>
        <div className="climate-summary">
          <div className="climate-sum-item">
            <span className="muted climate-sum-label">DUSS · {formatDay(new Date(), timeZone, locale)}</span>
            <span className="climate-sum-value">{primary ? `${formatTemp(primary.current.temperature, locale)}°` : "–"}</span>
            <span className="muted climate-sum-sub">{primary?.current.label ?? ""}</span>
          </div>
          <div className="climate-sum-sep" />
          <div className="climate-sum-item">
            <span className="muted climate-sum-label">Media en casa</span>
            <span className="climate-sum-value heat">{avgTemp != null ? `${formatTemp(avgTemp, locale)}°` : "–"}</span>
          </div>
          <div className="climate-sum-sep" />
          <div className="climate-sum-item">
            <span className="muted climate-sum-label">Humedad interior</span>
            <span className="climate-sum-value wet">{avgHum != null ? `${Math.round(avgHum)}%` : "–"}</span>
          </div>
        </div>
      </div>

      <div className="climate-valves">
        {snap.climate.valves.map((valve) => (
          <ValveCard key={valve.entityId} valve={valve} onSync={onChange} />
        ))}
      </div>

      <div className="climate-charts-head">
        <div className="climate-section-title">
          <TrendIcon />
          <span>Ambiente</span>
          <span className="muted">· {CLIMATE_RANGE_LABELS[range]}</span>
        </div>
        <div className="climate-ranges">
          <span className="climate-legend heat">Temperatura (°C)</span>
          <span className="climate-legend wet">Humedad (%)</span>
          <label className="valve-preset climate-range-select">
            <ClockIcon size={14} />
            <select value={range} onChange={(event) => setRange(event.target.value as ClimateRange)} aria-label="Ventana del histórico">
              {CLIMATE_RANGES.map((id) => (
                <option key={id} value={id}>
                  {CLIMATE_RANGE_LABELS[id]}
                </option>
              ))}
            </select>
          </label>
        </div>
      </div>
      <div className="climate-charts">
        {history
          ? history.rooms.map((room) => (
              <RoomChart
                key={room.id}
                room={room}
                range={range}
                timeZone={timeZone}
                locale={locale}
                nowMs={Date.parse(history.updatedAt) || Date.now()}
              />
            ))
          : historyError
            ? <div className="card climate-empty">Sin histórico: Home Assistant no responde.</div>
            : <div className="card climate-empty">Cargando histórico…</div>}
      </div>

      <div className="card climate-status">
        <div className="climate-status-main">
          <span className="climate-status-dot ok" />
          <span className="display">{sensorsOnline} sensores online</span>
        </div>
        {snap.climate.echoes.map((echo) => (
          <div key={echo.entityId} className="climate-echo">
            <span className={echo.online ? "climate-status-dot ok" : "climate-status-dot off"} />
            <div>
              <div className="climate-echo-name">{echo.label}</div>
              <div className="muted climate-echo-sub">{echo.online ? "En línea" : "Sin respuesta"}</div>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

function ValveCard({ valve, onSync }: { valve: ValveReading; onSync: (snap: DashboardSnapshot) => void }) {
  // z2m re-reporta la escritura en ~20 s: el objetivo optimista manda hasta que el
  // snapshot lo confirma (o caduca a los 45 s si HA nunca lo aceptó).
  const [pending, setPending] = useState<{ target: number; at: number } | null>(null);
  const [presetBusy, setPresetBusy] = useState<string | null>(null);
  const timeout = useRef<number | undefined>(undefined);

  useEffect(() => {
    if (pending && (valve.target === pending.target || Date.now() - pending.at > 45_000)) setPending(null);
  }, [valve.target, pending]);
  useEffect(() => () => window.clearTimeout(timeout.current), []);

  const shownTarget = pending?.target ?? valve.target;

  const step = (delta: number) => {
    if (shownTarget == null) return;
    const next = Math.min(valve.max, Math.max(valve.min, Math.round((shownTarget + delta) * 2) / 2));
    if (next === shownTarget) return;
    setPending({ target: next, at: Date.now() });
    void api
      .setClimateTarget(valve.entityId, next)
      .then(() => api.snapshot())
      .then(onSync)
      .catch(() => setPending(null));
  };

  const applyPreset = (preset: string) => {
    setPresetBusy(preset);
    void api
      .setClimatePreset(valve.entityId, preset)
      .then(() => api.snapshot())
      .then(onSync)
      .finally(() => setPresetBusy(null));
  };

  const togglePower = () => {
    const on = valve.action !== "off";
    void api
      .setClimatePower(valve.entityId, !on)
      .then(() => api.snapshot())
      .then(onSync);
  };

  const heating = valve.action === "heating";
  const off = valve.action === "off";
  const presets = valve.presets.filter((preset) => VISIBLE_PRESETS.includes(preset));

  return (
    <section className={heating ? "card valve-card heating" : "card valve-card"}>
      <div className="valve-head">
        <div className="valve-title">
          {valve.icon === "sofa" ? <SofaIcon /> : <BedIcon />}
          <span className="display">{valve.label}</span>
        </div>
        <div className="valve-head-actions">
          {heating && (
            <span className="valve-badge">
              <FlameIcon size={13} />
              HEAT
            </span>
          )}
          <button
            className={off ? "valve-power" : "valve-power on"}
            onClick={togglePower}
            aria-label={off ? `Encender ${valve.label}` : `Apagar ${valve.label}`}
            title={off ? "Encender" : "Apagar"}
          >
            <PowerIcon size={15} />
          </button>
        </div>
      </div>
      {!valve.available && <div className="muted valve-unavailable">Sensor no disponible</div>}
      <div className="valve-body">
        <div className="valve-readings">
          <div className="valve-current display">{valve.current != null ? `${formatTemp(valve.current, "es-ES")}°` : "–"}</div>
          <div className="muted valve-current-label">Temperatura actual</div>
          <div className="valve-target">{valve.target != null ? `${formatTemp(valve.target, "es-ES")}°` : "–"}</div>
          <div className="muted valve-target-label">Objetivo</div>
        </div>
        <div className="valve-dial">
          <Dial target={shownTarget} min={valve.min} max={valve.max} heating={heating} />
          <div className="valve-dial-controls">
            <button className="valve-step" onClick={() => step(-valve.step)} aria-label="Bajar objetivo">
              −
            </button>
            <div className="valve-dial-value display">{shownTarget != null ? `${formatTemp(shownTarget, "es-ES")}°` : "–"}</div>
            <button className="valve-step" onClick={() => step(valve.step)} aria-label="Subir objetivo">
              +
            </button>
          </div>
        </div>
      </div>
      <div className="valve-controls">
        <label className="valve-preset">
          {valve.preset === "eco" ? <LeafIcon size={14} /> : <TargetIcon size={14} />}
          <select
            value={valve.preset ?? ""}
            onChange={(event) => applyPreset(event.target.value)}
            disabled={presetBusy !== null || !valve.available}
            aria-label={`Preset ${valve.label}`}
          >
            {!valve.preset && <option value="">—</option>}
            {presets.map((preset) => (
              <option key={preset} value={preset}>
                {PRESET_LABELS[preset] ?? preset.toUpperCase()}
              </option>
            ))}
          </select>
        </label>
        <div className="valve-position">
          <div className="muted valve-position-label">
            <ValveIcon size={14} /> Válvula
            <span className={valve.position && valve.position > 0 ? "valve-position-value heat" : "valve-position-value"}>
              {valve.position != null ? ` ${valve.position}%` : " –"}
            </span>
          </div>
          <div className="valve-bar">
            <div className="valve-bar-fill" style={{ width: `${valve.position ?? 0}%` }} />
          </div>
        </div>
      </div>
      <div className="valve-foot">
        <div className="valve-foot-item">
          <BatteryIcon size={15} />
          <span className="muted">Batería</span>
          <span>{valve.battery != null ? `${valve.battery}%` : "–"}</span>
        </div>
        <div className="valve-foot-item">
          <WindowIcon size={15} />
          <span className={valve.windowOpen ? "climate-status-dot warn" : "climate-status-dot ok"} />
          <span>{valve.windowOpen == null ? "Ventana —" : valve.windowOpen ? "Ventana abierta" : "Ventana cerrada"}</span>
        </div>
      </div>
    </section>
  );
}

// Arco de 270° con el objetivo como fracción del rango min–max del TRV.
function Dial({ target, min, max, heating }: { target: number | null; min: number; max: number; heating: boolean }) {
  const r = 52;
  const c = 2 * Math.PI * r;
  const sweep = 0.75;
  const frac = target == null ? 0 : Math.min(1, Math.max(0, (target - min) / (max - min)));
  return (
    <svg className="valve-dial-svg" viewBox="0 0 120 120" aria-hidden>
      <circle
        cx="60"
        cy="60"
        r={r}
        fill="none"
        stroke="var(--border)"
        strokeWidth="7"
        strokeLinecap="round"
        strokeDasharray={`${c * sweep} ${c}`}
        transform="rotate(135 60 60)"
      />
      <circle
        cx="60"
        cy="60"
        r={r}
        fill="none"
        stroke={heating ? "var(--accent)" : "var(--muted)"}
        strokeWidth="7"
        strokeLinecap="round"
        strokeDasharray={`${c * sweep * frac} ${c}`}
        transform="rotate(135 60 60)"
      />
    </svg>
  );
}

function RoomChart({
  room,
  range,
  timeZone,
  locale,
  nowMs,
}: {
  room: RoomHistory;
  range: ClimateRange;
  timeZone: string;
  locale: string;
  nowMs: number;
}) {
  const chart = useMemo(() => buildChart(room, range, nowMs, timeZone, locale), [room, range, nowMs, timeZone, locale]);
  return (
    <section className="card room-chart">
      <div className="room-chart-head">
        <div className="room-chart-title">
          {room.id === "living" ? <SofaIcon size={16} /> : room.id === "principal" ? <BedIcon size={16} /> : <DoorIcon size={16} />}
          <span className="display">{room.label}</span>
        </div>
        <div className="room-chart-now">
          <span className="room-chart-now-heat">
            <ThermoIcon size={13} /> {lastValue(room.temperature)}
          </span>
          <span className="room-chart-now-wet">
            <DropIcon size={13} /> {lastValue(room.humidity, "%")}
          </span>
        </div>
      </div>
      {chart ? (
        <svg className="room-chart-svg" viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="none" role="img" aria-label={`Histórico ${room.label}`}>
          {chart.grid.map((line) => (
            <line key={`g${line.y}`} x1={PAD.l} y1={line.y} x2={W - PAD.r} y2={line.y} stroke="var(--border)" strokeWidth="1" />
          ))}
          {chart.tempArea && <path d={chart.tempArea} fill="url(#grad-temp)" />}
          {chart.tempLine && <path d={chart.tempLine} fill="none" stroke="var(--accent)" strokeWidth="1.6" vectorEffect="non-scaling-stroke" />}
          {chart.humLine && <path d={chart.humLine} fill="none" stroke="#38BDF8" strokeWidth="1.6" vectorEffect="non-scaling-stroke" />}
          <defs>
            <linearGradient id="grad-temp" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="var(--accent)" stopOpacity="0.22" />
              <stop offset="70%" stopColor="var(--accent)" stopOpacity="0" />
            </linearGradient>
          </defs>
          {chart.grid.map((line) => (
            <g key={`t${line.y}`}>
              <text x={PAD.l - 5} y={line.y + 3} textAnchor="end" fontSize="9" fill="var(--muted)">
                {line.tempLabel}
              </text>
              <text x={W - PAD.r + 5} y={line.y + 3} textAnchor="start" fontSize="9" fill="#38BDF8" opacity="0.75">
                {line.humLabel}
              </text>
            </g>
          ))}
          {chart.xTicks.map((tick) => (
            <text key={tick.x} x={tick.x} y={H - 6} textAnchor="middle" fontSize="9" fill="var(--muted)">
              {tick.label}
            </text>
          ))}
        </svg>
      ) : (
        <div className="muted climate-empty">Sin datos registrados en esta ventana.</div>
      )}
    </section>
  );
}

const W = 380;
const H = 150;
// PAD.l/r ≥ 34: con dominio estrecho las etiquetas salen con decimal («27.0°», «63.7%»)
// y con 26 se recortaba la primera cifra por el borde del viewBox.
const PAD = { l: 34, r: 34, t: 10, b: 18 };

function buildChart(room: RoomHistory, range: ClimateRange, nowMs: number, timeZone: string, locale: string) {
  const startMs = nowMs - RANGE_HOURS[range] * 3600_000;
  const temps = room.temperature.filter((p) => p.t >= startMs);
  const hums = room.humidity.filter((p) => p.t >= startMs);
  if (temps.length < 2 && hums.length < 2) return null;
  const x = (t: number) => PAD.l + ((t - startMs) / (nowMs - startMs)) * (W - PAD.l - PAD.r);
  const tempDomain = niceDomain(temps.map((p) => p.v), 0.5);
  const humDomain = niceDomain(hums.map((p) => p.v), 5);
  const yTemp = (v: number) => PAD.t + (1 - (v - tempDomain[0]) / (tempDomain[1] - tempDomain[0])) * (H - PAD.t - PAD.b);
  const yHum = (v: number) => PAD.t + (1 - (v - humDomain[0]) / (humDomain[1] - humDomain[0])) * (H - PAD.t - PAD.b);
  const line = (points: { t: number; v: number }[], y: (v: number) => number) =>
    points.length ? points.map((p, i) => `${i ? "L" : "M"}${x(p.t).toFixed(1)},${y(p.v).toFixed(1)}`).join("") : null;
  const tempLine = line(temps, yTemp);
  const tempArea =
    tempLine && temps.length
      ? `${tempLine}L${x(temps[temps.length - 1]!.t).toFixed(1)},${H - PAD.b}L${x(temps[0]!.t).toFixed(1)},${H - PAD.b}Z`
      : null;
  const grid = [0, 1, 2, 3].map((i) => {
    const frac = i / 3;
    const y = PAD.t + frac * (H - PAD.t - PAD.b);
    return {
      y,
      tempLabel: axisLabel(tempDomain, lerp(tempDomain, 1 - frac)),
      humLabel: humDomain ? axisLabel(humDomain, lerp(humDomain, 1 - frac), "%") : "",
    };
  });
  const tickCount = range === "7d" ? 6 : 5;
  const xTicks = Array.from({ length: tickCount }, (_, i) => {
    const t = startMs + ((nowMs - startMs) * i) / (tickCount - 1);
    const date = new Date(t);
    const label =
      range === "7d"
        ? new Intl.DateTimeFormat(locale, { timeZone, weekday: "short" }).format(date).replace(".", "")
        : new Intl.DateTimeFormat(locale, { timeZone, hour: "2-digit", minute: "2-digit", hour12: false }).format(date);
    return { x: x(t), label };
  });
  return { tempLine, tempArea, humLine: line(hums, yHum), grid, xTicks };
}

function lerp(domain: [number, number], frac: number): number {
  return domain[0] + (domain[1] - domain[0]) * frac;
}

// Dominios estrechos (sensor estable) no admiten redondeo a entero: repiten etiqueta.
function axisLabel(domain: [number, number], value: number, suffix = "°"): string {
  const narrow = domain[1] - domain[0] < 8;
  return `${narrow ? value.toFixed(1) : String(Math.round(value))}${suffix}`;
}

function niceDomain(values: number[], pad: number): [number, number] {
  if (values.length === 0) return [0, 100];
  const min = Math.min(...values);
  const max = Math.max(...values);
  if (min === max) return [Math.floor(min - pad * 2), Math.ceil(max + pad * 2)];
  return [Math.floor(min - pad), Math.ceil(max + pad)];
}

function lastValue(points: { t: number; v: number }[], suffix = "°"): string {
  const last = points[points.length - 1];
  return last ? `${last.v.toFixed(last.v % 1 ? 1 : 0)}${suffix}` : "–";
}

function formatTemp(value: number, locale: string): string {
  return new Intl.NumberFormat(locale, { minimumFractionDigits: 1, maximumFractionDigits: 1 }).format(value);
}

function formatDay(date: Date, timeZone: string, locale: string): string {
  return new Intl.DateTimeFormat(locale, { timeZone, weekday: "short", day: "numeric", month: "short" })
    .format(date)
    .replace(/\./g, "");
}

// — iconos lineales (mismo trazo que el resto de la UI) —

function ThermoIcon({ size = 18 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
      <path d="M10.7 14.3V5a2.3 2.3 0 0 1 4.6 0v9.3a4.3 4.3 0 1 1-4.6 0Z" />
    </svg>
  );
}

function DropIcon({ size = 18 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
      <path d="M12 21.5a6.8 6.8 0 0 0 6.8-6.8c0-2-.9-3.9-2.7-5.7-1.7-1.7-3.1-3.8-3.6-6.2-.5 2.4-1.9 4.5-3.6 6.2-1.8 1.8-2.7 3.7-2.7 5.7A6.8 6.8 0 0 0 12 21.5Z" />
    </svg>
  );
}

function SofaIcon({ size = 18 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
      <path d="M5 11V8a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2v3" />
      <path d="M4 13a2 2 0 0 1 2 2v2h12v-2a2 2 0 1 1 4 0v4H2v-4a2 2 0 1 1 2-2Z" />
      <path d="M6 17v2M18 17v2" />
    </svg>
  );
}

function BedIcon({ size = 18 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
      <path d="M3 18v-7h18v7M3 11V6M3 18v2M21 18v2" />
      <path d="M7 11V9h4v2" />
    </svg>
  );
}

function DoorIcon({ size = 18 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
      <path d="M6 3h12v18H6V3ZM15 12h.01" />
    </svg>
  );
}

function FlameIcon({ size = 14 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
      <path d="M12 21c3.9 0 6.5-2.6 6.5-6.1 0-4.5-4.7-6.7-4.3-12.4-3.2 1.6-4.4 4.4-4.4 6.6 0 1.7-1 2.4-1.9 1.5-.5-.5-.7-1.5-.7-2.4C5.3 9.9 5.5 12.3 5.5 14.9 5.5 18.4 8.1 21 12 21Z" />
    </svg>
  );
}

function PowerIcon({ size = 15 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
      <path d="M12 3v9" />
      <path d="M6.3 6.3a8 8 0 1 0 11.4 0" />
    </svg>
  );
}

function BatteryIcon({ size = 15 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
      <rect x="2" y="8" width="17" height="8" rx="2" />
      <path d="M22 11v2" />
      <path d="M5.5 10.5v3M8.5 10.5v3" />
    </svg>
  );
}

function WindowIcon({ size = 15 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
      <rect x="4" y="3" width="16" height="18" rx="1.5" />
      <path d="M12 3v18M4 12h16" />
    </svg>
  );
}

function ValveIcon({ size = 14 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
      <circle cx="7" cy="12" r="3.2" />
      <path d="M10.2 12h3.3M13.5 9.5v5M16.5 12h3.5M20 9v6" />
    </svg>
  );
}

function LeafIcon({ size = 14 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
      <path d="M5 19c0-8 5-13 14-14 0 9-4 14-11 14-1.5 0-3 0-3 0Z" />
      <path d="M5 19c3-4 6-7 10-9" />
    </svg>
  );
}

function TargetIcon({ size = 14 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
      <circle cx="12" cy="12" r="8.5" />
      <circle cx="12" cy="12" r="3.5" />
    </svg>
  );
}

function TrendIcon() {
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
      <path d="M3 17l6-6 4 4 7-8" />
      <path d="M15 7h5v5" />
    </svg>
  );
}

function ClockIcon({ size = 14 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
      <circle cx="12" cy="12" r="9" />
      <path d="M12 7v5l3.5 2" />
    </svg>
  );
}
