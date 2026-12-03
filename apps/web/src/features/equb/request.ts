import { translateClientMessage as tm } from "../../i18n/client-message.ts";

export async function equbRequest<T>(url: string, body?: unknown, method?: "GET" | "POST" | "PUT" | "PATCH" | "DELETE"): Promise<T> {
  const response = await fetch(url, {
    method: method ?? (body === undefined ? "GET" : "POST"), credentials: "same-origin", cache: "no-store",
    headers: body === undefined ? {} : { "content-type": "application/json" },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  if (!response.ok) {
    let serverMessage: string | undefined;
    try {
      const data = await response.json();
      if (typeof data?.message === "string") serverMessage = data.message;
      else if (Array.isArray(data?.message) && data.message.length > 0) serverMessage = data.message.join(", ");
    } catch {}

    if (response.status === 401) throw new Error(tm(serverMessage ?? "Your session has ended. Sign in again."));
    if (response.status === 403) throw new Error(tm(serverMessage ?? "You don't have access to these records or this action. Contact your administrator."));
    if (response.status === 404) throw new Error(tm(serverMessage ?? "The selected workspace or cycle is unavailable. Choose an available record."));
    if (response.status === 409) throw new Error(tm(serverMessage ?? "The cycle setup has changed or this action is no longer available. Refresh and check its status and readiness."));
    throw new Error(tm(serverMessage ?? "We couldn't complete this request. Check the fields and try again."));
  }
  return response.json() as Promise<T>;
}
