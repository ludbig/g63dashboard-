import type { TemperatureSnapshot } from "@home/shared";

function ThermoIcon() {
  return (
    <svg className="thermo-icon" viewBox="0 0 24 24" width="20" height="20" aria-hidden="true">
      <path d="M10 13.2V6.2a2 2 0 1 1 4 0v7a3.2 3.2 0 1 1-4 0z" />
      <path d="M12 8.2v6.2" />
      <circle cx="12" cy="16.4" r="1.15" fill="currentColor" stroke="none" />
    </svg>
  );
}

function HumidityIcon() {
  return (
    <svg className="thermo-icon" viewBox="0 0 24 24" width="20" height="20" aria-hidden="true">
      <path d="M12 3.2c3.4 4.4 6.2 7.5 6.2 10.6A6.2 6.2 0 1 1 5.8 13.8C5.8 10.7 8.6 7.6 12 3.2z" />
    </svg>
  );
}

export function ThermostatStrip({ temps }: { temps: TemperatureSnapshot }) {
  return (
    <section className="card thermo-strip">
      <div className="display thermo-kicker">G.63A</div>
      <div className="thermo-list">
        <div className="thermo-row thermo-legend">
          <div />
          <div className="thermo-temp" aria-label="Temperatura">
            <ThermoIcon />
          </div>
          <div className="thermo-hum" aria-label="Humedad">
            <HumidityIcon />
          </div>
        </div>
        {temps.sensors.map((sensor) => (
          <div key={sensor.entityId} className="thermo-row">
            <div className="thermo-name">{sensor.label}</div>
            <div className="display thermo-temp" aria-label={sensor.celsius != null ? `Temperatura ${sensor.celsius.toFixed(1)} grados` : `Sin lectura`}>
              {sensor.celsius != null ? `${sensor.celsius.toFixed(1)}°` : "–"}
            </div>
            <div className="muted thermo-hum" aria-label={sensor.humidity != null ? `Humedad ${sensor.humidity} por ciento` : `Sin sensor de humedad`}>
              {sensor.humidity != null ? `${Math.round(sensor.humidity)}%` : "–"}
            </div>
          </div>
        ))}
      </div>
    </section>
  );
}
