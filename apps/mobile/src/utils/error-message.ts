function asRecord(value: unknown): Record<string, unknown> | undefined {
  return typeof value === "object" && value !== null
    ? (value as Record<string, unknown>)
    : undefined;
}

function messageFrom(value: unknown): string | undefined {
  if (typeof value === "string" && value.trim()) return value;
  const message = asRecord(value)?.message;
  return typeof message === "string" && message.trim() ? message : undefined;
}

export function getErrorMessage(error: unknown, fallback: string): string {
  const errorRecord = asRecord(error);
  const responseData = asRecord(asRecord(errorRecord?.response)?.data);
  const apiMessage =
    messageFrom(errorRecord?.data) ??
    messageFrom(responseData) ??
    messageFrom(responseData?.data) ??
    messageFrom(responseData?.error) ??
    messageFrom(errorRecord?.error);
  if (apiMessage) return apiMessage;

  if (error instanceof Error && error.message.trim()) return error.message;

  return messageFrom(errorRecord) ?? fallback;
}
