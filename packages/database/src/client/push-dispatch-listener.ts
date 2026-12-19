import { Client } from "pg";

const CHANNEL = "biquedir_push_dispatch";
const UUID =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export type PushDispatchSignal =
  | { scope: "tenant"; tenantId: string }
  | { scope: "platform" };

export async function listenForPushDispatchSignals(
  onSignal: (signal: PushDispatchSignal) => void,
  onError: (error: Error) => void,
): Promise<() => Promise<void>> {
  const client = new Client({
    connectionString: process.env.DATABASE_URL ?? "",
  });
  const onNotification = (message: {
    channel?: string;
    payload?: string;
  }) => {
    if (message.channel !== CHANNEL || !message.payload) return;
    if (message.payload === "platform") {
      onSignal({ scope: "platform" });
    } else if (UUID.test(message.payload)) {
      onSignal({ scope: "tenant", tenantId: message.payload });
    }
  };
  const onEnd = () => {
    onError(new Error("Push dispatch database listener disconnected."));
  };

  client.on("error", onError);
  client.on("end", onEnd);
  client.on("notification", onNotification);

  try {
    await client.connect();
    await client.query(`LISTEN ${CHANNEL}`);
  } catch (error) {
    client.removeListener("error", onError);
    client.removeListener("end", onEnd);
    client.removeListener("notification", onNotification);
    try {
      await client.end();
    } catch (closeError) {
      onError(
        closeError instanceof Error
          ? closeError
          : new Error(String(closeError)),
      );
    }
    throw error;
  }

  return async () => {
    client.removeListener("error", onError);
    client.removeListener("end", onEnd);
    client.removeListener("notification", onNotification);
    await client.end();
  };
}
