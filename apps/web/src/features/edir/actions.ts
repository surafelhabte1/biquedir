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
  if (!result.ok) {
    const t = await getT();
    const expiry = result.message.match(/^The next contribution date \((\d{4}-\d{2}-\d{2})\) is after this EDIR plan expires \((\d{4}-\d{2}-\d{2})\)\. Renew the subscription before generating it early\.$/);
    if (expiry) {
      return {
        ...result,
        message: t("The next contribution date ({nextDate}) is after this EDIR plan expires ({expiryDate}). Renew the subscription before generating it early.", {
          nextDate: expiry[1]!,
          expiryDate: expiry[2]!,
        }),
      };
    }
    const advanceDate = result.message.match(/^Advance contribution payments are recorded for (\d{4}-\d{2}-\d{2})\. Generate that period before changing the schedule\.$/);
    if (advanceDate) {
      return { ...result, message: t("Advance contribution payments are recorded for {periodStart}. Generate that period before changing the schedule.", { periodStart: advanceDate[1]! }) };
    }
    const lastPaidDate = result.message.match(/^At least one member must pay the (\d{4}-\d{2}-\d{2}) contribution before the next contribution can be generated early\.$/);
    if (lastPaidDate) {
      return { ...result, message: t("At least one member must pay the {periodStart} contribution before the next contribution can be generated early.", { periodStart: lastPaidDate[1]! }) };
    }
    const scheduledDate = result.message.match(/^A contribution schedule already exists on (\d{4}-\d{2}-\d{2})\. Choose a later effective date\.$/);
    if (scheduledDate) {
      return { ...result, message: t("A contribution schedule already exists on {effectiveDate}. Choose a later effective date.", { effectiveDate: scheduledDate[1]! }) };
    }
    return { ...result, message: t(result.message) };
  }
  return result;
}
