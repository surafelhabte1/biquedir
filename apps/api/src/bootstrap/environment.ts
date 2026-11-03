export interface ApiEnvironment {
  readonly nodeEnv: string;
  readonly port: number;
}

export function readApiEnvironment(): ApiEnvironment {
  const portValue = process.env.API_PORT ?? process.env.PORT;
  if (!portValue) {
    throw new Error("Set API_PORT in the environment before starting the API.");
  }
  const port = Number(portValue);

  if (!Number.isInteger(port) || port <= 0 || port > 65535) {
    throw new Error(`Invalid API_PORT value: ${portValue}`);
  }

  return {
    nodeEnv: process.env.NODE_ENV ?? "development",
    port,
  };
}
