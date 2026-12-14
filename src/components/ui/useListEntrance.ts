// src/components/ui/useListEntrance.ts
// Lets the first rows of a list fade in one after another when it first shows
// data. Only during a short window: rows that appear later (scrolling, loading
// more, coming back on screen) are not animated, so scrolling never stutters.
import { useCallback, useEffect, useRef } from "react";

const WINDOW_MS = 900;
const MAX_ANIMATED_ROWS = 12;
const STAGGER_MS = 35;

/**
 * @param ready true once the list has its first data
 * @returns the delay for a row's FadeIn, or null when it should just appear
 */
export function useListEntrance(ready: boolean) {
  const state = useRef<"waiting" | "open" | "closed">("waiting");

  if (ready && state.current === "waiting") state.current = "open";

  useEffect(() => {
    if (!ready || state.current !== "open") return;
    const timer = setTimeout(() => {
      state.current = "closed";
    }, WINDOW_MS);
    return () => clearTimeout(timer);
  }, [ready]);

  // Stable function, so lists that memoize their rows don't redraw them all
  return useCallback(
    (index: number): number | null =>
      state.current === "open" && index < MAX_ANIMATED_ROWS ? index * STAGGER_MS : null,
    []
  );
}
