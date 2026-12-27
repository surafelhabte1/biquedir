import { WorkspaceMessage } from "@/src/components/common/workspace-components";
import { EdirWorkspaceRoute } from "@/src/components/edir/edir-workspace";
import { EdirMemberImport } from "@/src/components/edir/member-import";
import { MemberImportSuccessModal } from "@/src/components/edir/member-import-success-modal";
import { useState } from "react";
import type { MembershipImportResult } from "../../../../packages/contracts/src/edir";
import { translateKey } from "@/i18n/translationUtil";
import en from "@/i18n/locales/en.json";
import { useQueryClient } from "@tanstack/react-query";
import { router } from "expo-router";

export default function EdirImportMembersRoute() {
  const queryClient = useQueryClient();
  const [importResult, setImportResult] =
    useState<MembershipImportResult | null>(null);
  return (
    <>
      <EdirWorkspaceRoute
        selectedTab="import-members"
        title={translateKey(en.edir.memberImport.title)}
        showBackIcon
        renderContent={({ data, tenantId }) =>
          data.workspace && data.actions?.importHouseholds ? (
            <EdirMemberImport
              tenantId={tenantId}
              workspace={data.workspace}
              data={data}
              onImported={(summary) => {
                void Promise.all([
                  queryClient.invalidateQueries({
                    queryKey: [
                      "edir-members",
                      tenantId,
                      data.workspace?.workspaceId,
                    ],
                  }),
                  queryClient.invalidateQueries({
                    queryKey: ["edir-workspace", tenantId],
                  }),
                ]);
                setImportResult(summary);
              }}
            />
          ) : (
            <WorkspaceMessage
              title={translateKey(en.edir.memberImport.title)}
              description={translateKey(en.edir.membersUnavailable)}
            />
          )
        }
      />
      <MemberImportSuccessModal
        result={importResult}
        onDone={() => {
          setImportResult(null);
          router.back();
        }}
      />
    </>
  );
}
