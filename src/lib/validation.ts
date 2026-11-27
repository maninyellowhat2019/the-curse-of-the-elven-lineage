export type AuthState = { error?: string };

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export const PASSWORD_MIN_LENGTH = 8;

export function normalizeEmail(value: string): string {
  return value.trim().toLowerCase();
}

export function validateRegistration(input: {
  displayName: string;
  email: string;
  password: string;
  confirmPassword: string;
}): string | null {
  if (input.displayName.length < 2 || input.displayName.length > 40) {
    return "Имя должно быть от 2 до 40 символов.";
  }

  if (!EMAIL_RE.test(input.email)) {
    return "Укажите корректный email.";
  }

  if (input.password.length < PASSWORD_MIN_LENGTH) {
    return `Пароль должен быть не короче ${PASSWORD_MIN_LENGTH} символов.`;
  }

  if (input.password !== input.confirmPassword) {
    return "Пароли не совпадают.";
  }

  return null;
}
