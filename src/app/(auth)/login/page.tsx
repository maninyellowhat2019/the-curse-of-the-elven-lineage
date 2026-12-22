"use client";
import {ActionProgress} from "@/components/navigation-progress";


import { useActionState } from "react";
import Link from "@/components/navigation-progress";
import { loginAction } from "@/lib/actions/auth";
import type { AuthState } from "@/lib/validation";
import { Alert, Field, SubmitButton } from "@/components/form";

const initialState: AuthState = {};

export default function LoginPage() {
  const [state, formAction, pending] = useActionState(loginAction, initialState);

  return (
    <form
      action={formAction}
      className="folio-frame space-y-4 rounded-2xl border border-line bg-panel p-6 shadow-xl shadow-black/20"
    ><ActionProgress/>
      <div className="space-y-1">
        <h2 className="text-lg font-semibold">Вход</h2>
        <p className="text-sm text-zinc-400">Войдите, чтобы открыть кампанию.</p>
      </div>

      <Field label="Email" name="email" type="email" autoComplete="email" required />
      <Field
        label="Пароль"
        name="password"
        type="password"
        autoComplete="current-password"
        required
      />

      {state.error ? <Alert>{state.error}</Alert> : null}

      <SubmitButton pending={pending}>{pending ? "Входим…" : "Войти"}</SubmitButton>

      <p className="text-center text-sm text-zinc-400">
        Нет аккаунта?{" "}
        <Link href="/register" className="font-medium text-accent hover:underline">
          Зарегистрироваться
        </Link>
      </p>
    </form>
  );
}
