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
  observeDeviceSignout,
} from "./portalSession";
import { offlineAmbuAssistSession, type AuthState } from "./types";
import { setClinicalSessionOwner } from "../services/cardiacResusStorage";
import { recordAppOpen } from "../analytics/usage";
import { getSessionRefreshDelay } from "./sessionRefresh";

type AccessCheck =
  "checking" | "verified" | "unavailable" | "not-authorized" | "local";

type AuthContextValue = {
  ownerEpoch: number;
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
    accessCheck === "verified" &&
    state.status === "authorized" &&
    state.session.assurance === "portal-session";
  const [ownerEpoch, setOwnerEpoch] = useState(0);
  const owner = useRef<string | null>(null);
  const stateRef = useRef<AuthState>(state);
  const lookupVersion = useRef(0);
  const apply = useCallback((next: AuthState) => {
    // Failed revalidation keeps this document's active emergency workspace,
    // never the Portal identity or online privileges. Cold fallback has no owner history.
    const key =
      next.status !== "authorized"
        ? null
        : next.session.assurance === "offline-cache"
          ? (owner.current ?? "isolated-offline")
          : next.session.assurance + ":" + next.session.identity.id;
    if (owner.current !== key) {
      setClinicalSessionOwner(key);
      owner.current = key;
      setOwnerEpoch((n) => n + 1);
    }
    stateRef.current = next;
    setState(next);
  }, []);
  const invalidate = useCallback(() => {
    lookupVersion.current++;
    apply({ status: "unauthenticated" });
    setVerifiedAt(null);
    setAccessCheck("not-authorized");
  }, [apply]);
  const downgrade = useCallback(() => {
    apply({ status: "authorized", session: offlineAmbuAssistSession() });
    setAccessCheck("unavailable");
  }, [apply]);
  const refresh = useCallback(async () => {
    const previous = stateRef.current;
    captureRequestedUrl(previous.status === "authorized");
    const version = ++lookupVersion.current;
    setAccessCheck("checking");
    if (previous.status !== "authorized") apply({ status: "checking" });
    const result = await loadAmbuAssistSession();
    if (version !== lookupVersion.current) return;
    if (result.status === "authorized") {
      await rememberOfflineAccess();
      if (version !== lookupVersion.current) return;
      clearResumeAttempt();
      setAccessCheck(
        result.session.assurance === "portal-session" ? "verified" : "local",
      );
      setVerifiedAt(
        result.session.assurance === "portal-session" ? Date.now() : null,
      );
      apply(result);
      return;
    }
    if (result.status === "error") {
      const local =
        previous.status === "authorized" || (await hasOfflineAccess());
      if (version !== lookupVersion.current) return;
      if (local) downgrade();
      else {
        setAccessCheck("unavailable");
        apply(result);
      }
      return;
    }
    apply(result);
    setAccessCheck("not-authorized");
    setVerifiedAt(null);
    await clearOfflineAccess();
    if (version !== lookupVersion.current) return;
    if (result.status === "unauthenticated" && previous.status !== "authorized")
      tryResumeRememberedDevice();
  }, [apply, downgrade]);
  const logout = useCallback(async () => {
    invalidate();
    try {
      await signOutCurrentDevice();
    } finally {
      await clearOfflineAccess();
    }
  }, [invalidate]);

  useEffect(() => {
    const stop = observeDeviceSignout(invalidate);
    void refresh();
    return () => {
      stop();
      lookupVersion.current++;
      setClinicalSessionOwner(null);
      owner.current = null;
    };
  }, [refresh, invalidate]);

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
    const onHide = (event: PageTransitionEvent) => {
      if (event.persisted) {
        // Prevent a bfcache snapshot from restoring the previous account's screen.
        document.documentElement.style.visibility = "hidden";
        invalidate();
      }
    };
    const onShow = (event: PageTransitionEvent) => {
      if (event.persisted) {
        void refresh();
        document.documentElement.style.visibility = "";
      }
    };
    window.addEventListener("pagehide", onHide);
    window.addEventListener("pageshow", onShow);
    document.addEventListener("visibilitychange", onVisible);
    window.addEventListener("online", onOnline);
    return () => {
      window.removeEventListener("pagehide", onHide);
      window.removeEventListener("pageshow", onShow);
      document.removeEventListener("visibilitychange", onVisible);
      window.removeEventListener("online", onOnline);
    };
  }, [refresh, invalidate]);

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
    const timer = setTimeout(() => {
      if (stateRef.current !== state) return;
      if (Date.now() >= expiry) downgrade();
      void refresh();
    }, getSessionRefreshDelay(expiry));
    return () => clearTimeout(timer);
  }, [state, refresh, downgrade]);

  useEffect(() => {
    if (
      state.status !== "authorized" ||
      state.session.assurance !== "offline-cache"
    )
      return;
    const retry = setTimeout(() => void refresh(), 60000);
    return () => clearTimeout(retry);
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
      ownerEpoch,
      accessCheck,
      verifiedAt,
      refresh,
      logout,
      authorizeLegacyNativeProfile,
      portalLoginUrl: getPortalLoginUrl,
    }),
    [
      state,
      ownerEpoch,
      accessCheck,
      verifiedAt,
      refresh,
      logout,
      authorizeLegacyNativeProfile,
    ],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthContextValue {
  const value = useContext(AuthContext);
  if (!value) throw new Error("useAuth must be used inside AuthProvider");
  return value;
}
