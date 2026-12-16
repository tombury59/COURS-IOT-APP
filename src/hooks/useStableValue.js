import { useEffect, useState } from 'react';

// Returns `value` only once it has stayed the same for `delayMs`.
// Used for status labels: transient states that last a few milliseconds
// (e.g. "connected" just before the retained "offline" arrives) are never shown.
// The first value is returned immediately.
export function useStableValue(value, delayMs = 700) {
  const [stable, setStable] = useState(value);

  useEffect(() => {
    if (value === stable) return undefined;
    const id = setTimeout(() => setStable(value), delayMs);
    return () => clearTimeout(id);
  }, [value, stable, delayMs]);

  return stable;
}
