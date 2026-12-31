"use client";

import Link from "next/link";
import { useState, type FormEvent } from "react";
import { Field } from "./ui";
import { authClient } from "@/lib/auth-client";
import { DEMO_DAYS } from "@/lib/demo";

const TEXT = {
  login: { title: "Sign in", other: "New here?", link: "Create an account", href: "/signup" },
  signup: { title: "Create account", other: "Already have an account?", link: "Sign in", href: "/login" },
};

export function SignInForm({ mode }: { mode: "login" | "signup" }) {
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const { title, other, link, href } = TEXT[mode];

  async function run(request: () => Promise<{ error: { message?: string } | null }>) {
    setBusy(true);
    setError(null);
    const result = await request().catch(() => ({ error: { message: "Could not reach the server" } }));
    if (result.error) {
      setError(result.error.message ?? "Something went wrong. Please try again.");
      setBusy(false);
      return;
    }
    // A full page load, so nothing from an earlier user stays in memory.
    window.location.assign("/");
  }

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const text = (name: string) => String(form.get(name) ?? "");
    const login = { email: text("email").trim(), password: text("password") };
    void run(() =>
      mode === "login"
        ? authClient.signIn.email(login)
        : authClient.signUp.email({ ...login, name: text("name").trim() }),
    );
  }

  return (
    <section className="panel">
      <div className="panel-body stack">
        <div className="brand">
          <div className="mark">C</div>
          <div>
            <strong>CRM Workspace</strong>
            <small>by Ellie Afsari</small>
          </div>
        </div>
        <div className="demo">
          <button type="button" className="btn" disabled={busy} onClick={() => run(() => authClient.signIn.anonymous())}>
            Try the demo
          </button>
          <p className="sub">No account needed. You get your own sample records, deleted after {DEMO_DAYS} days.</p>
        </div>
        {error && (
          <p className="form-error" role="alert">
            {error}
          </p>
        )}
        <h1>{title}</h1>
        <form className="form-grid" onSubmit={submit}>
          {mode === "signup" && (
            <Field label="Name">
              <input name="name" required maxLength={120} autoComplete="name" />
            </Field>
          )}
          <Field label="Email">
            <input name="email" type="email" required autoComplete="email" />
          </Field>
          <Field label={mode === "signup" ? "Password (at least 8 characters)" : "Password"}>
            <input
              name="password"
              type="password"
              required
              minLength={mode === "signup" ? 8 : undefined}
              maxLength={128}
              autoComplete={mode === "signup" ? "new-password" : "current-password"}
            />
          </Field>
          <button type="submit" className="btn" disabled={busy}>
            {title}
          </button>
        </form>
        <p className="sub">
          {other} <Link href={href}>{link}</Link>
        </p>
      </div>
    </section>
  );
}
