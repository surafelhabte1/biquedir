import { Select } from "@/src/components/ui/select";
import { MenuItemtype } from "@/src/components/common/menu";
import { useApiQuery } from "@/src/hooks/useApi";
import { ModalSearchConfig } from "@/src/store/modal.store";
import en from "@/i18n/locales/en.json";
import { translateKey } from "@/i18n/translationUtil";

export type EntitySelectOption = { id: string; label: string };

type EntitySelectProps = {
  apiEndpoint: string;
  label: string;
  placeholder: string;
  headerTitle?: string;
  getOptions: (data: any) => EntitySelectOption[];
  value?: string;
  onChangeText?: (value: string) => void;
  error?: boolean;
  errorMessage?: string;
  enabled?: boolean;
  searchParams?: Omit<ModalSearchConfig, "data" | "renderItem">;
};

// Generic FK picker for form fields whose options come from another tenant
// endpoint (category, unit of measure, ...). Bridges FormWrapper's
// value/onChangeText Controller contract to the id-based Select component,
// which otherwise only knows how to display/pick a label.
export const EntitySelect = ({
  apiEndpoint,
  label,
  placeholder,
  headerTitle,
  getOptions,
  value,
  onChangeText,
  errorMessage,
  enabled = true,
  searchParams,
}: EntitySelectProps) => {
  const { data, isLoading } = useApiQuery<any>(
    [apiEndpoint],
    apiEndpoint,
    enabled && !!apiEndpoint,
  );

  const options = data ? getOptions(data) : [];
  const selected = options.find((option) => option.id === value);

  const menuItems: MenuItemtype[] = options.map((option) => ({
    title: option.label,
    value: option.id,
    onPress: () => onChangeText?.(option.id),
  }));

  return (
    <Select
      label={label}
      value={selected?.label}
      placeholder={placeholder}
      data={menuItems}
      headerTitle={headerTitle ?? label}
      errorMessage={errorMessage}
      loading={{ value: isLoading, placeholder: translateKey(en.common.loading) }}
      menuSearch={searchParams}
    />
  );
};
