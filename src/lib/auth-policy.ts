import { createHash, timingSafeEqual } from "node:crypto";
import { isIP } from "node:net";

export const AUTH_WINDOW_MINUTES = 15;
export const LOGIN_ACCOUNT_LIMIT = 8;
export const LOGIN_NETWORK_LIMIT = 40;
export const REGISTER_NETWORK_LIMIT = 12;
export const INVITE_MIN_LENGTH = 24;
export const AUTH_INPUT_MAX = 1024;

export function inviteCodeConfigured(code: string | undefined): code is string {
  return typeof code === "string" && code.length >= INVITE_MIN_LENGTH && code.length <= AUTH_INPUT_MAX && code.trim() === code;
}

function digest(value: string) {
  return createHash("sha256").update(value, "utf8").digest();
}

/** No client-side/public configuration. Unset or weak configuration closes registration. */
export function matchesInviteCode(expected: string | undefined, submitted: unknown): boolean {
  if (!inviteCodeConfigured(expected) || typeof submitted !== "string" || submitted.length > AUTH_INPUT_MAX) return false;
  return timingSafeEqual(digest(expected), digest(submitted));
}

export function authBucket(scope: string, value: string): string {
  return `${scope}:${digest(value).toString("hex")}`;
}

/** Do not trust arbitrary forwarded headers outside the Vercel platform. */
export function trustedAuthNetwork(onVercel: boolean, platformHeader: string | null): string {
  const ip = platformHeader?.trim() ?? "";
  return onVercel && isIP(ip) !== 0 ? ip : "shared-fallback";
}
