import { OtpSetupForm } from "../../../features/auth/otp-setup-form";
import { getT } from "../../../i18n/server";

export default async function SetupPasswordPage({ searchParams }: { searchParams: Promise<{ phone?: string | string[]; reason?: string | string[] }> }) {
  const t = await getT();
  const params = await searchParams;
  const phone = typeof params.phone === "string" ? params.phone : "";
  const successor = params.reason === "successor";
  return <section className="card"><p className="eyebrow">{t("PHONE VERIFICATION")}</p><h1>{t("Set up your password")}</h1><p className="intro">{t("Use the phone number registered by your organization administrator. After OTP verification, you can create your sign-in password.")}</p>{successor && <p className="intro" role="status">{t("This household's phone number was changed. Verify it with an SMS code and set a new password before signing in.")}</p>}<OtpSetupForm initialPhone={phone} /><p className="registration-login-link"><a href="/login">{t("Back to sign in")}</a></p></section>;
}
