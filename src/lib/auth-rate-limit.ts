import { headers } from "next/headers";
import { lt, sql } from "drizzle-orm";
import { getDb } from "@/db";
import { authRateLimits } from "@/db/schema";
import {
  AUTH_WINDOW_MINUTES, LOGIN_ACCOUNT_LIMIT, LOGIN_NETWORK_LIMIT,
  REGISTER_NETWORK_LIMIT, authBucket, trustedAuthNetwork,
} from "./auth-policy";

/** Each attempt reserves capacity atomically, before checking a password or invite. */
async function reserveAttempt(key: string, limit: number): Promise<boolean> {
  const expires = sql`now() + ${AUTH_WINDOW_MINUTES}::integer * interval '1 minute'`;
  const expired = sql`${authRateLimits.expiresAt} <= now()`;
  const [row] = await getDb().insert(authRateLimits)
    .values({ key, attempts: 1, expiresAt: expires })
    .onConflictDoUpdate({
      target: authRateLimits.key,
      set: {
        attempts: sql`case when ${expired} then 1 else least(${authRateLimits.attempts} + 1, ${limit + 1}) end`,
        expiresAt: sql`case when ${expired} then ${expires} else ${authRateLimits.expiresAt} end`,
      },
    }).returning({ attempts: authRateLimits.attempts });
  return Boolean(row && row.attempts <= limit);
}

export async function allowAuthAttempt(kind: "login" | "register", email: string): Promise<boolean> {
  const requestHeaders = await headers();
  const network = trustedAuthNetwork(process.env.VERCEL === "1", requestHeaders.get("x-vercel-forwarded-for"));
  // Outside Vercel, or with a missing/malformed trusted IP, use a shared bucket
  // rather than accepting a spoofable client header. Preview and production sharing
  // a DB also share these limits, intentionally.
  const allowed = await reserveAttempt(authBucket(`${kind}:network`, network), kind === "login" ? LOGIN_NETWORK_LIMIT : REGISTER_NETWORK_LIMIT);
  if (!allowed) return false;
  // Cleanup only after a permitted network attempt; expired rows cannot reset live buckets.
  await getDb().delete(authRateLimits).where(lt(authRateLimits.expiresAt, sql`now()`));
  return kind === "register" || await reserveAttempt(authBucket("login:account", email), LOGIN_ACCOUNT_LIMIT);
}
