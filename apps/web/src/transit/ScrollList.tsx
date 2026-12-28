import { useEffect, useRef, type ReactNode } from "react";

export function ScrollList({ children, label, resetKey }: { children: ReactNode; label: string; resetKey: string }) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (ref.current) ref.current.scrollTop = 0;
  }, [resetKey]);
  return (
    <div ref={ref} className="transit-scroll" aria-label={label}>
      {children}
    </div>
  );
}
