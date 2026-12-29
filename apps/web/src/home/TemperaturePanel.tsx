import type { TemperatureSnapshot } from "@home/shared";

export function TemperaturePanel({ temps }: { temps: TemperatureSnapshot }) {
  const staleMin = temps.updatedAt ? Math.round((Date.now() - Date.parse(temps.updatedAt)) / 60_000) : null;
  return (
    <>
      <h2 className="display" style={{ marginTop: 0 }}>
        Temperaturas{" "}
        {staleMin != null && staleMin > 3 && (
          <span className="muted" style={{ fontSize: "0.6rem" }}>
            · datos de hace {staleMin} min
          </span>
        )}
      </h2>
      <div className="temp-grid">
        {temps.sensors.map((sensor) => (
          <div className="temp" key={sensor.entityId}>
            <div className="temp-value">
              {sensor.celsius != null ? sensor.celsius.toFixed(1) + "°" : "–"}
              {sensor.celsius != null && sensor.humidity != null && <span className="temp-hum"> · {Math.round(sensor.humidity)}%</span>}
            </div>
            <div className="muted">{sensor.label}</div>
          </div>
        ))}
        {temps.sensors.length === 0 && <div className="muted">Sin lecturas de Home Assistant.</div>}
      </div>
    </>
  );
}
