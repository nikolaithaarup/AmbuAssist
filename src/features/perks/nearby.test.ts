import * as Location from "expo-location";
import { act, createElement } from "react";
import { Platform } from "react-native";
import { useNearby } from "./nearby";

const { create } = require("react-test-renderer");
jest.mock("expo-location", () => ({
  Accuracy: { Balanced: 3 },
  requestForegroundPermissionsAsync: jest.fn(),
  getCurrentPositionAsync: jest.fn(),
}));

const shops = [
  { id: "north", latitude: 56, longitude: 12 },
  { id: "east", latitude: 55, longitude: 13 },
  { id: "here", latitude: 55, longitude: 12 },
];
const fix = { coords: { latitude: 55, longitude: 12, accuracy: 30 } };
const getPosition = jest.fn();
let nearby: ReturnType<typeof useNearby>;
let renderer: { unmount: () => void } | undefined;
function Harness({ points }: { points: typeof shops }) {
  nearby = useNearby(points);
  return null;
}

function mount(os = "web", points = shops) {
  Object.defineProperty(Platform, "OS", { configurable: true, value: os });
  act(() => {
    renderer = create(createElement(Harness, { points }));
  });
}

const originalOS = Platform.OS;
const originalNavigator = Object.getOwnPropertyDescriptor(globalThis, "navigator");
const originalAdd = window.addEventListener;
const originalRemove = window.removeEventListener;
beforeEach(() => {
  jest.useFakeTimers();
  window.addEventListener = jest.fn();
  window.removeEventListener = jest.fn();
  Object.defineProperty(globalThis, "navigator", {
    configurable: true,
    value: { geolocation: { getCurrentPosition: getPosition } },
  });
});
afterEach(() => {
  act(() => renderer?.unmount());
  renderer = undefined;
  Object.defineProperty(Platform, "OS", { configurable: true, value: originalOS });
  if (originalNavigator) Object.defineProperty(globalThis, "navigator", originalNavigator);
  else Reflect.deleteProperty(globalThis, "navigator");
  window.addEventListener = originalAdd;
  window.removeEventListener = originalRemove;
  jest.resetAllMocks();
  jest.useRealTimers();
});

test("no automatic request, one tap yields only approximate straight-line km", () => {
  mount();
  expect(nearby.status).toBe("idle");
  expect(getPosition).not.toHaveBeenCalled();
  act(() => {
    nearby.locate();
    nearby.locate();
  });
  expect(nearby.status).toBe("locating");
  expect(getPosition).toHaveBeenCalledTimes(1);
  expect(getPosition.mock.calls[0][2]).toMatchObject({ maximumAge: 0, timeout: 12_000 });
  act(() => {
    getPosition.mock.calls[0][0](fix);
  });
  expect(nearby).toEqual({
    status: "ready",
    locate: expect.any(Function),
    clear: expect.any(Function),
    distances: new Map([
      ["north", 111.2],
      ["east", 63.8],
      ["here", 0],
    ]),
  });
  act(nearby.clear);
  expect(nearby.status).toBe("idle");
  expect(nearby.distances.size).toBe(0);
});

test("no location prompt without usable shop coordinates", () => {
  mount("web", []);
  act(nearby.locate);
  expect(getPosition).not.toHaveBeenCalled();
  expect(nearby.status).toBe("unavailable");
});

test("pagehide forgets distances before the page enters browser history", () => {
  mount();
  act(nearby.locate);
  act(() => {
    getPosition.mock.calls[0][0](fix);
  });
  expect(nearby.status).toBe("ready");
  const pagehide = (window.addEventListener as jest.Mock).mock.calls.find(([name]) => name === "pagehide");
  act(pagehide![1]);
  expect(nearby.status).toBe("idle");
  expect(nearby.distances.size).toBe(0);
});

test.each([
  [1, "denied"],
  [2, "unavailable"],
  [3, "unavailable"],
])("browser error %i clears distances and signals %s", (code, status) => {
  mount();
  act(nearby.locate);
  act(() => {
    getPosition.mock.calls[0][1]({ code });
  });
  expect(nearby.status).toBe(status);
  expect(nearby.distances.size).toBe(0);
});

test.each([1001, NaN, -1, null])("unreliable accuracy %s is rejected", (accuracy) => {
  mount();
  act(nearby.locate);
  act(() => {
    getPosition.mock.calls[0][0]({ coords: { ...fix.coords, accuracy } });
  });
  expect(nearby.status).toBe("inaccurate");
  expect(nearby.distances.size).toBe(0);
});

test("no web provider or invalid coordinates", () => {
  mount();
  act(nearby.locate);
  act(() => {
    getPosition.mock.calls[0][0]({ coords: { ...fix.coords, latitude: 95 } });
  });
  expect(nearby.status).toBe("unavailable");
  Reflect.deleteProperty(navigator, "geolocation");
  act(nearby.locate);
  expect(nearby.status).toBe("unavailable");
  expect(nearby.distances.size).toBe(0);
});

test("timeouts and cancellation prevent late fixes from changing a subsequent request", () => {
  mount();
  act(nearby.locate);
  act(() => {
    jest.advanceTimersByTime(12_000);
  });
  expect(nearby.status).toBe("unavailable");
  act(nearby.locate);
  act(nearby.clear);
  act(nearby.locate);
  act(() => {
    getPosition.mock.calls[0][0](fix);
    getPosition.mock.calls[1][1]({ code: 1 });
  });
  expect(nearby.status).toBe("locating");
  expect(nearby.distances.size).toBe(0);
  act(() => {
    getPosition.mock.calls[2][0](fix);
  });
  expect(nearby.status).toBe("ready");
});

test.each([false, true])("native foreground permission granted = %s", async (granted) => {
  (Location.requestForegroundPermissionsAsync as jest.Mock).mockResolvedValue({ granted });
  (Location.getCurrentPositionAsync as jest.Mock).mockResolvedValue(fix);
  mount("ios");
  expect(Location.requestForegroundPermissionsAsync).not.toHaveBeenCalled();
  await act(async () => {
    nearby.locate();
  });
  expect(Location.getCurrentPositionAsync).toHaveBeenCalledTimes(granted ? 1 : 0);
  expect(nearby.status).toBe(granted ? "ready" : "denied");
  expect(nearby.distances.size).toBe(granted ? 3 : 0);
});

test("leaving during the native prompt does not trigger a later fix", async () => {
  let grant!: () => void;
  (Location.requestForegroundPermissionsAsync as jest.Mock).mockReturnValue(
    new Promise((resolve) => {
      grant = () => resolve({ granted: true });
    }),
  );
  mount("android");
  act(nearby.locate);
  act(() => renderer?.unmount());
  renderer = undefined;
  await act(async () => {
    grant();
  });
  expect(Location.getCurrentPositionAsync).not.toHaveBeenCalled();
});
