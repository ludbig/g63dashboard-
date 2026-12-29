import { useEffect, useState } from "react";

export function useMinuteClock(): Date {
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    let timer = 0;
    const arm = () => {
      const wait = 60_000 - (Date.now() % 60_000) + 40;
      timer = window.setTimeout(() => {
        setNow(new Date());
        arm();
      }, wait);
    };
    arm();
    return () => window.clearTimeout(timer);
  }, []);
  return now;
}
