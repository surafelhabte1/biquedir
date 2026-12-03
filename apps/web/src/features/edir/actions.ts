"use server";
import { headers } from "next/headers";
import { requestEdir, type Operation } from "../../lib/edir";
import { getT } from "../../i18n/server";
export async function edirAction(
  tenant: string,
  operation: Operation,
  workspace: string,
  input: unknown,
) {
  const result = await requestEdir(
    (await headers()).get("cookie") ?? "",
    tenant,
    operation,
    workspace,
    input,
  );
  // Error messages (ours and the API's) follow the language chosen on this browser.
  if (!result.ok) return { ...result, message: (await getT())(result.message) };
  return result;
}
