import { useEffect, useMemo, useState } from "react";
import { onClockMinute } from "../../lib/onClockMinute";
import { demoBusinesses } from "./demo";
import { copenhagenDay, readPublished, type Language } from "./directory";
import published from "./published.json";

export function useCatalogue(lang: Language, demo: boolean) {
  const [day, setDay] = useState(() => copenhagenDay());
  useEffect(() => {
    if (demo) return;
    return onClockMinute((now) => setDay(copenhagenDay(now)));
  }, [demo]);
  return useMemo(() => (demo ? demoBusinesses(lang) : readPublished(published, day)), [demo, lang, day]);
}
