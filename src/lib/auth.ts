import {timedRead} from "@/lib/performance";
import { createHash, randomBytes, scrypt as scryptCallback, timingSafeEqual } from "node:crypto";
import { promisify } from "node:util";
import { cache } from "react";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { and, eq, gt } from "drizzle-orm";
import { getDb } from "@/db";
import { campaigns, memberships, sessions, users, type Role } from "@/db/schema";

const scrypt = promisify(scryptCallback) as (
  password: string | Buffer,
  salt: string | Buffer,
  keylen: number,
) => Promise<Buffer>;

export const SESSION_COOKIE = "dnd_session";
const SESSION_TTL_MS = 30 * 24 * 60 * 60 * 1000;

export async function hashPassword(password: string): Promise<string> {
  const salt = randomBytes(16);
  const hash = await scrypt(password, salt, 64);

  return `scrypt$${salt.toString("hex")}$${hash.toString("hex")}`;
}

export async function verifyPassword(password: string, stored: string): Promise<boolean> {
  const [scheme, saltHex, hashHex] = stored.split("$");

  if (scheme !== "scrypt" || !saltHex || !hashHex) {
    return false;
  }

  const hash = await scrypt(password, Buffer.from(saltHex, "hex"), 64);
  const expected = Buffer.from(hashHex, "hex");

  return hash.length === expected.length && timingSafeEqual(hash, expected);
}

function hashToken(token: string): string {
  return createHash("sha256").update(token).digest("hex");
}

export async function createSession(userId: string): Promise<void> {
  const token = randomBytes(32).toString("base64url");
  const expiresAt = new Date(Date.now() + SESSION_TTL_MS);

  await getDb().insert(sessions).values({ id: hashToken(token), userId, expiresAt });

  const store = await cookies();
  store.set(SESSION_COOKIE, token, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    expires: expiresAt,
  });
}

export async function destroySession(): Promise<void> {
  const store = await cookies();
  const token = store.get(SESSION_COOKIE)?.value;

  if (token) {
    await getDb().delete(sessions).where(eq(sessions.id, hashToken(token)));
  }

  store.delete(SESSION_COOKIE);
}

export type Session = {
  user: {
    id: string;
    email: string;
    displayName: string;
  };
  campaign: { id: string; name: string } | null;
  role: Role;
};

// A query fragment, never a cross-request authorization cache. Pages can read
// their data in the same statement and snapshot as the session check.
export const sessionSource = cache(async () => {
  const token = (await cookies()).get(SESSION_COOKIE)?.value;
  if (!token) return null;
  return getDb()
    .select({
      userId: sessions.userId,
      email: users.email,
      displayName: users.displayName,
      role: memberships.role,
      campaignId: memberships.campaignId,
      campaignName: campaigns.name,
    })
    .from(sessions)
    .innerJoin(users, eq(users.id, sessions.userId))
    .leftJoin(memberships, eq(memberships.userId, users.id))
    .leftJoin(campaigns, eq(campaigns.id, memberships.campaignId))
    .where(and(eq(sessions.id, hashToken(token)), gt(sessions.expiresAt, new Date())))
    .orderBy(memberships.createdAt, memberships.campaignId)
    .limit(1)
    .as("viewer");
});

/** Текущая сессия. Кэшируется в пределах одного запроса. */
export const getSession = cache(async (): Promise<Session | null> => {
  const viewer = await sessionSource();
  if (!viewer) return null;
  const rows = await timedRead("auth.session", getDb().select().from(viewer));

  const row = rows[0];

  if (!row) {
    return null;
  }

  return {
    user: {
      id: row.userId,
      email: row.email,
      displayName: row.displayName,
    },
    campaign:
      row.campaignId && row.campaignName
        ? { id: row.campaignId, name: row.campaignName }
        : null,
    role: (row.role as Role | null) ?? "PLAYER",
  };
});

export async function requireSession(): Promise<Session> {
  const session = await getSession();

  if (!session) {
    redirect("/login");
  }

  return session;
}
