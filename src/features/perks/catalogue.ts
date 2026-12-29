import { useEffect, useMemo, useState } from "react";
import { onClockMinute } from "../../lib/onClockMinute";
import { copenhagenDay, readPublished } from "./directory";
import published from "./published.json";

export function useCatalogue() {
  const [day, setDay] = useState(() => copenhagenDay());
  useEffect(() => {
    return onClockMinute((now) => setDay(copenhagenDay(now)));
  }, []);
  return useMemo(() => ({ shops: readPublished(published, day, true), today: day }), [day]);
}
