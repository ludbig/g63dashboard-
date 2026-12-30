import { useRef, useState } from "react";
import { api } from "../api";

// Botones «Llamar a Pedro / Llamar a Giulia» de la vista Casa: disparan el Worker localizador
// (Twilio) vía POST /api/calls/:who. Los números viven solo en secrets del Worker.
const PHONES = [
  { who: "pedro" as const, label: "Llamar a Pedro" },
  { who: "giulia" as const, label: "Llamar a Giulia" },
];

export function CallButtons() {
  const [busy, setBusy] = useState<"pedro" | "giulia" | null>(null);
  const [note, setNote] = useState<{ who: string; text: string; bad: boolean } | null>(null);
  const timer = useRef<number | undefined>(undefined);

  const flash = (who: string, text: string, bad: boolean) => {
    setNote({ who, text, bad });
    window.clearTimeout(timer.current);
    timer.current = window.setTimeout(() => setNote(null), 4000);
  };

  const call = (who: "pedro" | "giulia") => {
    if (busy) return;
    setBusy(who);
    void api
      .callPhone(who)
      .then((res) =>
        res.ok
          ? flash(who, "Llamando… el móvil debería sonar", false)
          : flash(who, res.error ?? "No se pudo llamar", true),
      )
      .catch(() => flash(who, "No se pudo llamar", true))
      .finally(() => setBusy(null));
  };

  return (
    <div className="call-buttons">
      {PHONES.map((phone) => (
        <button
          key={phone.who}
          className="call-btn"
          disabled={busy !== null}
          onClick={() => call(phone.who)}
          aria-label={phone.label}
        >
          <PhoneIcon />
          <span>{busy === phone.who ? "Llamando…" : phone.label}</span>
        </button>
      ))}
      {note && (
        <div className={note.bad ? "call-note bad" : "call-note"} data-who={note.who}>
          {note.text}
        </div>
      )}
    </div>
  );
}

function PhoneIcon() {
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
      <path d="M5 4h4l2 5-2.5 1.5a11 11 0 0 0 5 5L15 13l5 2v4a2 2 0 0 1-2 2A16 16 0 0 1 3 6a2 2 0 0 1 2-2Z" />
      <path d="M15 4.5c1.2.9 2 2.3 2 3.9M17.5 3c2 1.4 3.3 3.7 3.5 6.3" opacity="0.85" />
    </svg>
  );
}
