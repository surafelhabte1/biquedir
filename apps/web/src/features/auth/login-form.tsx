"use client";

import { useState, type FormEvent } from "react";
import { authClient } from "../../lib/auth/client";
import { Button, Field, Input, Notice } from "../../components/ui";

export function LoginForm() {
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pending) return;
    const fields = new FormData(event.currentTarget);
    setPending(true);
    setError("");
    try {
      const result = await authClient.signIn.email({
        email: String(fields.get("email")).trim(),
        password: String(fields.get("password")),
      });
      if (result.error) {
        setError(
          "Unable to sign in. Check your email and password and try again.",
        );
      } else {
        window.location.replace("/welcome");
        return;
      }
    } catch {
      setError("Unable to sign in. Please try again.");
    }
    setPending(false);
  }
  return (
    <form onSubmit={submit} aria-busy={pending}>
      <Field id="email" label="Email address"><Input
        id="email"
        name="email"
        type="email"
        autoComplete="username"
        required
        disabled={pending}
      /></Field>
      <Field id="password" label="Password"><Input
        id="password"
        name="password"
        type="password"
        autoComplete="current-password"
        required
        disabled={pending}
      /></Field>
      {error && <Notice tone="error">{error}</Notice>}
      <Button type="submit" disabled={pending}>
        {pending ? "Signing in…" : "Sign in"}
      </Button>
    </form>
  );
}
