import { initialBrowserUrl } from "./initialUrl";
import {
  hasActiveAmbuAssistEntitlement,
  parsePortalSession,
  type SessionLookupResult,
} from "./types";

const DEFAULT_SESSION_URL =
  "https://portal.synapsestudio.dk/api/auth/product-session";
const DEFAULT_LOGIN_URL = "https://portal.synapsestudio.dk/auth/ambuassist";
const DEFAULT_APP_ORIGIN = "https://ambuassist.synapsestudio.dk";
const LOCAL_SIGNOUT_KEY = "ambuassist:local-signout-v1";
let memorySignout: "pending" | "done" | null = null;
type Signout = "pending" | "done" | null;
const CHANNEL = "ambuassist.session-control.v1";
function localSignout(): Signout {
  // A read-only store may still return "done" from an earlier revocation.
  // Never let that suppress a new revocation attempt in this runtime.
  if (memorySignout === "pending") return "pending";
  if (typeof window === "undefined") return memorySignout;
  try {
    const value = window.localStorage.getItem(LOCAL_SIGNOUT_KEY);
    if (value === "done" || value === "pending") return value;
  } catch {
    /* use the current runtime barrier */
  }
  return memorySignout;
}
function setLocalSignout(value: Signout) {
  memorySignout = value;
  if (typeof window === "undefined") return;
  try {
    if (value) window.localStorage.setItem(LOCAL_SIGNOUT_KEY, value);
    else window.localStorage.removeItem(LOCAL_SIGNOUT_KEY);
  } catch {
    /* Privacy settings must not prevent local denial or server logout. */
  }
  try {
    const channel = new window.BroadcastChannel(CHANNEL);
    channel.postMessage(value);
    channel.close();
  } catch {
    /* storage events remain available in older browsers */
  }
}
export function observeDeviceSignout(onSignout: () => void) {
  if (typeof window === "undefined") return () => {};
  const receive = (value: unknown) => {
    if (value === "pending" || value === "done") {
      memorySignout = value;
      onSignout();
    }
    // A cross-tab signal alone must never re-authorize this document.
  };
  const storage = (event: StorageEvent) => {
    if (event.key === LOCAL_SIGNOUT_KEY) receive(event.newValue);
  };
  window.addEventListener("storage", storage);
  let channel: BroadcastChannel | undefined;
  try {
    channel = new window.BroadcastChannel(CHANNEL);
    channel.onmessage = (event) => receive(event.data);
  } catch {
    /* no channel */
  }
  return () => {
    window.removeEventListener("storage", storage);
    channel?.close();
  };
}
const OFFLINE_ACCESS_KEY = "ambuassist:offline-access-v1";
export const OFFLINE_ACCESS_MAX_AGE_MS = 30 * 24 * 60 * 60 * 1000;
const RESUME_ATTEMPT_KEY = "ambuassist:portal-firstparty-resume-v1";
const RESUME_COOLDOWN_MS = 15 * 60 * 1000;

export async function loadAmbuAssistSession(): Promise<SessionLookupResult> {
  const signedOut = localSignout();
  if (signedOut) {
    if (
      signedOut === "pending" &&
      (typeof navigator === "undefined" || navigator.onLine !== false)
    ) {
      void finishLocalSignout().catch(() => undefined);
    }
    return { status: "unauthenticated" };
  }
  const result = await requestPortalSession();
  // Another tab can write the sign-out marker before its storage event is
  // delivered. Neither a late grant nor an error may reopen local access.
  return localSignout() ? { status: "unauthenticated" } : result;
}

async function requestPortalSession(): Promise<SessionLookupResult> {
  try {
    const response = await fetch(
      process.env.EXPO_PUBLIC_PORTAL_SESSION_URL ?? DEFAULT_SESSION_URL,
      {
        credentials: "include",
        cache: "no-store",
        signal: AbortSignal.timeout(15000),
        headers: { Accept: "application/json" },
      },
    );

    if (response.status === 401) return { status: "unauthenticated" };
    if (response.status === 403) return { status: "forbidden" };
    if (!response.ok) {
      return {
        status: "error",
        message: `SynapsePortal svarede med HTTP ${response.status}.`,
      };
    }

    const session = parsePortalSession(await response.json());
    if (!session) {
      return {
        status: "error",
        message: "SynapsePortal returnerede et ugyldigt sessionssvar.",
      };
    }

    if (!hasActiveAmbuAssistEntitlement(session)) {
      return { status: "forbidden", identity: session.identity };
    }

    return { status: "authorized", session };
  } catch {
    return {
      status: "error",
      message: "Forbindelsen til SynapsePortal kunne ikke oprettes.",
    };
  }
}

/**
 * The installed iOS PWA can have different cookie behavior from Safari and
 * its own browser storage partition. On a 401, visit Portal as first party
 * once, so a valid remembered-device cookie can renew without another OTP.
 * Never store credentials in localStorage; only a cooldown timestamp.
 */
export function tryResumeRememberedDevice(): boolean {
  if (localSignout() || typeof window === "undefined" || !window.location)
    return false;
  try {
    const storage = window.localStorage;
    if (!storage || typeof window.location.assign !== "function") return false;
    const now = Date.now();
    const previous = Number(storage.getItem(RESUME_ATTEMPT_KEY) ?? 0);
    if (previous > 0 && now - previous < RESUME_COOLDOWN_MS) return false;
    const url = new URL(
      "/auth/ambuassist/resume",
      process.env.EXPO_PUBLIC_PORTAL_LOGIN_URL ?? DEFAULT_LOGIN_URL,
    );
    url.searchParams.set(
      "returnTo",
      validatedAppReturnUrl(window.location.href),
    );
    storage.setItem(RESUME_ATTEMPT_KEY, String(now));
    window.location.assign(url.toString());
    return true;
  } catch {
    return false;
  }
}

