"use client";

import { useEffect, useState } from "react";

/**
 * Returns a value only after it has stopped changing for `delay` ms.
 * Useful for search inputs that will later hit a real API.
 */
export function useDebouncedValue<T>(value: T, delay = 350): T {
  const [debouncedValue, setDebouncedValue] = useState(value);

  useEffect(() => {
    const timeout = window.setTimeout(() => setDebouncedValue(value), delay);
    return () => window.clearTimeout(timeout);
  }, [value, delay]);

  return debouncedValue;
}
