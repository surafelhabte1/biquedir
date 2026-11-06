import { ConfigurePasswordForm } from "../../../features/auth/configure-password-form";

export default async function ConfigurePasswordPage({ searchParams }: { searchParams: Promise<{ phone?: string; token?: string }> }) {
  const params = await searchParams;
  return <section className="card"><p className="eyebrow">PASSWORD SETUP</p><h1>Create your password</h1><p className="intro">Create a password to sign in with your verified phone number.</p><ConfigurePasswordForm phone={params.phone ?? ""} token={params.token ?? ""} /><p className="registration-login-link"><a href="/setup-password">Start phone verification again</a></p></section>;
}
