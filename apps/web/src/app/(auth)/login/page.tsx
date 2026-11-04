import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { readSession } from "../../../lib/auth/session";
import { LoginForm } from "../../../features/auth/login-form";

export default async function Login() {
  if (await readSession((await headers()).get("cookie") ?? "")) redirect("/welcome");
  return <section className="card"><p className="eyebrow">WELCOME BACK</p><h1>Sign in to BIQUEDIR</h1><p className="intro">Use your email or registered phone number and password to continue.</p><LoginForm /><p className="registration-login-link">New to BIQUEDIR? <a href="/register">Register</a></p></section>;
}
