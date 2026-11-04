import * as EdirValidation from "../../../../packages/validation/src/edir/index.js";
import * as EqubValidation from "../../../../packages/validation/src/equb/index.js";

export type WorkspaceFormValues = {
  name: string;
  description: string;
  administratorName: string;
  administratorPhone: string;
};

function formValue(data: FormData, key: string) {
  return String(data.get(key) ?? "").trim();
}

export function workspaceFormValues(data: FormData): WorkspaceFormValues {
  return {
    name: formValue(data, "name"),
    description: formValue(data, "description"),
    administratorName: formValue(data, "administratorName"),
    administratorPhone: formValue(data, "administratorPhone"),
  };
}

function workspacePayload(values: WorkspaceFormValues) {
  const description = values.description.trim();
  return {
    name: values.name.trim(),
    profile: {
      ...(description ? { description } : {}),
      administrator: {
        name: values.administratorName.trim(),
        phone: values.administratorPhone.trim(),
      },
    },
  };
}

export function workspaceFormErrors(
  product: "EDIR" | "EQUB",
  values: WorkspaceFormValues,
): Partial<Record<keyof WorkspaceFormValues, string>> {
  const schema = product === "EDIR" ? EdirValidation.WorkspaceCreate : EqubValidation.CreateWorkspaceSchema;
  const result = schema.safeParse(workspacePayload(values));
  const errors: Partial<Record<keyof WorkspaceFormValues, string>> = {};
  if (result.success) return errors;

  for (const issue of result.error.issues) {
    const path = issue.path.map(String);
    const key = path[0] === "name"
      ? "name"
      : path[0] === "profile" && path[1] === "description"
        ? "description"
        : path[0] === "profile" && path[1] === "administrator" && path[2] === "name"
          ? "administratorName"
          : path[0] === "profile" && path[1] === "administrator" && path[2] === "phone"
            ? "administratorPhone"
            : undefined;
    if (key && !errors[key]) errors[key] = issue.message;
  }
  return errors;
}

export function workspaceFormPayload(data: FormData) {
  return workspacePayload(workspaceFormValues(data));
}
