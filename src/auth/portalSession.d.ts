import type { SessionLookupResult } from "./types";

export function loadAmbuAssistSession(): Promise<SessionLookupResult>;
export function saveLegacyBamProfile(bamId: string): Promise<void>;
export function getPortalLoginUrl(returnTo?: string): string;
export function captureRequestedUrl(force?: boolean): void;
export function restoreRequestedUrl(): void;
export function rememberOfflineAccess(): Promise<void>;
export function hasOfflineAccess(): Promise<boolean>;
export function clearOfflineAccess(): Promise<void>;
export function logoutAmbuAssistDevice(): Promise<void>;
export function tryResumeRememberedDevice(): boolean;
export function clearResumeAttempt(): void;

export function signOutCurrentDevice(): Promise<void>;
export function preparePortalLogin(): Promise<void>;

export function observeDeviceSignout(onSignout:()=>void):()=>void;
