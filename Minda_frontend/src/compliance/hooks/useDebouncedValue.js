import { useEffect, useState } from "react";

// Tiny local debounce so the module doesn't depend on a host hook.
export const useDebouncedValue = (value, delay = 500) => {
  const [debounced, setDebounced] = useState(value ?? "");
  useEffect(() => {
    const t = setTimeout(() => setDebounced(value ?? ""), delay);
    return () => clearTimeout(t);
  }, [value, delay]);
  return debounced;
};
