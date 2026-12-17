import {
  createContext,
  type PropsWithChildren,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";

import {
  getPortalLoginUrl,
  captureRequestedUrl,
  restoreRequestedUrl,
  loadAmbuAssistSession,
  saveLegacyBamProfile,
  rememberOfflineAccess,
  hasOfflineAccess,
  clearOfflineAccess,
  signOutCurrentDevice,
  tryResumeRememberedDevice,
  clearResumeAttempt,
} from "./portalSession";
import { offlineAmbuAssistSession, type AuthState } from "./types";
import { recordAppOpen } from "../analytics/usage";
import { clearClinicalSessionMemory, isLegacyClinicalStorageKey, purgeLegacyClinicalStorage, setClinicalSessionOwner } from "../services/cardiacResusStorage";
import { getSessionRefreshDelay } from "./sessionRefresh";

type AccessCheck = "checking" | "verified" | "unavailable" | "not-authorized" | "local";

type AuthContextValue = {
  accessCheck: AccessCheck;
  verifiedAt: number | null;
  state: AuthState;
  refresh: () => Promise<void>;
  logout: () => Promise<void>;
  authorizeLegacyNativeProfile: (bamId: string) => Promise<void>;
  portalLoginUrl: (returnTo?: string) => string;
};

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: PropsWithChildren) {
  const [state, setState] = useState<AuthState>({ status: "checking" });
  const [accessCheck, setAccessCheck] = useState<AccessCheck>("checking");
  const [verifiedAt, setVerifiedAt] = useState<number | null>(null);
  const shouldRecordOpen =
    state.status === "authorized" &&
    state.session.assurance === "portal-session";

  const stateRef = useRef<AuthState>(state);
  const lookupVersion = useRef(0);
  useEffect(() => {
    stateRef.current = state;
  }, [state]);
  const refresh = useCallback(async () => {
    const previous = stateRef.current;
    captureRequestedUrl(previous.status === "authorized");
    const version = ++lookupVersion.current;
    setAccessCheck("checking");
    if (previous.status !== "authorized") setState({ status: "checking" });
    // Migration removes legacy clinical keys without loading the old records.
    void purgeLegacyClinicalStorage();
    const result = await loadAmbuAssistSession();
    if (version !== lookupVersion.current) return;
    if (result.status === "authorized") {
      await rememberOfflineAccess();
      if (version !== lookupVersion.current) return;
      clearResumeAttempt();
      setAccessCheck(result.session.assurance === "portal-session" ? "verified" : "local");
      setVerifiedAt(result.session.assurance === "portal-session" ? Date.now() : null);
      setClinicalSessionOwner(result.session.assurance + ":" + result.session.identity.id);
      stateRef.current = result;
      setState(result);
      return;
    }
    if (result.status === "error") {
      setAccessCheck("unavailable");
      if (previous.status === "authorized") return;
      if (await hasOfflineAccess()) {
        if (version !== lookupVersion.current) return;
        const offline = { status: "authorized" as const, session: offlineAmbuAssistSession() };
        setClinicalSessionOwner("offline-cache:offline-device");
        stateRef.current = offline;
        setState(offline);
        return;
      }
      if (version !== lookupVersion.current) return;
      setState(result);
      return;
    }
    setClinicalSessionOwner(null);
    stateRef.current = result;
    setState(result);
    setAccessCheck("not-authorized");
    setVerifiedAt(null);
    if (result.status === "unauthenticated" && tryResumeRememberedDevice()) {
      // Hide all previous clinical screens while Portal navigation is underway.
      stateRef.current = result;
      setState(result);
      return;
    }
    await clearOfflineAccess();
    if (version !== lookupVersion.current) return;
    stateRef.current = result;
    setState(result);
  }, []);

  const logout = useCallback(async () => {
    lookupVersion.current += 1;
    setClinicalSessionOwner(null);
    stateRef.current = { status: "unauthenticated" };
    setState(stateRef.current);
    await signOutCurrentDevice();
    lookupVersion.current += 1;
    await clearOfflineAccess();
    stateRef.current = { status: "unauthenticated" };
    setAccessCheck("not-authorized");
    setVerifiedAt(null);
    setState(stateRef.current);
  }, []);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  const authorizeLegacyNativeProfile = useCallback(
    async (bamId: string) => {
      await saveLegacyBamProfile(bamId);
      await refresh();
    },
    [refresh],
  );
  useEffect(() => {
    if (typeof document === "undefined") return;
    const onVisible = () => {
      if (document.visibilityState === "visible") void refresh();
    };
    const onOnline = () => void refresh();
    document.addEventListener("visibilitychange", onVisible);
    window.addEventListener("online", onOnline);
    const onStorage = (event: StorageEvent) => {
      // An older same-origin tab can still attempt to recreate obsolete keys.
      // React only to the key name, never read or process clinical contents.
      if (isLegacyClinicalStorageKey(event.key)) void purgeLegacyClinicalStorage(true);
      if (event.key === "ambuassist:local-signout-v1" && event.newValue) {
        setClinicalSessionOwner(null);
        stateRef.current = { status: "unauthenticated" };
        setState(stateRef.current);
        void refresh();
      }
    };
    // A cached page must never resurrect clinical React state on Back/Forward.
    const onPageHide = () => clearClinicalSessionMemory();
    const onPageShow = (event: PageTransitionEvent) => {
      if (event.persisted) window.location.reload();
    };
    window.addEventListener("storage", onStorage);
    window.addEventListener("pagehide", onPageHide);
    window.addEventListener("pageshow", onPageShow);
    return () => { document.removeEventListener("visibilitychange", onVisible); window.removeEventListener("online", onOnline); window.removeEventListener("storage", onStorage); window.removeEventListener("pagehide", onPageHide); window.removeEventListener("pageshow", onPageShow); };
  }, [refresh]);

  useEffect(() => {
    if (
      state.status !== "authorized" ||
      state.session.assurance !== "portal-session"
    )
      return;
    const expiry = Math.min(
      Date.parse(state.session.expiresAt),
      state.session.entitlements.ambuassist?.expiresAt
        ? Date.parse(state.session.entitlements.ambuassist.expiresAt)
        : Infinity,
    );
    const timer = setTimeout(
      () => void refresh(),
      getSessionRefreshDelay(expiry),
    );
    return () => clearTimeout(timer);
  }, [state, refresh]);

  useEffect(() => {
    if (state.status === "checking") return;
    const timer = setTimeout(restoreRequestedUrl, 0);
    return () => clearTimeout(timer);
  }, [state.status]);

  useEffect(() => {
    if (shouldRecordOpen) void recordAppOpen();
  }, [shouldRecordOpen]);

  const value = useMemo(
    () => ({
      state,
      accessCheck,
      verifiedAt,
      refresh,
      logout,
      authorizeLegacyNativeProfile,
      portalLoginUrl: getPortalLoginUrl,
    }),
    [state, accessCheck, verifiedAt, refresh, logout, authorizeLegacyNativeProfile],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthContextValue {
  const value = useContext(AuthContext);
  if (!value) throw new Error("useAuth must be used inside AuthProvider");
  return value;
}
