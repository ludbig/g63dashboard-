import { useState } from "react";
import type { TodoItem, TodoSnapshot } from "@home/shared";
import { api } from "../api";

export function HomeTasks({
  todos,
  timeZone,
  onChange,
}: {
  todos: TodoSnapshot;
  timeZone: string;
  onChange: (todos: TodoSnapshot) => void;
}) {
  const [filter, setFilter] = useState<"open" | "done">("open");
  const items = todos.items.filter((item) => (filter === "open" ? !item.done : item.done));
  return (
    <section className="card home-tasks">
      <div className="home-tasks-head">
        <div className="display home-tasks-title">Tareas</div>
        <div className="home-tasks-filters">
          <button className={filter === "open" ? "task-pill active" : "task-pill"} onClick={() => setFilter("open")}>
            Pendientes
          </button>
          <button className={filter === "done" ? "task-pill active" : "task-pill"} onClick={() => setFilter("done")}>
            Hechas
          </button>
        </div>
      </div>
      <div className="home-tasks-list">
        {items.length === 0 && <div className="muted">{filter === "open" ? "Nada pendiente" : "Nada hecho"}</div>}
        {items.map((item) => (
          <button
            key={item.id}
            className={item.done ? "home-task done" : "home-task"}
            onClick={() => void api.toggleTodo(item.id).then(onChange)}
          >
            <span className="home-task-title">
              <span className={item.done ? "task-check done" : "task-check"} aria-hidden="true" />
              {item.title}
            </span>
            <span className="muted">{dueLabel(item, timeZone)}</span>
          </button>
        ))}
      </div>
    </section>
  );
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
