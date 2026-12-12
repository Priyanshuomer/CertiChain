import { useEffect, useState } from "react";

/** True after the first client render — gate browser-only reads. */
export function useMounted() {
  const [mounted, setMounted] = useState(false);
  useEffect(() => setMounted(true), []);
  return mounted;
}
