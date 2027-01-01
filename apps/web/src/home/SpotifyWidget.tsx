import { useState } from "react";
import type { DashboardSnapshot } from "@home/shared";
import { api } from "../api";

export function SpotifyWidget({
  snap,
  onChange,
  compact = false,
  home = false,
}: {
  snap: DashboardSnapshot;
  onChange: (snap: DashboardSnapshot) => void;
  compact?: boolean;
  home?: boolean;
}) {
  const [devicesOpen, setDevicesOpen] = useState(false);
  const progress = Math.round((snap.spotify.progressMs / Math.max(1, snap.spotify.durationMs)) * 100);
  const cover = /^https?:\/\//i.test(snap.spotify.artwork) ? snap.spotify.artwork : "";
  const run = (action: "play" | "pause" | "next" | "previous" | "volume", volume?: number) => {
    void api.spotifyControl(action, volume).then(() => api.snapshot().then(onChange));
  };
  const moveTo = (deviceId: string) => {
    setDevicesOpen(false);
    void api.spotifyTransfer(deviceId).then(() => api.snapshot().then(onChange));
  };
  return (
    <section className={home ? "card spotify-widget home-spotify" : compact ? "card spotify-widget compact" : "card spotify-widget"}>
      <button
        className="spotify-device-btn"
        aria-label="Altavoces"
        onClick={() => setDevicesOpen((open) => !open)}
      >
        <SpeakerIcon />
      </button>
      <div className="spotify-now">
        {!compact && (
          <div className="art">
            {cover && (
              <img
                src={cover}
                alt=""
                onError={(event) => {
                  event.currentTarget.style.display = "none";
                }}
              />
            )}
          </div>
        )}
        <div className="spotify-copy">
          <div>{snap.spotify.title}</div>
          <div className="muted">{snap.spotify.artist}</div>
        </div>
      </div>
      <div className="progress">
        <span style={{ width: `${progress}%` }} />
      </div>
      <div className={home ? "spotify-bar" : undefined}>
      <div className="spotify-controls">
        {home && (
          <button className="icon-btn" aria-label="Aleatorio" type="button">
            <ShuffleIcon />
          </button>
        )}
        <button className="icon-btn" aria-label="Anterior" onClick={() => run("previous")}>
          <PrevIcon />
        </button>
        <button
          className="icon-btn accent-btn"
          aria-label={snap.spotify.playing ? "Pausa" : "Play"}
          onClick={() => run(snap.spotify.playing ? "pause" : "play")}
        >
          {snap.spotify.playing ? <PauseIcon /> : <PlayIcon />}
        </button>
        <button className="icon-btn" aria-label="Siguiente" onClick={() => run("next")}>
          <NextIcon />
        </button>
        {home ? (
          <button className="icon-btn" aria-label="Repetir" type="button">
            <RepeatIcon />
          </button>
        ) : (
          <>
            <button className="icon-btn" aria-label="Bajar volumen" onClick={() => run("volume", snap.spotify.volume - 5)}>
              <VolDownIcon />
            </button>
            <button className="icon-btn" aria-label="Subir volumen" onClick={() => run("volume", snap.spotify.volume + 5)}>
              <VolUpIcon />
            </button>
          </>
        )}
      </div>
      </div>
      {devicesOpen && (
        <>
          <div className="spotify-menu-backdrop" onClick={() => setDevicesOpen(false)} />
          <div className="spotify-device-menu">
            {!snap.spotify.authorized && (
              // El backend guarda el PKCE y el callback en SQLite: la sesión de Spotify
              // aterriza siempre en dash.ludbig.com, se pulse desde donde se pulse.
              <a href="/api/spotify/auth/start" rel="noreferrer">Conectar Spotify</a>
            )}
            {snap.spotify.devices.map((device) => (
              <button
                key={device.id}
                className={device.active ? "active" : ""}
                onClick={() => moveTo(device.id)}
              >
                <SpeakerIcon />
                {device.name}
              </button>
            ))}
            {snap.spotify.authorized && snap.spotify.devices.length === 0 && <span className="muted">Sin dispositivos</span>}
          </div>
        </>
      )}
    </section>
  );
}

function SpeakerIcon() {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true">
      <path d="M4 10v4h3l4 3V7l-4 3H4z" />
      <path d="M14.5 9.5a3.5 3.5 0 0 1 0 5" />
    </svg>
  );
}

function PrevIcon() {
  return (
    <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true">
      <path d="M6 6v12M18 6l-8 6 8 6z" />
    </svg>
  );
}
function NextIcon() {
  return (
    <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true">
      <path d="M18 6v12M6 6l8 6-8 6z" />
    </svg>
  );
}
function PlayIcon() {
  return (
    <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true">
      <path d="M8 6l10 6-10 6z" />
    </svg>
  );
}
function PauseIcon() {
  return (
    <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true">
      <path d="M8 6v12M16 6v12" />
    </svg>
  );
}
function ShuffleIcon() {
  return (
    <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true">
      <path d="M4 7h3l10 10h3M4 17h3l3-3M14 7h6M17 4l3 3-3 3M17 14l3 3-3 3" />
    </svg>
  );
}
function RepeatIcon() {
  return (
    <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true">
      <path d="M7 7h9a4 4 0 0 1 0 8h-1M17 17H8a4 4 0 0 1 0-8h1" />
      <path d="M15 5l2 2-2 2M9 15l-2 2 2 2" />
    </svg>
  );
}
function VolDownIcon() {
  return (
    <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true">
      <path d="M4 10v4h3l4 3V7L7 10H4zM16 10l4 4M20 10l-4 4" />
    </svg>
  );
}
function VolUpIcon() {
  return (
    <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true">
      <path d="M4 10v4h3l4 3V7L7 10H4zM16 9a4 4 0 0 1 0 6M18.5 7a7 7 0 0 1 0 10" />
    </svg>
  );
}
