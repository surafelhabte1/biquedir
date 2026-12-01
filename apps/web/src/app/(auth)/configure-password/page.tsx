import { ConfigurePasswordForm } from "../../../features/auth/configure-password-form";
import { getT } from "../../../i18n/server";

export default async function ConfigurePasswordPage({ searchParams }: { searchParams: Promise<{ phone?: string; token?: string }> }) {
  const params = await searchParams;
  const t = await getT();
  return <section className="card"><p className="eyebrow">{t("PASSWORD SETUP")}</p><h1>{t("Create your password")}</h1><p className="intro">{t("Create a password to sign in with your verified phone number.")}</p><ConfigurePasswordForm phone={params.phone ?? ""} token={params.token ?? ""} /><p className="registration-login-link"><a href="/setup-password">{t("Start phone verification again")}</a></p></section>;
}
