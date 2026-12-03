"use client";

import { useState } from "react";
import { authClient } from "../../lib/auth/client";
import { Button } from "../../components/ui";
import { useT } from "../../i18n/client";

export function SignOutButton() {
  const t = useT();
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");
  async function signOut() {
    setPending(true);
    setError("");
    try {
      const result = await authClient.signOut();
      if (result.error) throw new Error("Sign-out failed");
      window.location.replace("/login");
    } catch {
      setError(t("Unable to sign out. Please try again."));
      setPending(false);
    }
  }
  return (
    <>
      <Button variant="ghost" onClick={signOut} disabled={pending}>
        {pending ? t("Signing out...") : t("Sign out")}
      </Button>
      {error && <p className="error" role="alert">
        {error}
      </p>}
    </>
  );
}
