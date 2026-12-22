"use client";
import {ActionProgress} from "@/components/navigation-progress";


import { useActionState } from "react";
import Link from "@/components/navigation-progress";
import { registerAction } from "@/lib/actions/auth";
import type { AuthState } from "@/lib/validation";
import { Alert, Field, SubmitButton } from "@/components/form";

const initialState: AuthState = {};

export default function RegisterPage() {
  const [state, formAction, pending] = useActionState(registerAction, initialState);

  return (
    <form
      action={formAction}
      className="folio-frame space-y-4 rounded-2xl border border-line bg-panel p-6 shadow-xl shadow-black/20"
    ><ActionProgress/>
      <div className="space-y-1">
        <h2 className="text-lg font-semibold">Регистрация</h2>
        <p className="text-sm text-zinc-400">Регистрация доступна по приглашению мастера.</p>
      </div>

      <Field label="Код приглашения" name="inviteCode" type="password" autoComplete="off" maxLength={1024} required />
      <Field
        label="Имя"
        name="displayName"
        autoComplete="nickname"
        placeholder="Как вас зовут за столом"
        required
      />
      <Field label="Email" name="email" type="email" autoComplete="email" required />
      <Field
        label="Пароль"
        name="password"
        type="password"
        autoComplete="new-password"
        placeholder="Минимум 8 символов"
        required
      />
      <Field
        label="Пароль ещё раз"
        name="confirmPassword"
        type="password"
        autoComplete="new-password"
        required
      />

      {state.error ? <Alert>{state.error}</Alert> : null}

      <SubmitButton pending={pending}>{pending ? "Создаём…" : "Создать аккаунт"}</SubmitButton>

      <p className="text-center text-sm text-zinc-400">
        Уже есть аккаунт?{" "}
        <Link href="/login" className="font-medium text-accent hover:underline">
          Войти
        </Link>
      </p>
    </form>
  );
}
