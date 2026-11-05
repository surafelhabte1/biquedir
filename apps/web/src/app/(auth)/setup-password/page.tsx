import { OtpSetupForm } from "../../../features/auth/otp-setup-form";

export default function SetupPasswordPage() {
  return <section className="card"><p className="eyebrow">PHONE VERIFICATION</p><h1>Set up your password</h1><p className="intro">Use the phone number registered by your organization administrator. After OTP verification, you can create your sign-in password.</p><OtpSetupForm /><p className="registration-login-link"><a href="/login">Back to sign in</a></p></section>;
}
