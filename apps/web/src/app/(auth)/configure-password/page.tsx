import { ConfigurePasswordForm } from "../../../features/auth/configure-password-form";
import { getT } from "../../../i18n/server";

export default async function ConfigurePasswordPage({ searchParams }: { searchParams: Promise<{ phone?: string; token?: string; reset?: string }> }) {
  const params = await searchParams;
  const t = await getT();
  // An existing account chose to replace its password after verifying the phone.
  const reset = params.reset === "1";
  return <section className="card"><p className="eyebrow">{t("PASSWORD SETUP")}</p><h1>{reset ? t("Set a new password") : t("Create your password")}</h1><p className="intro">{reset ? t("Set a new password for your account. Saving it signs your account out on every device.") : t("Create a password to sign in with your verified phone number.")}</p><ConfigurePasswordForm phone={params.phone ?? ""} token={params.token ?? ""} /><p className="registration-login-link"><a href="/setup-password">{t("Start phone verification again")}</a></p></section>;
}
