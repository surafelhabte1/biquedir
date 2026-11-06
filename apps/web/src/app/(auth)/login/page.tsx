import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { readSession } from "../../../lib/auth/session";
import { LoginForm } from "../../../features/auth/login-form";
import { Notice } from "../../../components/ui";

export default async function Login({ searchParams }: { searchParams?: Promise<{ setup?: string }> }) {
  if (await readSession((await headers()).get("cookie") ?? "")) redirect("/welcome");
  const params = await searchParams;
  return <section className="card"><p className="eyebrow">WELCOME BACK</p><h1>Sign in to BIQUEDIR</h1><p className="intro">Use your email or registered phone number and password to continue.</p>{params?.setup === "complete" && <Notice tone="success">Password saved. You can now sign in with your phone number.</Notice>}<LoginForm /><p className="registration-login-link"><a href="/setup-password">Set up your password with OTP</a></p><p className="registration-login-link">New to BIQUEDIR? <a href="/register">Register</a></p></section>;
}
