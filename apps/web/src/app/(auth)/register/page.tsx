import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { readSession } from "../../../lib/auth/session";
import { RegistrationForm } from "../../../features/auth/registration-form";
import { getT } from "../../../i18n/server";

export default async function RegisterPage() {
  if (await readSession((await headers()).get("cookie") ?? "")) redirect("/welcome");
  const t = await getT();
  return (
    <section className="card registration-card">
      <p className="eyebrow">{t("GET STARTED")}</p>
      <h1>{t("Register with BIQUEDIR")}</h1>
      <RegistrationForm />
    </section>
  );
}
