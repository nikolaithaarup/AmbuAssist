import { useCallback, useEffect, useRef, useState } from "react";
import { usePathname } from "expo-router";
import { getLatestArrestSession, getLatestWatchSession, inspectActiveArrestSession } from "../services/cardiacResusStorage";
import { useSettings } from "../state/settings";
import { PwaUpdateBanner } from "./PwaUpdateBanner.web";
import {
  CURRENT_PWA_BUILD_ID,
  fetchAvailablePwaBuildId,
  isSafePwaUpdatePath,
  shouldApplyPwaUpdate,
} from "./update";

const UPDATE_CHECK_INTERVAL_MS = 60 * 1000;

export default function PwaUpdateManager() {
  const pathname = usePathname();
  const { settings } = useSettings();
  const pathnameRef = useRef(pathname);
  pathnameRef.current = pathname;
  const checkingRef = useRef(false);
  const applyingRef = useRef(false);
  const mountedRef = useRef(false);
  const [availableBuildId, setAvailableBuildId] = useState<string | null>(null);
  const [dismissedBuildId, setDismissedBuildId] = useState<string | null>(null);
  const [updating, setUpdating] = useState(false);
  const [failed, setFailed] = useState(false);

  const safeNow = useCallback(() => (
    isSafePwaUpdatePath(pathnameRef.current) &&
    isSafePwaUpdatePath(window.location.pathname) &&
    document.visibilityState === "visible"
  ), []);

  const checkForUpdate = useCallback(async () => {
    if (checkingRef.current || applyingRef.current || !safeNow() || !navigator.onLine) return;
    checkingRef.current = true;
    try {
      const buildId = await fetchAvailablePwaBuildId();
      if (!mountedRef.current || !safeNow()) return;
      if (!buildId) return;
      if (buildId === CURRENT_PWA_BUILD_ID) {
        setAvailableBuildId(null);
        return;
      }
      const [{ session, corrupted }, latest, watch] = await Promise.all([inspectActiveArrestSession(), getLatestArrestSession(), getLatestWatchSession()]);
      if (!mountedRef.current || !safeNow()) return;
      setAvailableBuildId(shouldApplyPwaUpdate({
        availableBuildId: buildId,
        pathname: pathnameRef.current,
        hasActiveArrestSession: Boolean(session || latest || watch) || corrupted,
      }) ? buildId : null);
    } catch {
      if (mountedRef.current) setAvailableBuildId(null);
    } finally {
      checkingRef.current = false;
    }
  }, [safeNow]);

  useEffect(() => {
    mountedRef.current = true;
    const onResume = () => void checkForUpdate();
    window.addEventListener("online", onResume);
    window.addEventListener("pageshow", onResume);
    window.addEventListener("focus", onResume);
    document.addEventListener("visibilitychange", onResume);
    const interval = window.setInterval(onResume, UPDATE_CHECK_INTERVAL_MS);
    onResume();
    return () => {
      mountedRef.current = false;
      window.clearInterval(interval);
      window.removeEventListener("online", onResume);
      window.removeEventListener("pageshow", onResume);
      window.removeEventListener("focus", onResume);
      document.removeEventListener("visibilitychange", onResume);
    };
  }, [checkForUpdate]);

  useEffect(() => {
    // Returning to Home immediately checks again, rather than waiting for the timer.
    setAvailableBuildId(null);
    setFailed(false);
    void checkForUpdate();
  }, [pathname, checkForUpdate]);

  const applyUpdate = useCallback(async () => {
    if (!availableBuildId || applyingRef.current || !safeNow()) return;
    applyingRef.current = true;
    setUpdating(true);
    setFailed(false);
    try {
      const buildId = await fetchAvailablePwaBuildId();
      if (!mountedRef.current || !safeNow()) return;
      if (!buildId) { setFailed(true); return; }
      if (buildId === CURRENT_PWA_BUILD_ID) { setAvailableBuildId(null); return; }
      const [{ session, corrupted }, latest, watch] = await Promise.all([inspectActiveArrestSession(), getLatestArrestSession(), getLatestWatchSession()]);
      // Re-check the actual current route after asynchronous work, never a stale closure.
      if (!mountedRef.current || !safeNow()) return;
      if (!shouldApplyPwaUpdate({
        availableBuildId: buildId,
        pathname: pathnameRef.current,
        hasActiveArrestSession: Boolean(session || latest || watch) || corrupted,
      })) {
        setAvailableBuildId(null);
        return;
      }
      // HTML is network-loaded; immutable JS bundles use fingerprinted URLs.
      // Never clear storage or reload automatically on a worker change.
      window.location.reload();
    } catch {
      if (mountedRef.current) setFailed(true);
    } finally {
      applyingRef.current = false;
      if (mountedRef.current) setUpdating(false);
    }
  }, [availableBuildId, safeNow]);

  const showBanner = isSafePwaUpdatePath(pathname) &&
    availableBuildId !== null && availableBuildId !== dismissedBuildId;

  return showBanner ? (
    <PwaUpdateBanner
      isDa={settings.language === "da"}
      updating={updating}
      failed={failed}
      onUpdate={() => void applyUpdate()}
      onDismiss={() => {
        if (applyingRef.current) return;
        setDismissedBuildId(availableBuildId);
        setFailed(false);
      }}
    />
  ) : null;
}
