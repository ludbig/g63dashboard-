import { useEffect, useState } from "react";
import type { DeparturesSnapshot, TransitStop } from "@home/shared";
import { api } from "../api";
import { DepartureRow } from "./DepartureRow";
import { JourneyRow } from "./JourneyRow";
import { PresetBar } from "./PresetBar";
import { ScrollList } from "./ScrollList";

export function TransitPanel({
  board,
  timeZone,
  onBoard,
  onClose,
}: {
  board: DeparturesSnapshot;
  timeZone: string;
  onBoard: (board: DeparturesSnapshot) => void;
  onClose?: () => void;
}) {
  const [adding, setAdding] = useState(false);
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    const timer = window.setInterval(() => setNow(new Date()), 10_000);
    return () => window.clearInterval(timer);
  }, []);
  return (
    <section className="card transit-panel">
      <div className="transit-head">
        <div>
          <div className="muted">{board.stopName}</div>
          <div className="muted">
            {board.stale ? "Sin actualizar" : `Cada ${board.refreshSeconds} s`}
            {board.mode === "journeys" ? " · combinaciones" : " · salidas"}
          </div>
        </div>
        <div className="transit-actions">
          <button className="chip" onClick={() => setAdding((open) => !open)}>
            Preset
          </button>
          {onClose && (
            <button className="chip" onClick={onClose}>
              Cerrar
            </button>
          )}
        </div>
      </div>
      <PresetBar
        presets={board.presets}
        activeId={board.preset.id}
        onActivate={(id) => {
          void api.activatePreset(id).then(onBoard);
        }}
      />
      {adding && (
        <PresetForm
          onSaved={(next) => {
            onBoard(next);
            setAdding(false);
          }}
        />
      )}
      <ScrollList label="Próximos servicios" resetKey={`${board.preset.id}:${board.updatedAt}`}>
        {board.mode === "journeys"
          ? board.journeys.map((journey) => (
              <JourneyRow key={journey.id} journey={journey} now={now} timeZone={timeZone} />
            ))
          : board.departures.map((departure) => (
              <DepartureRow key={departure.id} departure={departure} now={now} timeZone={timeZone} />
            ))}
        {board.mode === "journeys" && board.journeys.length === 0 && <div className="muted">Sin combinaciones</div>}
        {board.mode === "departures" && board.departures.length === 0 && <div className="muted">Sin salidas</div>}
      </ScrollList>
    </section>
  );
}

function PresetForm({ onSaved }: { onSaved: (board: DeparturesSnapshot) => void }) {
  const [name, setName] = useState("");
  const [query, setQuery] = useState("");
  const [stops, setStops] = useState<TransitStop[]>([]);
  return (
    <form
      className="preset-form"
      onSubmit={(event) => {
        event.preventDefault();
        void api.searchStops(query).then((result) => setStops(result.stops));
      }}
    >
      <input value={name} onChange={(event) => setName(event.target.value)} placeholder="Nombre, p. ej. trabajo" />
      <input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Estación de destino" />
      <button className="chip" type="submit">
        Buscar
      </button>
      <div className="preset-results">
        {stops.map((stop) => (
          <button
            key={stop.id}
            type="button"
            className="chip"
            onClick={() => {
              if (!name.trim()) return;
              void api.createPreset({ name, destinationStopId: stop.id, destinationName: stop.name }).then(() =>
                api.departures().then(onSaved),
              );
            }}
          >
            {stop.name}
          </button>
        ))}
      </div>
    </form>
  );
}
