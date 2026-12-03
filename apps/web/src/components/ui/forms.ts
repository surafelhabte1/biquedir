import { translateClientMessage as tm } from "../../i18n/client-message.ts";

export type ValidationIssue = {
  path: readonly PropertyKey[];
  message: string;
};

export function validationFieldErrors(
  issues: readonly ValidationIssue[],
  fields: Record<string, string> = {},
): Record<string, string> {
  const errors: Record<string, string> = {};
  for (const issue of issues) {
    const path = issue.path.map(String).join(".");
    const field = fields[path] ?? fields[String(issue.path[0])];
    if (field && !errors[field]) errors[field] = tm(issue.message);
  }
  return errors;
}

export function validationMessage(issues: readonly ValidationIssue[]): string {
  return tm(issues[0]?.message ?? "Check the required fields and try again.");
}

export function formErrors(form: HTMLFormElement): Record<string, string> {
  const errors: Record<string, string> = {};
  for (const control of Array.from(form.elements)) {
    if (
      "validity" in control &&
      "validationMessage" in control &&
      !(control as HTMLInputElement).validity.valid
    )
      errors[control.id] = (control as HTMLInputElement).validationMessage;
    else if (
      "required" in control &&
      "value" in control &&
      control.required &&
      typeof control.value === "string" &&
      !control.value.trim()
    )
      errors[control.id] = "Enter a value.";
  }
  return errors;
}
