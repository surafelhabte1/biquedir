import { WorkspaceMessage } from "@/src/components/common/workspace-components";
import { EdirWorkspaceRoute } from "@/src/components/edir/edir-workspace";
import { RegistrationSettingsDetails } from "@/src/components/edir/dashboard/registration-settings-details";
import { translateKey } from "@/i18n/translationUtil";
import en from "@/i18n/locales/en.json";

export default function EdirRegistrationSettingsRoute() {
  return (
    <EdirWorkspaceRoute
      selectedTab="registration-settings"
      title={translateKey(en.more.registration.title)}
      showBackIcon
      renderContent={({ data }) =>
        data.workspace ? (
          <RegistrationSettingsDetails workspace={data.workspace} />
        ) : (
          <WorkspaceMessage
            title={translateKey(en.more.registration.title)}
            description={translateKey(en.more.registration.unavailable)}
          />
        )
      }
    />
  );
}
