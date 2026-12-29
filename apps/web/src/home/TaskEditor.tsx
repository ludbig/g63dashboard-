import { useState } from "react";
import type { DashboardSnapshot, TodoItem, TodoSnapshot } from "@home/shared";
import { api } from "../api";

// Interfaz de gestión de tareas: crear (con vencimiento opcional), renombrar (tap en el título),
// editar vencimiento (tap en la fecha), borrar y completar. Cada acción va a la API y
// re-sincroniza el snapshot (mismo patrón que el resto del panel).
export function TaskEditor({
  todos,
  timeZone,
  onSync,
}: {
  todos: TodoSnapshot;
  timeZone: string;
  onSync: (snap: DashboardSnapshot) => void;
}) {
  const [draft, setDraft] = useState("");
  const [due, setDue] = useState("");
  const [editing, setEditing] = useState<{ id: string; field: "title" | "due"; value: string } | null>(null);
  const refresh = () => void api.snapshot().then(onSync);
  return (
    <div className="task-editor">
      <form
        className="task-add"
        onSubmit={(event) => {
          event.preventDefault();
          if (!draft.trim()) return;
          void api.addTodo(draft, due ? new Date(due).toISOString() : null).then(refresh);
          setDraft("");
          setDue("");
        }}
      >
        <input
          className="task-input grow"
          value={draft}
          onChange={(event) => setDraft(event.target.value)}
          placeholder="Nueva tarea"
          aria-label="Nueva tarea"
        />
        <input
          className="task-input task-due-input"
          type="datetime-local"
          value={due}
          onChange={(event) => setDue(event.target.value)}
          aria-label="Vencimiento (opcional)"
        />
        <button className="task-add-btn" type="submit" aria-label="Añadir">
          +
        </button>
      </form>
      <div className="task-rows">
        {todos.items.length === 0 && <div className="muted">Sin tareas. Añade la primera.</div>}
        {todos.items.map((item) => (
          <TaskRow key={item.id} item={item} timeZone={timeZone} editing={editing} setEditing={setEditing} onDone={refresh} />
        ))}
      </div>
    </div>
  );
}

function TaskRow({
  item,
  timeZone,
  editing,
  setEditing,
  onDone,
}: {
  item: TodoItem;
  timeZone: string;
  editing: { id: string; field: "title" | "due"; value: string } | null;
  setEditing: (next: { id: string; field: "title" | "due"; value: string } | null) => void;
  onDone: () => void;
}) {
  const isEditingTitle = editing?.id === item.id && editing.field === "title";
  const isEditingDue = editing?.id === item.id && editing.field === "due";
  const commit = () => {
    if (!editing) return;
    if (editing.field === "title") {
      const title = editing.value.trim();
      if (title && title !== item.title) void api.updateTodo(item.id, { title }).then(onDone);
    } else {
      const dueAt = editing.value ? new Date(editing.value).toISOString() : null;
      if (dueAt !== (item.dueAt ? toLocalInput(item.dueAt) : null)) void api.updateTodo(item.id, { dueAt }).then(onDone);
    }
    setEditing(null);
  };
  return (
    <div className={item.done ? "task-row done" : "task-row"}>
      <button
        className={item.done ? "task-check done" : "task-check"}
        aria-label={item.done ? "Marcar pendiente" : "Marcar hecha"}
        onClick={() => void api.toggleTodo(item.id).then(onDone)}
      />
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
        <button className="task-title" onClick={() => setEditing({ id: item.id, field: "title", value: item.title })} title="Toca para renombrar">
          {item.title}
        </button>
      )}
      {isEditingDue ? (
        <input
          className="task-input task-due-input"
          type="datetime-local"
          autoFocus
          value={editing.value}
          onChange={(event) => setEditing({ id: item.id, field: "due", value: event.target.value })}
          onBlur={commit}
          onKeyDown={(event) => {
            if (event.key === "Enter") commit();
            if (event.key === "Escape") setEditing(null);
          }}
        />
      ) : (
        <button
          className="muted task-due"
          onClick={() => setEditing({ id: item.id, field: "due", value: item.dueAt ? toLocalInput(item.dueAt) : "" })}
          title="Toca para fijar vencimiento"
        >
          {dueLabel(item, timeZone) || "sin fecha"}
        </button>
      )}
      <button className="task-del" aria-label={`Borrar ${item.title}`} onClick={() => void api.deleteTodo(item.id).then(onDone)}>
        ×
      </button>
    </div>
  );
}

// datetime-local espera "YYYY-MM-DDTHH:MM"; mostramos el instante de la tarea tal cual lo interpreta
// el navegador del marco/teléfono (zona local del dispositivo).
function toLocalInput(iso: string): string {
  const date = new Date(iso);
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

function dueLabel(item: TodoItem, timeZone: string): string {
  if (!item.dueAt) return "";
  const due = new Date(item.dueAt);
  const today = dayKey(new Date(), timeZone);
  const tomorrow = dayKey(new Date(Date.now() + 86_400_000), timeZone);
  const key = dayKey(due, timeZone);
  const time = new Intl.DateTimeFormat("es-ES", { timeZone, hour: "2-digit", minute: "2-digit", hour12: false }).format(due);
  if (key === today) return `Hoy ${time}`;
  if (key === tomorrow) return `Mañana ${time}`;
  const date = new Intl.DateTimeFormat("es-ES", { timeZone, day: "numeric", month: "short" }).format(due);
  return `${date} ${time}`;
}

function dayKey(date: Date, timeZone: string): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone, year: "numeric", month: "2-digit", day: "2-digit" }).format(date);
}
