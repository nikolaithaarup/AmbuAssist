import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from "react";
import { useFocusEffect } from "expo-router";
import { AppState } from "react-native";
import { arrestStore } from "../../services/cardiacResusStorage";

export function useArrestSession() {
  const snapshot = useSyncExternalStore(arrestStore.subscribe, arrestStore.snapshot, arrestStore.snapshot);
  const focus = useRef(0);

  useFocusEffect(
    useCallback(() => {
      ++focus.current;
      arrestStore.expire();
      return () => {
        ++focus.current;
      };
    }, []),
  );
  useEffect(() => {
    const awake = () => arrestStore.expire();
    const subscription = AppState.addEventListener("change", awake);
    if (typeof document !== "undefined") document.addEventListener("visibilitychange", awake);
    return () => {
      subscription.remove();
      if (typeof document !== "undefined") document.removeEventListener("visibilitychange", awake);
    };
  }, []);

  const captureFocus = () => {
    const run = focus.current;
    return () =>
      focus.current === run && run % 2 === 1 && snapshot.generation === arrestStore.snapshot().generation;
  };
  return { snapshot, captureFocus };
}

export function useArrestClock(active: boolean) {
  const [time, setTime] = useState(arrestStore.time);
  useFocusEffect(
    useCallback(() => {
      const tick = () => setTime(arrestStore.time());
      tick();
      if (!active) return;
      const timer = setInterval(tick, 500);
      const subscription = AppState.addEventListener("change", tick);
      if (typeof document !== "undefined") document.addEventListener("visibilitychange", tick);
      return () => {
        clearInterval(timer);
        subscription.remove();
        if (typeof document !== "undefined") document.removeEventListener("visibilitychange", tick);
      };
    }, [active]),
  );
  return time;
}
