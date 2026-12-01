import { OtpSetupForm } from "../../../features/auth/otp-setup-form";
import { getT } from "../../../i18n/server";

export default async function SetupPasswordPage() {
  const t = await getT();
  return <section className="card"><p className="eyebrow">{t("PHONE VERIFICATION")}</p><h1>{t("Set up your password")}</h1><p className="intro">{t("Use the phone number registered by your organization administrator. After OTP verification, you can create your sign-in password.")}</p><OtpSetupForm /><p className="registration-login-link"><a href="/login">{t("Back to sign in")}</a></p></section>;
}
