export async function equbRequest<T>(url: string, body?: unknown, method?: "GET" | "POST" | "PUT" | "DELETE"): Promise<T> {
  const response = await fetch(url, {
    method: method ?? (body === undefined ? "GET" : "POST"), credentials: "same-origin", cache: "no-store",
    headers: body === undefined ? {} : { "content-type": "application/json" },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  if (!response.ok) {
    if (response.status === 401) throw new Error("Your session has ended. Sign in again.");
    if (response.status === 403) throw new Error("You don't have access to these records or this action. Contact your administrator.");
    if (response.status === 404) throw new Error("The selected workspace or cycle is unavailable. Choose an available record.");
    if (response.status === 409) throw new Error("The cycle setup has changed or this action is no longer available. Refresh and check its status and readiness.");
    throw new Error("We couldn't complete this request. Check the fields and try again.");
  }
  return response.json() as Promise<T>;
}
