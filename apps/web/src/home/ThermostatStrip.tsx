import type { ClimateDevice } from "@home/shared";

export function ThermostatStrip({ devices }: { devices: ClimateDevice[] }) {
  return (
    <section className="card thermo-strip">
      <div className="muted thermo-kicker">Casa</div>
      <div className="thermo-list">
        {devices.map((device) => (
          <div key={device.entityId} className="thermo-row">
            <div className="thermo-name">{device.name}</div>
            <div className="display thermo-temp">{device.current.toFixed(1)}°</div>
            <div className="muted thermo-hum">{device.humidity}%</div>
          </div>
        ))}
      </div>
    </section>
  );
}
