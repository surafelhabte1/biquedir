"use client"; import { useT } from "../../i18n/client";

import { useRouter } from "next/navigation";
import { Field, Select } from "../../components/ui";

export function EdirWorkspaceSelector({
  workspaces,
  currentWorkspaceId,
  tenantId,
}: {
  workspaces: Array<{ workspaceId: string; name: string }>;
  currentWorkspaceId?: string;
  tenantId: string;
}) { const t = useT();
  const router = useRouter();
  if (workspaces.length <= 1) return null;
  return (
    <div className="ui-workspace-control" style={{ marginBottom: "16px" }}>
      <Field id="edir-audit-workspace" label={t("Current Edir")}>
        <Select
          id="edir-audit-workspace"
          value={currentWorkspaceId ?? ""}
          onChange={(e) => {
            router.push(`/workspace/${encodeURIComponent(tenantId)}/edir/audit-log?edir=${encodeURIComponent(e.target.value)}`);
          }}
        >
          {workspaces.map((w) => (
            <option key={w.workspaceId} value={w.workspaceId}>
              {w.name}
            </option>
          ))}
        </Select>
      </Field>
    </div>
  );
}