export function clearResumeAttempt(): void {
  try {
    if (typeof window !== "undefined")
      window.localStorage?.removeItem(RESUME_ATTEMPT_KEY);
  } catch {
    /* Storage can be disabled. */
  }
}

export async function rememberOfflineAccess(): Promise<void> {
  if (localSignout()) return;
  try {
    window.localStorage.setItem(OFFLINE_ACCESS_KEY, String(Date.now()));
  } catch {
    // Browser privacy/storage settings may disable local persistence.
  }
}

export async function hasOfflineAccess(): Promise<boolean> {
  if (localSignout()) return false;
  try {
    const raw = window.localStorage.getItem(OFFLINE_ACCESS_KEY);
    if (!raw) return false;
    // Migrate old installations once, rather than strand a clinician on first offline launch after an update.
    if (raw === "1") {
      await rememberOfflineAccess();
      return true;
    }
    const verifiedAt = Number(raw);
    const age = Date.now() - verifiedAt;
    return (
      Number.isFinite(verifiedAt) &&
      verifiedAt > 0 &&
      age >= 0 &&
      age <= OFFLINE_ACCESS_MAX_AGE_MS
    );
  } catch {
    return false;
  }
}

export async function clearOfflineAccess(): Promise<void> {
  try {
    window.localStorage.removeItem(OFFLINE_ACCESS_KEY);
  } catch {
    // A failed local removal does not preserve any server authorization.
  }
}

export async function logoutAmbuAssistDevice(): Promise<void> {
  const sessionUrl =
    process.env.EXPO_PUBLIC_PORTAL_SESSION_URL ?? DEFAULT_SESSION_URL;
  const logoutUrl = new URL(
    "/api/auth/ambuassist/device/logout",
    sessionUrl,
  ).toString();
  const response = await fetch(logoutUrl, {
    method: "POST",
    credentials: "include",
    cache: "no-store",
    signal: AbortSignal.timeout(15_000),
    headers: { Accept: "application/json" },
  });
  if (!response.ok) throw new Error("LOGOUT_FAILED");
}

let pendingLogout: Promise<void> | null = null;
async function finishLocalSignout(): Promise<void> {
  if (localSignout() !== "pending") return;
  if (!pendingLogout)
    pendingLogout = (async () => {
      await logoutAmbuAssistDevice();
      if (localSignout() === "pending") setLocalSignout("done");
    })().finally(() => {
      pendingLogout = null;
    });
  await pendingLogout;
}
/** Local logout is immediate; server revocation is retried when connectivity returns. */
export async function signOutCurrentDevice(): Promise<void> {
  setLocalSignout("pending");
  await clearOfflineAccess();
  clearResumeAttempt();
  if (typeof navigator === "undefined" || navigator.onLine !== false)
    void finishLocalSignout().catch(() => undefined);
}
/** Only an explicit sign-in may remove the local logout gate, after server revocation. */
export async function preparePortalLogin(): Promise<void> {
  await finishLocalSignout();
  if (localSignout()) setLocalSignout(null);
}

export async function saveLegacyBamProfile(): Promise<never> {
  throw new Error("BAM-ID cannot authorize the web application.");
}

function currentBrowserOrigin(): string | undefined {
  if (typeof window === "undefined" || !window.location) return undefined;
  try {
    return new URL(window.location.href).origin;
  } catch {
    return undefined;
  }
}

function sameOriginBrowserUrl(value?: string): string | undefined {
  const origin = currentBrowserOrigin();
  if (!origin || !value) return undefined;
  try {
    const url = new URL(value, `${origin}/`);
    if (
      url.origin !== origin ||
      url.username ||
      url.password ||
      !["http:", "https:"].includes(url.protocol)
    ) {
      return undefined;
    }
    return url.toString();
  } catch {
    return undefined;
  }
}

let requestedUrl: string | undefined = sameOriginBrowserUrl(initialBrowserUrl);
export function validatedAppReturnUrl(value?: string): string {
  const origin = process.env.EXPO_PUBLIC_APP_ORIGIN || DEFAULT_APP_ORIGIN;
  try {
    const url = new URL(value ?? origin + "/");
    if (url.origin === origin && !url.username && !url.password)
      return url.toString();
  } catch {
    /* Fall back to the configured application entry point. */
  }
  return origin + "/";
}
export function captureRequestedUrl(force = false): void {
  if (
    (force || !requestedUrl) &&
    typeof window !== "undefined" &&
    window.location
  )
    requestedUrl = sameOriginBrowserUrl(window.location.href);
}
export function getPortalLoginUrl(returnTo?: string): string {
  const url = new URL(
    "/auth/ambuassist/resume",
    process.env.EXPO_PUBLIC_PORTAL_LOGIN_URL ?? DEFAULT_LOGIN_URL,
  );
  url.searchParams.set(
    "returnTo",
    validatedAppReturnUrl(returnTo ?? requestedUrl),
  );
  return url.toString();
}

/** Expo 54 can serialize a hash before its query; retain the browser's original URL after mounting. */
export function restoreRequestedUrl(): void {
  if (typeof window === "undefined") return;
  const safeRequestedUrl = sameOriginBrowserUrl(requestedUrl);
  if (!safeRequestedUrl) return;
  const requested = new URL(safeRequestedUrl);
  if (window.location.pathname !== requested.pathname) return;
  window.history.replaceState(window.history.state, "", safeRequestedUrl);
}
