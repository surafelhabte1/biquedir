"use server";
import { headers } from "next/headers";
import { requestEdir, type Operation } from "../../lib/edir";
export async function edirAction(
  tenant: string,
  operation: Operation,
  workspace: string,
  input: unknown,
) {
  return requestEdir(
    (await headers()).get("cookie") ?? "",
    tenant,
    operation,
    workspace,
    input,
  );
}
