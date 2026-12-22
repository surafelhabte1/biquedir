// Prepares the database before the API starts: the restricted runtime role,
// all migrations, then the role's privileges. Safe to run on every deploy.
//
// DIRECT_URL   administrator connection
// DATABASE_URL restricted runtime connection; its password is given to biquedir_app
import { spawnSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

import pg from "pg";

const { DIRECT_URL, DATABASE_URL } = process.env;
if (!DIRECT_URL || !DATABASE_URL) {
  throw new Error("Set DIRECT_URL and DATABASE_URL before preparing the database.");
}
const runtime = new URL(DATABASE_URL);
if (runtime.username !== "biquedir_app" || !runtime.password) {
  throw new Error("DATABASE_URL must use the biquedir_app role with a password.");
}

async function asAdmin(run) {
  const client = new pg.Client({ connectionString: DIRECT_URL });
  await client.connect();
  try {
    await run(client);
  } finally {
    await client.end();
  }
}

// The role must exist before the migrations that grant to it.
await asAdmin(async (client) => {
  const { rowCount } = await client.query("SELECT 1 FROM pg_roles WHERE rolname = 'biquedir_app'");
  const password = client.escapeLiteral(decodeURIComponent(runtime.password));
  await client.query(
    `${rowCount ? "ALTER" : "CREATE"} ROLE biquedir_app LOGIN PASSWORD ${password}
       NOSUPERUSER NOCREATEDB NOCREATEROLE NOINHERIT NOBYPASSRLS`,
  );
});

const migrate = spawnSync("pnpm", ["run", "prisma:deploy"], {
  cwd: fileURLToPath(new URL("..", import.meta.url)),
  stdio: "inherit",
});
if (migrate.status !== 0) {
  throw new Error("Database migrations failed.");
}

await asAdmin(async (client) => {
  const { rows } = await client.query("SELECT current_database() AS name");
  const grants = readFileSync(
    new URL("../../../infra/scripts/database/Provision-BiquedirAppRole.sql", import.meta.url),
    "utf8",
  );
  await client.query(grants.replaceAll(':"DBNAME"', client.escapeIdentifier(rows[0].name)));
});

console.log("Database is ready.");
