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
