"use client";

import { useRouter, useSearchParams } from "next/navigation";
import { useRef, useState, type FormEvent } from "react";
import { AlertCircle, Eye, EyeOff, Loader2 } from "lucide-react";

import { loginAdminAction } from "@/actions/auth";
import { TurnstileField } from "@/components/admin/turnstile-field";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

export function LoginForm() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const nextPath = searchParams.get("next");
  const safeRedirect =
    nextPath &&
    (nextPath === "/admin" || nextPath.startsWith("/admin/")) &&
    !nextPath.includes("..") &&
    !nextPath.includes("\\")
      ? nextPath
      : "/admin";

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [emailEdited, setEmailEdited] = useState(false);
  const [passwordEdited, setPasswordEdited] = useState(false);
  const [website, setWebsite] = useState("");
  const [turnstileToken, setTurnstileToken] = useState<string | null>(null);
  const [showPassword, setShowPassword] = useState(false);
  const [busy, setBusy] = useState(false);
  const [resetSignal, setResetSignal] = useState(0);
  const [serverError, setServerError] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<{
    email?: string;
    password?: string;
    turnstile?: string;
  }>({});

  const alertRef = useRef<HTMLDivElement | null>(null);

  function validateEmail(value: string): string | undefined {
    const trimmed = value.trim();
    if (!trimmed || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmed)) {
      return "Masukkan alamat email yang valid.";
    }
    return undefined;
  }

  function validatePassword(value: string): string | undefined {
    if (!value) return "Password wajib diisi.";
    return undefined;
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;

    const nextErrors: typeof fieldErrors = {};
    const emailErr = validateEmail(email);
    const passwordErr = validatePassword(password);
    if (emailErr) nextErrors.email = emailErr;
    if (passwordErr) nextErrors.password = passwordErr;
    if (!turnstileToken) {
      nextErrors.turnstile = "Selesaikan verifikasi keamanan terlebih dahulu.";
    }

    if (Object.keys(nextErrors).length > 0) {
      setEmailEdited(true);
      setPasswordEdited(true);
      setFieldErrors(nextErrors);
      setServerError(null);
      if (nextErrors.email) {
        document.getElementById("login-email")?.focus();
      } else if (nextErrors.password) {
        document.getElementById("login-password")?.focus();
      }
      return;
    }

    setFieldErrors({});
    setServerError(null);
    setBusy(true);

    try {
      const result = await loginAdminAction({
        email: email.trim(),
        password,
        turnstileToken: turnstileToken ?? "",
        website,
      });

      if (!result.ok) {
        setServerError(result.error);
        setBusy(false);
        setTurnstileToken(null);
        setResetSignal((n) => n + 1);
        requestAnimationFrame(() => alertRef.current?.focus());
        return;
      }

      router.replace(safeRedirect);
      router.refresh();
    } catch {
      setServerError("Gagal masuk ke panel admin. Coba lagi beberapa saat.");
      setBusy(false);
      setTurnstileToken(null);
      setResetSignal((n) => n + 1);
      requestAnimationFrame(() => alertRef.current?.focus());
    }
  }

  return (
    <Card className="w-full max-w-md border-border shadow-sm">
      <CardHeader className="space-y-1 text-center">
        <div className="mx-auto mb-2 flex size-11 items-center justify-center rounded-lg bg-brand font-heading text-base font-extrabold text-white">
          SB
        </div>
        <CardTitle className="font-heading text-2xl font-extrabold">
          Panel Admin Sinar Berkah
        </CardTitle>
        <CardDescription>
          Masuk menggunakan akun administrator untuk mengelola konten website.
        </CardDescription>
      </CardHeader>

      <CardContent>
        <form onSubmit={handleSubmit} noValidate className="space-y-5">
          {/* Honeypot field hidden from users and assistive technologies */}
          <div
            aria-hidden="true"
            style={{
              position: "absolute",
              left: "-9999px",
              width: "1px",
              height: "1px",
              overflow: "hidden",
            }}
          >
            <label htmlFor="login-website">Website</label>
            <input
              id="login-website"
              name="website"
              type="text"
              value={website}
              onChange={(e) => setWebsite(e.target.value)}
              tabIndex={-1}
              autoComplete="off"
              aria-hidden="true"
            />
          </div>

          {serverError ? (
            <div
              ref={alertRef}
              role="alert"
              tabIndex={-1}
              className="flex items-start gap-2.5 rounded-lg border border-destructive/40 bg-destructive/10 px-3.5 py-2.5 text-sm text-destructive focus-visible:outline-2 focus-visible:outline-ring"
            >
              <AlertCircle className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
              <p>{serverError}</p>
            </div>
          ) : null}

          <div className="space-y-4">
            <div className="space-y-1.5">
              <Label htmlFor="login-email">
                Email <span aria-hidden="true" className="text-destructive">*</span>
              </Label>
              <Input
                id="login-email"
                name="email"
                type="email"
                inputMode="email"
                value={email}
                onChange={(e) => {
                  const next = e.target.value;
                  setEmail(next);
                  setEmailEdited(true);
                  if (fieldErrors.email && !validateEmail(next)) {
                    setFieldErrors((prev) => ({ ...prev, email: undefined }));
                  }
                }}
                onBlur={() => {
                  if (!emailEdited) return;
                  setFieldErrors((prev) => ({
                    ...prev,
                    email: validateEmail(email),
                  }));
                }}
                autoComplete="username"
                autoCorrect="off"
                autoCapitalize="none"
                spellCheck={false}
                enterKeyHint="next"
                required
                aria-invalid={Boolean(fieldErrors.email)}
                aria-describedby={fieldErrors.email ? "login-email-error" : undefined}
                className="text-base"
              />
              {fieldErrors.email ? (
                <p id="login-email-error" className="text-xs font-medium text-destructive">
                  {fieldErrors.email}
                </p>
              ) : null}
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="login-password">
                Password <span aria-hidden="true" className="text-destructive">*</span>
              </Label>
              <div className="relative">
                <Input
                  id="login-password"
                  name="password"
                  type={showPassword ? "text" : "password"}
                  value={password}
                  onChange={(e) => {
                    const next = e.target.value;
                    setPassword(next);
                    setPasswordEdited(true);
                    if (fieldErrors.password && !validatePassword(next)) {
                      setFieldErrors((prev) => ({ ...prev, password: undefined }));
                    }
                  }}
                  onBlur={() => {
                    if (!passwordEdited) return;
                    setFieldErrors((prev) => ({
                      ...prev,
                      password: validatePassword(password),
                    }));
                  }}
                  autoComplete="current-password"
                  enterKeyHint="done"
                  required
                  aria-invalid={Boolean(fieldErrors.password)}
                  aria-describedby={fieldErrors.password ? "login-password-error" : undefined}
                  className="pr-12 text-base"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((prev) => !prev)}
                  aria-label={showPassword ? "Sembunyikan kata sandi" : "Tampilkan kata sandi"}
                  aria-pressed={showPassword}
                  className="absolute top-1/2 right-1 flex size-11 -translate-y-1/2 items-center justify-center rounded-md text-muted-foreground transition-colors hover:bg-accent hover:text-foreground"
                >
                  {showPassword ? (
                    <EyeOff className="size-4" aria-hidden="true" />
                  ) : (
                    <Eye className="size-4" aria-hidden="true" />
                  )}
                </button>
              </div>
              {fieldErrors.password ? (
                <p id="login-password-error" className="text-xs font-medium text-destructive">
                  {fieldErrors.password}
                </p>
              ) : null}
            </div>
          </div>

          <div className="flex flex-col items-center">
            <TurnstileField
              action="login"
              resetSignal={resetSignal}
              onTokenChange={(token) => {
                setTurnstileToken(token);
                if (token && fieldErrors.turnstile) {
                  setFieldErrors((prev) => ({ ...prev, turnstile: undefined }));
                }
              }}
            />
            {fieldErrors.turnstile ? (
              <p role="alert" className="mt-1 text-xs font-medium text-destructive">
                {fieldErrors.turnstile}
              </p>
            ) : null}
          </div>

          <Button
            type="submit"
            size="lg"
            className="min-h-12 w-full bg-brand text-white hover:bg-brand-hover"
            disabled={busy}
          >
            {busy ? (
              <>
                <Loader2 className="mr-2 size-4 animate-spin" aria-hidden="true" />
                Memeriksa...
              </>
            ) : (
              "Masuk"
            )}
          </Button>
        </form>
      </CardContent>
    </Card>
  );
}
