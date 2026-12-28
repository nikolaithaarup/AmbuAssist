import * as Location from "expo-location";
import { useCallback, useEffect, useRef, useState } from "react";
import { Platform } from "react-native";

type Point = { latitude: number; longitude: number };
type ShopPoint = Point & { id: string };
type Fix = Point & { accuracy: number | null };
type NearbyState = {
  status: "idle" | "locating" | "ready" | "denied" | "unavailable" | "inaccurate";
  distances: ReadonlyMap<string, number>;
};

const timeoutMs = 12_000;
const empty: NearbyState = { status: "idle", distances: new Map() };

function valid(point: Point) {
  return (
    Number.isFinite(point.latitude) &&
    Math.abs(point.latitude) <= 90 &&
    Number.isFinite(point.longitude) &&
    Math.abs(point.longitude) <= 180
  );
}

// Haversine distance. Retain only the approximate kilometres shown to the user.
function approximateKm(from: Point, to: Point) {
  const radians = Math.PI / 180;
  const a =
    Math.sin(((to.latitude - from.latitude) * radians) / 2) ** 2 +
    Math.cos(from.latitude * radians) *
      Math.cos(to.latitude * radians) *
      Math.sin(((to.longitude - from.longitude) * radians) / 2) ** 2;
  const km = 2 * 6371 * Math.asin(Math.sqrt(Math.min(1, a)));
  return Math.round(km * 10) / 10;
}

/** Call locate only from the user's press. No watchers, geocoding or location cache. */
export function useNearby(shops: readonly ShopPoint[]) {
  const [state, setState] = useState(empty);
  const active = useRef<{ timer: ReturnType<typeof setTimeout> } | null>(null);

  const cancel = useCallback(() => {
    if (active.current !== null) clearTimeout(active.current.timer);
    active.current = null;
  }, []);

  const clear = useCallback(() => {
    cancel();
    setState(empty);
  }, [cancel]);

  useEffect(() => {
    if (Platform.OS === "web") window.addEventListener("pagehide", clear);
    return () => {
      if (Platform.OS === "web") window.removeEventListener("pagehide", clear);
      cancel();
    };
  }, [cancel, clear]);

  const locate = useCallback(() => {
    if (active.current !== null) return;
    if (!shops.some(valid)) {
      setState({ ...empty, status: "unavailable" });
      return;
    }
    setState({ ...empty, status: "locating" });
    // Neither one-shot API supports abort. Discard late results after cancellation,
    // a timeout (including an unanswered permission prompt) or a subsequent request.
    const attempt = { timer: setTimeout(() => finish("unavailable"), timeoutMs) };
    active.current = attempt;
    function finish(status: NearbyState["status"], distances = empty.distances) {
      if (active.current !== attempt) return;
      cancel();
      setState({ status, distances });
    }
    function received({ coords }: { coords: Fix }) {
      if (active.current !== attempt) return;
      if (!coords || !valid(coords)) return finish("unavailable");
      const { accuracy } = coords;
      if (accuracy == null || !Number.isFinite(accuracy) || accuracy < 0 || accuracy > 1000) {
        return finish("inaccurate");
      }
      const distances = new Map<string, number>();
      for (const shop of shops) {
        if (valid(shop)) distances.set(shop.id, approximateKm(coords, shop));
      }
      finish("ready", distances);
    }

    async function request() {
      if (Platform.OS === "web") {
        if (!navigator.geolocation) return finish("unavailable");
        navigator.geolocation.getCurrentPosition(
          received,
          (error) => finish(error.code === 1 ? "denied" : "unavailable"),
          { maximumAge: 0, timeout: timeoutMs, enableHighAccuracy: false },
        );
        return;
      }
      const permission = await Location.requestForegroundPermissionsAsync();
      if (active.current !== attempt) return;
      if (!permission.granted) return finish("denied");
      received(
        await Location.getCurrentPositionAsync({
          accuracy: Location.Accuracy.Balanced,
          mayShowUserSettingsDialog: false,
        }),
      );
    }
    void request().catch(() => finish("unavailable"));
  }, [shops, cancel]);

  return { ...state, locate, clear };
}
