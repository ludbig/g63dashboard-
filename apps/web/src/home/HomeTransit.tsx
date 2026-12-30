import { Fragment, useState, type ReactNode } from "react";
import type { DeparturesSnapshot, Departure, JourneyOption } from "@home/shared";
import { clock, liveMinutes } from "../transit/time";
import { ScrollList } from "../transit/ScrollList";
import { statusLabel, translateReason } from "../transit/i18n";
import { useMinuteClock } from "../useMinuteClock";

type DestFilter = "todos" | "wpp" | "aeropuerto" | "cgn" | "koeln";
type ModeFilter = "todos" | "trenes" | "ubahn";

const AIRPORT_RE = /flughafen/i;
const HBF_RE = /\bhbf\b/i;

/** U7x/U8x es Stadtbahn (andén de arriba). S, RE y RB son tren (andén de abajo). Bus y tranvía no entran en esos dos filtros. */
function isUbahn(line: string, product?: string): boolean {
  if (product && /u-bahn|stadtbahn/i.test(product)) return true;
  return /^u\d/i.test(line.trim());
}

function isTrain(line: string, product?: string): boolean {
  if (isUbahn(line, product)) return false;
  if (product && /bus|tram|stra(ss|ß)enbahn/i.test(product)) return false;
  if (product && /s-bahn|regional|zug|intercity|national express|eurobahn|regiobahn/i.test(product)) return true;
  return /^(S\d|RE|RB|IRE|IC|ICE|EC|FLX|NX)/i.test(line.trim());
}

export function HomeTransit({
  station,
  work,
  koeln,
  cgn,
  timeZone,
}: {
  station: DeparturesSnapshot;
  work: DeparturesSnapshot;
  koeln: DeparturesSnapshot;
  cgn: DeparturesSnapshot;
  timeZone: string;
}) {
  const [dest, setDest] = useState<DestFilter>("todos");
  const [mode, setMode] = useState<ModeFilter>("todos");
  const [openId, setOpenId] = useState<string | null>(null);
  const now = useMinuteClock();

  const modeOk = (line: string, product?: string) =>
    mode === "todos" || (mode === "ubahn" ? isUbahn(line, product) : isTrain(line, product));
  // DUS (Flughafen Terminal) tiene directo desde Wehrhahn: el chip Aeropuerto filtra esas salidas.
  // Colonia/Bonn no tiene directo: chip propio con las combinaciones del board `cgn`.
  const visibleDepartures =
    dest === "todos" || dest === "aeropuerto"
      ? station.departures.filter(
          (departure) =>
            modeOk(departure.line, departure.product) &&
            (dest === "todos" || AIRPORT_RE.test(departure.destination)),
        )
      : [];
  // WPP, Köln y Köln/Bonn no suelen tener directo desde Wehrhahn: se buscan combinaciones.
  const journeyBoard = dest === "wpp" ? work : dest === "koeln" ? koeln : dest === "cgn" ? cgn : null;
  const journeys = journeyBoard
    ? journeyBoard.journeys
        .filter((journey) => {
          if (mode === "todos") return true;
          const first = journey.legs.find((leg) => !leg.walk);
          return first ? modeOk(first.line) : false;
        })
        .sort((a, b) => Date.parse(a.departureEstimated) - Date.parse(b.departureEstimated))
    : [];

  return (
    <section className="card home-transit">
      <div className="home-transit-head">
        <div className="wehrhahn-id">
          <span className="wehrhahn-icon">
            <TrainIcon />
          </span>
          <span>
            <span className="display wehrhahn-title">Wehrhahn</span>
            <span className="muted wehrhahn-sub">Salidas</span>
          </span>
        </div>
        <div className="transit-filters" role="group" aria-label="Filtros de salidas">
          <FilterChip active={dest === "todos"} onClick={() => setDest("todos")}>
            Todos
          </FilterChip>
          <FilterChip active={dest === "wpp"} onClick={() => setDest("wpp")}>
            <BriefcaseIcon /> WPP
          </FilterChip>
          <FilterChip active={dest === "aeropuerto"} onClick={() => setDest("aeropuerto")}>
            <PlaneIcon /> Aeropuerto
          </FilterChip>
          <FilterChip active={dest === "cgn"} onClick={() => setDest("cgn")}>
            <PlaneIcon /> Köln/Bonn
          </FilterChip>
          <FilterChip active={dest === "koeln"} onClick={() => setDest("koeln")}>
            Köln
          </FilterChip>
          <span className="filter-sep" aria-hidden="true" />
          <FilterChip
            active={mode === "trenes"}
            onClick={() => setMode(mode === "trenes" ? "todos" : "trenes")}
          >
            <TrainIcon /> Trenes
          </FilterChip>
          <FilterChip
            active={mode === "ubahn"}
            onClick={() => setMode(mode === "ubahn" ? "todos" : "ubahn")}
          >
            <UbahnIcon /> U-Bahn
          </FilterChip>
        </div>
      </div>
      <div className="home-head muted" aria-hidden="true">
        <span />
        <span>Destino</span>
        <span>Vía</span>
        <span>Prevista</span>
        <span>Estimada</span>
        <span>Retraso</span>
        <span />
      </div>
      <ScrollList
        label={
          journeyBoard
            ? `Combinaciones a ${journeyBoard.preset.destinationName ?? "destino"}`
            : dest === "aeropuerto"
              ? "Aeropuerto DUS: salidas directas"
              : "Salidas de Wehrhahn"
        }
        resetKey={`${dest}:${mode}:${station.updatedAt}:${journeyBoard?.updatedAt ?? ""}`}
      >
        {[
          ...visibleDepartures.map((departure) => ({
            at: Date.parse(departure.estimatedAt),
            node: (
              <Fragment key={`d-${departure.id}`}>
                <HomeDeparture
                  departure={departure}
                  timeZone={timeZone}
                  open={openId === departure.id}
                  onToggle={() => setOpenId(openId === departure.id ? null : departure.id)}
                />
                {openId === departure.id && <DepartureDetail departure={departure} now={now} timeZone={timeZone} />}
              </Fragment>
            ),
          })),
          ...journeys.map((journey) => ({
            at: Date.parse(journey.departureEstimated),
            node: <HomeJourney key={`j-${journey.id}`} journey={journey} timeZone={timeZone} />,
          })),
        ]
          .sort((a, b) => a.at - b.at)
          .map((entry) => entry.node)}
        {visibleDepartures.length + journeys.length === 0 && (
          <div className="muted">{journeyBoard ? "Sin combinaciones" : "Sin salidas con ese filtro"}</div>
        )}
      </ScrollList>
    </section>
  );
}

