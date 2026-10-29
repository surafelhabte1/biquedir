import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { readSession } from "../lib/auth/session";

export default async function Home() {
  const session = await readSession((await headers()).get("cookie") ?? "");
  redirect(session ? "/welcome" : "/login");
}
