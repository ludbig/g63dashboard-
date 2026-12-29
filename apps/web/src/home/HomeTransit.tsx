import { useEffect, useState } from "react";
import type { DeparturesSnapshot, Departure, JourneyOption } from "@home/shared";
import { clock, liveMinutes } from "../transit/time";
import { ScrollList } from "../transit/ScrollList";

export function HomeTransit({
  station,
  work,
  timeZone,
}: {
  station: DeparturesSnapshot;
  work: DeparturesSnapshot;
  timeZone: string;
}) {
  const [workOnly, setWorkOnly] = useState(false);
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    const timer = window.setInterval(() => setNow(new Date()), 10_000);
    return () => window.clearInterval(timer);
  }, []);
  return (
    <section className="card home-transit">
      <div className="home-transit-head">
        <div className="display home-transit-title">{workOnly ? "Trabajo" : "Wehrhahn"}</div>
        <button className={workOnly ? "quiet-btn active" : "quiet-btn"} onClick={() => setWorkOnly((value) => !value)}>
          Trabajo
        </button>
      </div>
      <ScrollList label={workOnly ? "Ruta al trabajo" : "Salidas de Wehrhahn"} resetKey={workOnly ? "work" : "station"}>
        {workOnly
          ? work.journeys.map((journey) => <HomeJourney key={journey.id} journey={journey} now={now} timeZone={timeZone} />)
          : station.departures.map((departure) => (
              <HomeDeparture key={departure.id} departure={departure} now={now} timeZone={timeZone} />
            ))}
        {workOnly && work.journeys.length === 0 && <div className="muted">Sin combinaciones</div>}
        {!workOnly && station.departures.length === 0 && <div className="muted">Sin salidas</div>}
      </ScrollList>
    </section>
  );
}

function HomeDeparture({ departure, now, timeZone }: { departure: Departure; now: Date; timeZone: string }) {
  return (
    <div className={departure.cancelled ? "home-row cancelled" : "home-row"}>
      <div className="display home-line">{departure.line}</div>
      <div className="home-row-body">
        <div>{departure.destination}</div>
        <div className="muted">
          {clock(departure.estimatedAt, timeZone)}
          {departure.platform ? ` · vía ${departure.platform}` : ""}
        </div>
      </div>
      <Minutes minutes={liveMinutes(departure.estimatedAt, now)} delay={departure.delayMinutes} />
    </div>
  );
}

function HomeJourney({ journey, now, timeZone }: { journey: JourneyOption; now: Date; timeZone: string }) {
  const rides = journey.legs.filter((leg) => !leg.walk);
  const lines = rides.map((leg) => leg.line).join(" · ");
  const route = journey.legs
    .filter((leg) => !leg.walk)
    .map((leg) => shortStop(leg.to))
    .filter((part, index, all) => part !== all[index - 1])
    .join(" → ");
  const kind = journey.direct ? "Directo" : journey.transfers === 0 ? "Sin cambio" : `${journey.transfers} cambio`;
  return (
    <div className="home-row">
      <div className="display home-line">{rides[0]?.line ?? "—"}</div>
      <div className="home-row-body">
        <div>{route}</div>
        <div className="muted">
          {lines}
          {` · ${kind}`}
          {` · ${clock(journey.arrivalEstimated, timeZone)}`}
        </div>
      </div>
      <Minutes minutes={liveMinutes(journey.departureEstimated, now)} delay={journey.delayMinutes} />
    </div>
  );
}

function shortStop(name: string): string {
  return name
    .replace(/^Düsseldorf\s+/i, "")
    .replace(/Hauptbahnhof/gi, "Hbf")
    .replace(/\s+Straße$/i, "")
    .replace(/,\s*Hbf$/i, " Hbf");
}

function Minutes({ minutes, delay }: { minutes: number; delay: number }) {
  return (
    <div className="display home-min">
      {minutes}
      {delay > 0 ? <span className="accent">+{delay}</span> : null}
    </div>
  );
}
