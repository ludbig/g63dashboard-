import { useState } from "react";
import type { DeparturesSnapshot } from "@home/shared";
import { DepartureRow } from "../transit/DepartureRow";
import { JourneyRow } from "../transit/JourneyRow";
import { ScrollList } from "../transit/ScrollList";

export function HomeTransit({
  station,
  work,
  now,
  timeZone,
}: {
  station: DeparturesSnapshot;
  work: DeparturesSnapshot;
  now: Date;
  timeZone: string;
}) {
  const [workOnly, setWorkOnly] = useState(false);
  const board = workOnly ? work : station;
  return (
    <section className="card home-transit">
      <div className="home-transit-head">
        <div>
          <div className="muted">{workOnly ? "Trabajo" : "Wehrhahn"}</div>
          <div className="muted">{board.stale ? "Sin actualizar" : `${board.departures.length || board.journeys.length} servicios`}</div>
        </div>
        <button className={workOnly ? "chip active" : "chip"} onClick={() => setWorkOnly((value) => !value)}>
          Trabajo
        </button>
      </div>
      <ScrollList label={workOnly ? "Ruta al trabajo" : "Salidas de Wehrhahn"} resetKey={workOnly ? "work" : "station"}>
        {workOnly
          ? work.journeys.map((journey) => <JourneyRow key={journey.id} journey={journey} now={now} timeZone={timeZone} />)
          : station.departures.map((departure) => (
              <DepartureRow key={departure.id} departure={departure} now={now} timeZone={timeZone} />
            ))}
        {workOnly && work.journeys.length === 0 && <div className="muted">Sin combinaciones</div>}
        {!workOnly && station.departures.length === 0 && <div className="muted">Sin salidas</div>}
      </ScrollList>
    </section>
  );
}