function FilterChip({ active, onClick, children }: { active: boolean; onClick: () => void; children: ReactNode }) {
  return (
    <button className={active ? "chip active" : "chip"} aria-pressed={active} onClick={onClick}>
      {children}
    </button>
  );
}

function HomeDeparture({
  departure,
  timeZone,
  open,
  onToggle,
}: {
  departure: Departure;
  timeZone: string;
  open: boolean;
  onToggle: () => void;
}) {
  return (
    <div
      className={open ? "home-row open" : "home-row"}
      data-cancelled={departure.cancelled || undefined}
      role="button"
      tabIndex={0}
      aria-expanded={open}
      onClick={onToggle}
      onKeyDown={(event) => {
        if (event.key === "Enter" || event.key === " ") onToggle();
      }}
    >
      <div className={isUbahn(departure.line, departure.product) ? "display home-line ubahn" : "display home-line"}>
        {departure.line}
      </div>
      <div className="home-row-dest">
        <span>{departure.destination}</span>
        {departure.cancelled ? (
          <span className="row-flag" title="Cancelado">
            <CancelledIcon />
          </span>
        ) : AIRPORT_RE.test(departure.destination) ? (
          <span className="row-flag">
            <PlaneIcon />
          </span>
        ) : HBF_RE.test(departure.destination) ? (
          <span className="row-flag">
            <StationIcon />
          </span>
        ) : null}
      </div>
      <div className="muted home-row-via">
        {departure.platform ? `vía ${departure.platform}` : ""}
      </div>
      <div className="muted home-row-plan">{clock(departure.plannedAt, timeZone)}</div>
      <div className="home-row-est">
        {departure.cancelled ? "—" : clock(departure.estimatedAt, timeZone)}
      </div>
      <div className="home-row-delay">
        {!departure.cancelled && departure.delayMinutes > 0 ? (
          <span className="accent">+{departure.delayMinutes}</span>
        ) : null}
      </div>
      <span className={open ? "home-caret open" : "home-caret"} aria-hidden="true">
        <ChevronIcon />
      </span>
    </div>
  );
}

