import { Select } from "@/src/components/ui/select";
import { MenuItemtype, MenuSearchConfig } from "@/src/components/common/menu";

export type StaticSelectOption = { value: string; label: string };

type StaticSelectProps = {
  options: StaticSelectOption[];
  label: string;
  placeholder: string;
  headerTitle?: string;
  value?: string;
  onChangeText?: (value: string) => void;
  errorMessage?: string;
  menuSearch?: MenuSearchConfig;
};

// Controlled single-select over a fixed list of options (e.g. an enum),
// wired into FormWrapper's Controller value/onChangeText contract - see
// EntitySelect for the same wiring against an API-fetched option list.
export const StaticSelect = ({
  options,
  label,
  placeholder,
  headerTitle,
  value,
  onChangeText,
  errorMessage,
  menuSearch,
}: StaticSelectProps) => {
  const selected = options.find((option) => option.value === value);

  const menuItems: MenuItemtype[] = options.map((option) => ({
    title: option.label,
    value: option.value,
    onPress: () => onChangeText?.(option.value),
  }));

  return (
    <Select
      label={label}
      value={selected?.label}
      placeholder={placeholder}
      data={menuItems}
      headerTitle={headerTitle ?? label}
      errorMessage={errorMessage}
      menuSearch={menuSearch}
    />
  );
};
