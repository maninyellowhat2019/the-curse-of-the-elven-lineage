"use server";

import { databaseFailure } from "@/lib/safe-error";

import { redirect } from "next/navigation";
import { count, eq, sql } from "drizzle-orm";
import { getDb } from "@/db";
import { campaigns, memberships, users } from "@/db/schema";
import { createSession, destroySession, hashPassword, verifyPassword } from "@/lib/auth";
import { normalizeEmail, validateRegistration, type AuthState } from "@/lib/validation";
import { AUTH_INPUT_MAX, inviteCodeConfigured, matchesInviteCode } from "@/lib/auth-policy";
import { allowAuthAttempt, finishLogin } from "@/lib/auth-rate-limit";

const RATE_ERROR = "Слишком много попыток. Попробуйте снова через 15 минут.";
const SERVICE_ERROR = "Не удалось выполнить запрос. Попробуйте позже.";
// Same scrypt workload for a nonexistent account, without storing any real password.
const DUMMY_HASH = `scrypt$${"00".repeat(16)}$${"00".repeat(64)}`;

export async function registerAction(_prev: AuthState, formData: FormData): Promise<AuthState> {
  const expectedCode = process.env.CAMPAIGN_INVITE_CODE;
  if (!inviteCodeConfigured(expectedCode)) return { error: "Регистрация закрыта. Обратитесь к мастеру игры." };
  const displayName = String(formData.get("displayName") ?? "").trim();
  const email = normalizeEmail(String(formData.get("email") ?? ""));
  const password = String(formData.get("password") ?? "");
  const confirmPassword = String(formData.get("confirmPassword") ?? "");
  if (email.length > 254 || password.length > AUTH_INPUT_MAX || confirmPassword.length > AUTH_INPUT_MAX) return { error: "Превышено допустимое ограничение длины поля." };

  try {
    if (!(await allowAuthAttempt("register", email))) return { error: RATE_ERROR };
    if (!matchesInviteCode(expectedCode, formData.get("inviteCode"))) return { error: "Неверный код приглашения. Обратитесь к мастеру игры." };
    const validationError = validateRegistration({ displayName, email, password, confirmPassword });
    if (validationError) return { error: validationError };
    const passwordHash = await hashPassword(password);
    // Registration and first-DM assignment must be atomic, including concurrent signups.
    const result = await getDb().transaction(async (tx) => {
      await tx.execute(sql`select pg_advisory_xact_lock(hashtextextended('dnd:registration:v1', 0))`);
      const [existing] = await tx.select({ id: users.id }).from(users).where(eq(users.email, email)).limit(1);
      if (existing) return null;
      const [{ value: userCount }] = await tx.select({ value: count() }).from(users);
      let [campaign] = await tx.select({ id: campaigns.id }).from(campaigns).limit(1);
      if (!campaign) {
        [campaign] = await tx.insert(campaigns).values({ name: "Наша кампания" }).returning({ id: campaigns.id });
      }
      const [user] = await tx.insert(users).values({ displayName, email, passwordHash }).returning({ id: users.id });
      await tx.insert(memberships).values({ userId: user.id, campaignId: campaign.id, role: userCount === 0 ? "DM" : "PLAYER" });
      return user.id;
    });
    if (!result) return { error: "Не удалось создать аккаунт. Проверьте данные или войдите в существующий аккаунт." };
    await createSession(result);
  } catch {
    // Fail closed; do not log SQL parameters, credentials or invitation secrets.
    console.error("[auth] registration failed");
    return { error: SERVICE_ERROR };
  }
  redirect("/");
}

export async function loginAction(_prev: AuthState, formData: FormData): Promise<AuthState> {
  const email = normalizeEmail(String(formData.get("email") ?? ""));
  const password = String(formData.get("password") ?? "");
  if (!email || !password) return { error: "Введите email и пароль." };
  if (email.length > 254 || password.length > AUTH_INPUT_MAX) return { error: "Неверный email или пароль." };
  try {
    const ticket = await allowAuthAttempt("login", email);
    if (!ticket) return { error: RATE_ERROR };
    const [user] = await getDb().select({ id: users.id, passwordHash: users.passwordHash })
      .from(users).where(eq(users.email, email)).limit(1);
    const verified = await verifyPassword(password, user?.passwordHash ?? DUMMY_HASH);
    if (!user || !verified) return { error: "Неверный email или пароль." };
    await finishLogin(ticket);
    await createSession(user.id);
  } catch {
    console.error("[auth] login failed");
    return { error: SERVICE_ERROR };
  }
  redirect("/");
}

export async function logoutAction(): Promise<void> {
  try {
    await destroySession();
    redirect("/login");
  } catch (error) {
    throw new Error(databaseFailure("logoutAction", error).error);
  }
}
