import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { readSession } from "../../../lib/auth/session";
import { RegistrationForm } from "../../../features/auth/registration-form";

export default async function RegisterPage() {
  if (await readSession((await headers()).get("cookie") ?? "")) redirect("/welcome");
  return (
    <section className="card registration-card">
      <p className="eyebrow">GET STARTED</p>
      <h1>Register with BIQUEDIR</h1>
      <RegistrationForm />
    </section>
  );
}
