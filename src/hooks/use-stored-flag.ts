import { useCallback, useEffect, useState } from "react";

/** An on/off choice remembered in this browser (e.g. a folded menu). Off until it's read. */
export function useStoredFlag(key: string) {
  const [on, setOn] = useState(false);
  useEffect(() => setOn(localStorage.getItem(key) === "1"), [key]);
  const set = useCallback(
    (next: boolean) => {
      setOn(next);
      localStorage.setItem(key, next ? "1" : "0");
    },
    [key],
  );
  return [on, set] as const;
}
