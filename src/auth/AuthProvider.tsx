import { isReviewBuild, reviewSession, verifyReviewDeployment } from "./reviewSession";
import { resetReviewVotes } from "../features/perks/OfferFeedback";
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
  return isReviewBuild
    ? <ReviewProvider>{children}</ReviewProvider>
    : <PortalProvider>{children}</PortalProvider>;
}

// The simulator never enters the Portal/offline provider. Its lifetime is
// bounded even when a tab stays open. Rechecking cannot renew a session.
function ReviewProvider({ children }: PropsWithChildren) {
  const [state, setState] = useState<AuthState>({ status: "checking" });
  const sequence = useRef(0);
  const session = state.status === "authorized" ? state.session : null;
  const stop = useCallback(async () => {
    sequence.current++;
    resetReviewVotes();
    setState({ status: "unauthenticated" });
  }, []);
  const refresh = useCallback(async () => {
    const current = ++sequence.current;
    if (!session) setState({ status: "checking" });
    const verified = await verifyReviewDeployment();
    if (sequence.current !== current) return;
    if (!verified || (session && Date.parse(session.expiresAt) <= Date.now())) {
      resetReviewVotes();
      setState({ status: "error", message: "Åbn det beskyttede testlink igen, og kontrollér din Vercel-adgang." });
      return;
    }
    if (!session) setState({ status: "authorized", session: reviewSession() });
  }, [session]);
  useEffect(() => {
    setState({ status: "unauthenticated" });
    return () => { sequence.current++; };
  }, []);
  useEffect(() => {
    if (!session) return;
    const remaining = Date.parse(session.expiresAt) - Date.now();
    const expiry = setTimeout(stop, Math.max(0, remaining));
    const onVisible = () => {
      if (document.visibilityState === "visible") void refresh();
    };
    const check = setInterval(onVisible, 60_000);
    window.addEventListener("offline", stop);
    window.addEventListener("pageshow", onVisible);
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      clearTimeout(expiry);
      clearInterval(check);
      window.removeEventListener("offline", stop);
      window.removeEventListener("pageshow", onVisible);
      document.removeEventListener("visibilitychange", onVisible);
    };
  }, [session, refresh, stop]);

  return <AuthContext.Provider value={{
    state, refresh, logout: stop, accessCheck: session ? "local" : "not-authorized",
    verifiedAt: null, authorizeLegacyNativeProfile: stop, portalLoginUrl: () => "/",
  }}>{children}</AuthContext.Provider>;
}

function PortalProvider({ children }: PropsWithChildren) {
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
    const result = await loadAmbuAssistSession();
    if (version !== lookupVersion.current) return;
    if (result.status === "authorized") {
      await rememberOfflineAccess();
      if (version !== lookupVersion.current) return;
      clearResumeAttempt();
      setAccessCheck(result.session.assurance === "portal-session" ? "verified" : "local");
      setVerifiedAt(result.session.assurance === "portal-session" ? Date.now() : null);
      stateRef.current = result;
      setState(result);
      return;
    }
    if (result.status === "error") {
      setAccessCheck("unavailable");
      if (previous.status === "authorized") return;
      if (await hasOfflineAccess()) {
        if (version !== lookupVersion.current) return;
        setState({ status: "authorized", session: offlineAmbuAssistSession() });
        return;
      }
      if (version !== lookupVersion.current) return;
      setState(result);
      return;
    }
    setAccessCheck("not-authorized");
    setVerifiedAt(null);
    if (result.status === "unauthenticated" && tryResumeRememberedDevice()) {
      // First-party Portal navigation is underway; keep the current screen
      // rather than immediately showing the login form.
      return;
    }
    await clearOfflineAccess();
    if (version !== lookupVersion.current) return;
    setState(result);
  }, []);

  const logout = useCallback(async () => {
    lookupVersion.current += 1;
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
    return () => { document.removeEventListener("visibilitychange", onVisible); window.removeEventListener("online", onOnline); };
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
