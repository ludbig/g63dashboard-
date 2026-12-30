import { useState } from "react";
import type { CountdownItem, CountdownSnapshot, DashboardSnapshot } from "@home/shared";
import { api } from "../api";

// Gestión de cuentas atrás (Agenda): crear (título + fecha), renombrar (tap en título),
// cambiar fecha (tap en la fecha), borrar. Mismo patrón de API+snapshot que TaskEditor.
export function CountdownEditor({
  countdowns,
  onSync,
}: {
  countdowns: CountdownSnapshot;
  onSync: (snap: DashboardSnapshot) => void;
}) {
  const [draft, setDraft] = useState("");
  const [date, setDate] = useState("");
  const [editing, setEditing] = useState<{ id: string; field: "title" | "date"; value: string } | null>(null);
  const refresh = () => void api.snapshot().then(onSync);
  return (
    <div className="task-editor">
      <form
        className="task-add"
        onSubmit={(event) => {
          event.preventDefault();
          if (!draft.trim() || !date) return;
          void api.addCountdown(draft, date).then(refresh);
          setDraft("");
          setDate("");
        }}
      >
        <input
          className="task-input grow"
          value={draft}
          onChange={(event) => setDraft(event.target.value)}
          placeholder="Nueva cuenta atrás"
          aria-label="Nueva cuenta atrás"
        />
        <input
          className="task-input task-due-input"
          type="date"
          value={date}
          onChange={(event) => setDate(event.target.value)}
          aria-label="Fecha"
        />
        <button className="task-add-btn" type="submit" aria-label="Añadir">
          +
        </button>
      </form>
      <div className="task-rows">
        {countdowns.items.length === 0 && <div className="muted">Sin cuentas atrás. Añade la primera.</div>}
        {countdowns.items.map((item) => (
          <CountdownRow key={item.id} item={item} editing={editing} setEditing={setEditing} onDone={refresh} />
        ))}
      </div>
    </div>
  );
}

function CountdownRow({
  item,
  editing,
  setEditing,
  onDone,
}: {
  item: CountdownItem;
  editing: { id: string; field: "title" | "date"; value: string } | null;
  setEditing: (next: { id: string; field: "title" | "date"; value: string } | null) => void;
  onDone: () => void;
}) {
  const isEditingTitle = editing?.id === item.id && editing.field === "title";
  const isEditingDate = editing?.id === item.id && editing.field === "date";
  const commit = () => {
    if (!editing) return;
    if (editing.field === "title") {
      const title = editing.value.trim();
      if (title && title !== item.title) void api.updateCountdown(item.id, { title }).then(onDone);
    } else if (editing.value && editing.value !== item.date) {
      void api.updateCountdown(item.id, { date: editing.value }).then(onDone);
    }
    setEditing(null);
  };
  return (
    <div className="task-row">
      {isEditingTitle ? (
        <input
          className="task-input grow"
          autoFocus
          value={editing.value}
          onChange={(event) => setEditing({ id: item.id, field: "title", value: event.target.value })}
          onBlur={commit}
          onKeyDown={(event) => {
            if (event.key === "Enter") commit();
            if (event.key === "Escape") setEditing(null);
          }}
        />
      ) : (
        <button className="task-title grow" onClick={() => setEditing({ id: item.id, field: "title", value: item.title })} title="Toca para renombrar">
          {item.title}
        </button>
      )}
      {isEditingDate ? (
        <input
          className="task-input task-due-input"
          type="date"
          autoFocus
          value={editing.value}
          onChange={(event) => setEditing({ id: item.id, field: "date", value: event.target.value })}
          onBlur={commit}
          onKeyDown={(event) => {
            if (event.key === "Enter") commit();
            if (event.key === "Escape") setEditing(null);
          }}
        />
      ) : (
        <button
          className="muted task-due"
          onClick={() => setEditing({ id: item.id, field: "date", value: item.date })}
          title="Toca para cambiar la fecha"
        >
          {formatDate(item.date)}
        </button>
      )}
      <span className="display countdown-days">{item.daysRemaining} d</span>
      <button className="task-delete" aria-label="Borrar" onClick={() => void api.deleteCountdown(item.id).then(onDone)}>
        ×
      </button>
    </div>
  );
}

function formatDate(date: string): string {
  return new Intl.DateTimeFormat("es-ES", { day: "2-digit", month: "short", year: "numeric" }).format(new Date(`${date}T12:00:00Z`)).replace(".", "");
}
