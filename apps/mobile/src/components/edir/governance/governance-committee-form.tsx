import {
  FormWrapper,
  type FieldConfig,
} from "@/src/components/forms/form-wrapper";
import { Index as ConfirmationModal } from "@/src/components/common/confirmation-modal";
import { Text } from "@/src/components/ui/text";
import {
  TextInput,
  textInputMode,
} from "@/src/components/ui/text-inputs";
import {
  useConfirmationModalStore,
  useModalStore,
} from "@/src/store/modal.store";
import Toast from "@/src/utils/toast";
import { getErrorMessage } from "@/src/utils/error-message";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { router } from "expo-router";
import { useState } from "react";
import { ActivityIndicator, Button } from "react-native-paper";
import { StyleSheet, View } from "react-native";
import {
  createCommittee,
  loadGovernanceData,
  updateCommittee,
} from "../data";
import { DateField } from "../date-field";
import { CommitteeCreate } from "../../../../../../packages/validation/src/edir";
import { translateKey } from "@/i18n/translationUtil";
import en from "@/i18n/locales/en.json";
import i18n from "@/i18n";

type CommitteeValues = { name: string; effectiveFrom: string };

function today() {
  const date = new Date();
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
}

const fields: FieldConfig<CommitteeValues>[] = [
  {
    name: "name",
    element: TextInput,
    props: { label: translateKey(en.edir.governance.committeeName), mode: textInputMode.OUTLINE, maxLength: 200 },
  },
  {
    name: "effectiveFrom",
    element: DateField,
    props: { label: translateKey(en.edir.governance.effectiveFrom, "edir.governance.effectiveFrom") },
  },
];

export function GovernanceCommitteeForm({
  tenantId,
  workspaceId,
  committeeId,
  onClose,
  headerShown = true,
}: {
  tenantId: string;
  workspaceId: string;
  committeeId?: string;
  onClose?: () => void;
  headerShown?: boolean;
}) {
  const queryClient = useQueryClient();
  const closeForm = onClose ?? (() => router.back());
  const openConfirmationModal = useConfirmationModalStore(
    (state) => state.openConfirmationModal,
  );
  const openModal = useModalStore((state) => state.openModal);
  const [saving, setSaving] = useState(false);
  const committeeQuery = useQuery({
    queryKey: ["edir-governance", tenantId, workspaceId],
    queryFn: () => loadGovernanceData(tenantId, workspaceId),
    enabled: Boolean(committeeId),
    retry: false,
  });
  const committee = committeeQuery.data?.committees.find(
    (item) => item.committeeId === committeeId,
  );

  async function save(values: CommitteeValues) {
    setSaving(true);
    try {
      if (committeeId) {
        await updateCommittee(tenantId, workspaceId, committeeId, values);
      } else {
        await createCommittee(tenantId, workspaceId, values);
      }
      await queryClient.invalidateQueries({
        queryKey: ["edir-governance", tenantId, workspaceId],
      });
      if (committeeId) {
        await queryClient.invalidateQueries({
          queryKey: ["edir-committee", tenantId, workspaceId, committeeId],
        });
      }
      Toast.show({
        type: "success",
        text1: translateKey(
          committeeId
            ? en.edir.governance.committeeUpdated
            : en.edir.governance.committeeCreated,
        ),
      });
      closeForm();
    } catch (error) {
      Toast.show({
        type: "error",
        text1: translateKey(
          committeeId
            ? en.edir.governance.couldNotUpdateCommittee
            : en.edir.governance.couldNotCreateCommittee,
        ),
        text2: getErrorMessage(error, translateKey(en.edir.governance.pleaseTryAgain, "edir.governance.pleaseTryAgain")),
      });
    } finally {
      setSaving(false);
    }
  }

  function confirmSave(values: CommitteeValues) {
    const editing = Boolean(committeeId);
    openConfirmationModal({
      title: i18n.t(
        translateKey(
          editing
            ? en.edir.governance.confirmCommitteeSave
            : en.edir.governance.confirmCommitteeCreate,
        ),
      ),
      content: i18n.t(
        translateKey(
          editing
            ? en.edir.governance.confirmCommitteeSaveMessage
            : en.edir.governance.confirmCommitteeCreateMessage,
        ),
        { value0: values.name },
      ),
      okButtonText: i18n.t(
        translateKey(
          editing
            ? en.edir.governance.updateCommittee
            : en.edir.governance.createCommittee,
        ),
      ),
      cancelButtonText: i18n.t(translateKey(en.common.cancel)),
      onOk: () => void save(values),
      onCancel: () => {},
    });
    openModal({
      content: <ConfirmationModal />,
      showLoadingSpin: false,
      widthPercent: 90,
    });
  }

  if (committeeId && committeeQuery.isLoading) {
    return (
      <View style={styles.center}>
        <ActivityIndicator />
      </View>
    );
  }
  if (committeeId && (!committee || committeeQuery.isError)) {
    return (
      <View style={styles.center}>
        <Text disableTranslation>
          {committeeQuery.error instanceof Error
            ? committeeQuery.error.message
            : translateKey(en.edir.governance.committeeCouldNotBeLoaded)}
        </Text>
        <Button
          mode="outlined"
          onPress={() =>
            committeeQuery.isError
              ? void committeeQuery.refetch()
              : closeForm()
          }
        >
          {i18n.t(
            translateKey(
              committeeQuery.isError
                ? en.common.tryAgain
                : en.edir.governance.returnToGovernance,
            ),
          )}
        </Button>
      </View>
    );
  }

  return (
    <FormWrapper<CommitteeValues>
      key={committeeId ?? "new-committee"}
      headerTitle={translateKey(
        committeeId
          ? en.edir.governance.editCommittee
          : en.edir.governance.addCommittee,
      )}
      defaultValues={{
        name: committee?.name ?? "",
        effectiveFrom: committee?.effectiveFrom ?? today(),
      }}
      schema={CommitteeCreate}
      fields={fields}
      buttonTitle={translateKey(
        committeeId
          ? en.edir.governance.updateCommittee
          : en.edir.governance.createCommittee,
      )}
      cancelButtonTitle={translateKey(en.common.cancel, "common.cancel")}
      onCancel={closeForm}
      submitButtonPosition="footer"
      loading={saving}
      disabled={saving}
      onSubmit={confirmSave}
      onSuccess={() => {}}
      onError={() => {}}
      headerShown={headerShown}
      embedded={!headerShown}
    />
  );
}

const styles = StyleSheet.create({
  center: {
    flex: 1,
    justifyContent: "center",
    alignItems: "center",
    gap: 12,
    padding: 24,
  },
});
