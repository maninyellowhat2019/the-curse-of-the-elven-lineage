import { headers } from "next/headers";
import { and, eq, lt, sql } from "drizzle-orm";
import { getDb } from "@/db";
import { authRateLimits as limits } from "@/db/schema";
import { AUTH_WINDOW_MINUTES, LOGIN_ACCOUNT_LIMIT, LOGIN_NETWORK_LIMIT, REGISTER_NETWORK_LIMIT, authBucket, trustedAuthNetwork } from "./auth-policy";
export async function reserveAttempt(key: string, limit: number) {
  const expires = sql`now() + ${AUTH_WINDOW_MINUTES}::integer * interval '1 minute'`;
  const expired = sql`${limits.expiresAt} <= now()`;
  const [reservation] = await getDb().insert(limits).values({
    key,
    attempts: 1,
    expiresAt: expires
  }).onConflictDoUpdate({
    target: limits.key,
    set: {
      attempts: sql`case when ${expired} then 1 else ${limits.attempts} + 1 end`,
      clearedThrough: sql`case when ${expired} then 0 else ${limits.clearedThrough} end`,
      expiresAt: sql`case when ${expired} then ${expires} else ${limits.expiresAt} end`
    },
    setWhere: sql`${expired} or ${limits.attempts} - ${limits.clearedThrough} < ${limit}`
  }).returning({
    key: limits.key,
    sequence: limits.attempts,
    window: sql<string>`extract(epoch from ${limits.expiresAt})::text`
  });
  return reservation ?? null;
}

// A late success must not erase later attempts or affect another window.
export async function finishLogin(ticket: NonNullable<Awaited<ReturnType<typeof reserveAttempt>>>) {
  await getDb().update(limits).set({
    clearedThrough: sql`greatest(${limits.clearedThrough}, ${ticket.sequence})`
  }).where(and(eq(limits.key, ticket.key), sql`extract(epoch from ${limits.expiresAt}) = ${ticket.window}::numeric`));
}
export async function allowAuthAttempt(kind: "login" | "register", email: string) {
  const requestHeaders = await headers();
  const network = trustedAuthNetwork(process.env.VERCEL === "1", requestHeaders.get("x-vercel-forwarded-for"));
  const ticket = await reserveAttempt(authBucket(`${kind}:network`, network), kind === "login" ? LOGIN_NETWORK_LIMIT : REGISTER_NETWORK_LIMIT);
  if (!ticket) return null;
  await getDb().delete(limits).where(lt(limits.expiresAt, sql`now()`));
  if (kind === "register") return ticket;
  return reserveAttempt(authBucket("login:account", email), LOGIN_ACCOUNT_LIMIT);
}
