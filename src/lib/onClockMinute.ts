import { AppState } from "react-native";

// Copenhagen midnight and duty changes are both on whole UTC minutes.
// Re-read wall time on resume and re-align each tick after delayed timers.
export function onClockMinute(update: (now: Date) => void) {
  let timer: ReturnType<typeof setTimeout>;
  function refresh() {
    clearTimeout(timer);
    const now = new Date();
    timer = setTimeout(refresh, 60_000 - (now.getTime() % 60_000));
    update(now);
  }
  refresh();
  const listener = AppState.addEventListener("change", (state) => {
    if (state === "active") refresh();
  });
  return () => {
    clearTimeout(timer);
    listener.remove();
  };
}
