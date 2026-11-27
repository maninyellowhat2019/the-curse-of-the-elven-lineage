"use server";

import { redirect } from "next/navigation";
import { count, eq } from "drizzle-orm";
import { getDb } from "@/db";
import { campaigns, memberships, users } from "@/db/schema";
import { createSession, destroySession, hashPassword, verifyPassword } from "@/lib/auth";
import { normalizeEmail, validateRegistration, type AuthState } from "@/lib/validation";

export async function registerAction(_prev: AuthState, formData: FormData): Promise<AuthState> {
  const displayName = String(formData.get("displayName") ?? "").trim();
  const email = normalizeEmail(String(formData.get("email") ?? ""));
  const password = String(formData.get("password") ?? "");
  const confirmPassword = String(formData.get("confirmPassword") ?? "");

  const validationError = validateRegistration({ displayName, email, password, confirmPassword });

  if (validationError) {
    return { error: validationError };
  }

  const db = getDb();

  const existing = await db
    .select({ id: users.id })
    .from(users)
    .where(eq(users.email, email))
    .limit(1);

  if (existing.length > 0) {
    return { error: "Пользователь с таким email уже зарегистрирован." };
  }

  const [{ value: userCount }] = await db.select({ value: count() }).from(users);

  const [user] = await db
    .insert(users)
    .values({
      displayName,
      email,
      passwordHash: await hashPassword(password),
    })
    .returning({ id: users.id });

  // Первый зарегистрировавшийся становится мастером, остальные — игроками.
  const role = userCount === 0 ? "DM" : "PLAYER";

  let [campaign] = await db.select({ id: campaigns.id }).from(campaigns).limit(1);

  if (!campaign) {
    [campaign] = await db
      .insert(campaigns)
      .values({ name: "Наша кампания" })
      .returning({ id: campaigns.id });
  }

  await db.insert(memberships).values({
    userId: user.id,
    campaignId: campaign.id,
    role,
  });

  await createSession(user.id);
  redirect("/");
}

export async function loginAction(_prev: AuthState, formData: FormData): Promise<AuthState> {
  const email = normalizeEmail(String(formData.get("email") ?? ""));
  const password = String(formData.get("password") ?? "");

  if (!email || !password) {
    return { error: "Введите email и пароль." };
  }

  const db = getDb();

  const [user] = await db
    .select({ id: users.id, passwordHash: users.passwordHash })
    .from(users)
    .where(eq(users.email, email))
    .limit(1);

  if (!user || !(await verifyPassword(password, user.passwordHash))) {
    return { error: "Неверный email или пароль." };
  }

  await createSession(user.id);
  redirect("/");
}

export async function logoutAction(): Promise<void> {
  await destroySession();
  redirect("/login");
}
