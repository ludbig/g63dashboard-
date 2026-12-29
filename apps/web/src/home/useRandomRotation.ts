import { useEffect, useState } from "react";

/** Rota cada `ms` a un índice aleatorio ≠ actual. Devuelve 0 si count === 0. */
export function useRandomRotation(count: number, active: boolean, ms = 8000): number {
  const [index, setIndex] = useState(0);
  useEffect(() => {
    if (!active || count <= 1) return;
    const timer = window.setInterval(() => {
      setIndex((cur) => {
        let next = cur;
        while (next === cur) next = Math.floor(Math.random() * count);
        return next;
      });
    }, ms);
    return () => window.clearInterval(timer);
  }, [active, count, ms]);
  return count === 0 ? 0 : Math.min(index, count - 1);
}