function DepartureDetail({ departure, now, timeZone }: { departure: Departure; now: Date; timeZone: string }) {
  const status = statusLabel(departure);
  const delayed = !departure.cancelled && departure.delayMinutes > 0;
  return (
    <div className="home-detail">
      <div className={departure.cancelled ? "home-status cancelled" : delayed ? "home-status delayed" : "home-status"}>
        {status}
      </div>
      {departure.terminatesAt && (
        <div className="home-reason">
          {departure.cancelled
            ? `Termina su recorrido en ${departure.terminatesAt}: no llega a ${departure.destination}.`
            : `Termina su recorrido en ${departure.terminatesAt}.`}
        </div>
      )}
      {departure.reasons?.map((reason) => (
        <div className="home-reason" key={reason}>
          · {translateReason(reason)}
        </div>
      ))}
      <div className="muted home-detail-meta">
        {departure.origin ? `${departure.origin} → ${departure.destination}` : departure.destination}
        {` · prevista ${clock(departure.plannedAt, timeZone)}`}
        {` · estimada ${clock(departure.estimatedAt, timeZone)}`}
        {` · sale en ${liveMinutes(departure.estimatedAt, now)} min`}
        {departure.platform ? ` · vía ${departure.platform}` : ""}
      </div>
    </div>
  );
}

function HomeJourney({ journey, timeZone }: { journey: JourneyOption; timeZone: string }) {
  const rides = journey.legs.filter((leg) => !leg.walk);
  const firstLine = rides[0]?.line ?? "";
  const firstPlatform = rides[0]?.platform;
  const lines = rides.map((leg) => leg.line).join(" · ");
  const route = journey.legs
    .filter((leg) => !leg.walk)
    .map((leg) => shortStop(leg.to))
    .filter((part, index, all) => part !== all[index - 1])
    .join(" → ");
  const kind = journey.direct ? "Directo" : journey.transfers === 0 ? "Sin cambio" : `${journey.transfers} cambio`;
  return (
    <div className="home-row">
      <div className={isUbahn(firstLine) ? "display home-line ubahn" : "display home-line"}>{firstLine || "—"}</div>
      <div className="home-row-dest">
        <span>{route}</span>
        {AIRPORT_RE.test(route) && (
          <span className="row-flag">
            <PlaneIcon />
          </span>
        )}
        <span className="muted home-journey-kind">
          {lines} · {kind} · llega {clock(journey.arrivalEstimated, timeZone)}
        </span>
      </div>
      <div className="muted home-row-via">{firstPlatform ? `vía ${firstPlatform}` : ""}</div>
      <div className="muted home-row-plan">{clock(journey.departurePlanned, timeZone)}</div>
      <div className="home-row-est">{clock(journey.departureEstimated, timeZone)}</div>
      <div className="home-row-delay">
        {journey.delayMinutes > 0 ? <span className="accent">+{journey.delayMinutes}</span> : null}
      </div>
      <span className="home-caret" aria-hidden="true">
        <ChevronIcon />
      </span>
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


const ICON = { width: 16, height: 16, viewBox: "0 0 24 24", fill: "none", stroke: "currentColor", strokeWidth: 2 } as const;

function TrainIcon() {
  return (
    <svg {...ICON} aria-hidden="true">
      <rect x="5" y="3" width="14" height="13" rx="3" />
      <path d="M5 10h14" />
      <circle cx="9" cy="13.2" r="0.4" fill="currentColor" />
      <circle cx="15" cy="13.2" r="0.4" fill="currentColor" />
      <path d="M8 16l-2 4M16 16l2 4" />
    </svg>
  );
}

function UbahnIcon() {
  return (
    <svg {...ICON} aria-hidden="true">
      <rect x="4" y="4" width="16" height="16" rx="4" />
      <path d="M9 8.5v4a3 3 0 0 0 6 0v-4" />
    </svg>
  );
}

function PlaneIcon() {
  return (
    <svg {...ICON} aria-hidden="true">
      <path d="M10.5 3.5 12 2l1.5 1.5V9l8 4.5v1.8l-8-2.2v4.3l2 1.6v1.5L12 19.5l-3.5 1v-1.5l2-1.6v-4.3l-8 2.2v-1.8L10.5 9z" />
    </svg>
  );
}

function BriefcaseIcon() {
  return (
    <svg {...ICON} aria-hidden="true">
      <rect x="3" y="7" width="18" height="13" rx="2" />
      <path d="M9 7V5a1.5 1.5 0 0 1 1.5-1.5h3A1.5 1.5 0 0 1 15 5v2M3 12h18" />
    </svg>
  );
}

function StationIcon() {
  return (
    <svg {...ICON} aria-hidden="true">
      <rect x="5" y="8" width="14" height="13" rx="1" />
      <path d="M9 21v-4h6v4M8 4h8l1 4H7z" />
    </svg>
  );
}

function CancelledIcon() {
  return (
    <svg {...ICON} aria-hidden="true">
      <circle cx="12" cy="12" r="9" />
      <path d="M5.6 5.6 18.4 18.4" />
    </svg>
  );
}

function ChevronIcon() {
  return (
    <svg {...ICON} aria-hidden="true">
      <path d="m6 9 6 6 6-6" />
    </svg>
  );
}
