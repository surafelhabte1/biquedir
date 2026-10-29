export interface ApiEnvironment {
  readonly nodeEnv: string;
  readonly port: number;
}

export function readApiEnvironment(): ApiEnvironment {
  const portValue = process.env.PORT ?? "3000";
  const port = Number(portValue);

  if (!Number.isInteger(port) || port <= 0 || port > 65535) {
    throw new Error(`Invalid PORT value: ${portValue}`);
  }

  return {
    nodeEnv: process.env.NODE_ENV ?? "development",
    port,
  };
}