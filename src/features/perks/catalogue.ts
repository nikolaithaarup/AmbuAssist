import { useEffect, useMemo, useState } from "react";
import { AppState } from "react-native";
import { demoBusinesses } from "./demo";
import { copenhagenDay, readPublished, type Language } from "./directory";
import published from "./published.json";

export function useCatalogue(lang: Language, demo: boolean) {
  const [day, setDay] = useState(() => copenhagenDay());
  useEffect(() => {
    if (demo) return;
    let timer: ReturnType<typeof setTimeout>;
    function refresh() {
      clearTimeout(timer);
      setDay(copenhagenDay());
      // The next UTC minute also catches Copenhagen midnight, including DST changes.
      timer = setTimeout(refresh, 60_000 - (Date.now() % 60_000));
    }
    refresh();
    const listener = AppState.addEventListener("change", refresh);
    return () => {
      clearTimeout(timer);
      listener.remove();
    };
  }, [demo]);
  return useMemo(() => (demo ? demoBusinesses(lang) : readPublished(published, day)), [demo, lang, day]);
}
