import { readFileSync, statSync } from "node:fs";

const args = process.argv.slice(2),
  environment = args[0],
  action = args[1];
const origins = {
  dev: "https://digitalcardbox-app-dev.rcummings71300.workers.dev",
  test: "https://digitalcardbox-app-test.rcummings71300.workers.dev",
  prod: "https://digitalcardbox-app.rcummings71300.workers.dev",
};
const routes = {
  status: ["GET", "storage/status"],
  backup: ["POST", "storage/backup"],
  drill: ["POST", "storage/drill"],
  billing: ["GET", "billing/check"],
};
try {
  if (environment === "prod" && ["backup", "drill"].includes(action))
    throw new Error(
      "PostgreSQL PROD uses scripts/postgres-admin.mjs backup|drill with a private configuration file. See docs/specs/POSTGRES_PRODUCTION_SETUP.md.",
    );
  if (
    !origins[environment] ||
    !routes[action] ||
    args.length !== 4 ||
    args[2] !== "--secrets-file"
  )
    throw new Error(
      "Usage: node scripts/storage-operations.mjs prod status|backup|drill|billing --secrets-file /absolute/private/keys.env",
    );
  if ((statSync(args[3]).mode & 0o077) !== 0)
    throw new Error(
      "Restrict the private secrets file to its owner (chmod 600).",
    );
  const content = readFileSync(args[3], "utf8");
  const token = content
    .split(/\r?\n/)
    .find((line) => line.startsWith("DCB_STORAGE_OPERATIONS_TOKEN="))
    ?.slice("DCB_STORAGE_OPERATIONS_TOKEN=".length);
  if (!/^[a-f0-9]{64}$/.test(token || ""))
    throw new Error(
      "The private file needs DCB_STORAGE_OPERATIONS_TOKEN as 64 lowercase hexadecimal characters.",
    );
  const [method, path] = routes[action];
  const response = await fetch(
    origins[environment] + "/api/operations/" + path,
    {
      method,
      headers: { Authorization: "Bearer " + token },
      redirect: "error",
      signal: AbortSignal.timeout(90000),
    },
  );
  if (!response.ok)
    throw new Error(
      "Operations request failed (HTTP " +
        response.status +
        "). Check the worker, recovery bucket and private secrets; no credentials were printed.",
    );
  const body = await response.text();
  if (body.length > 32768) throw new Error("Unexpected operations response.");
  console.log(JSON.stringify(JSON.parse(body), null, 2));
} catch (error) {
  console.error(
    error.message.startsWith("Usage:") ||
      /^(Restrict|The private file|Operations request failed|Unexpected operations response)/.test(
        error.message,
      )
      ? error.message
      : "Operations could not complete. Check connectivity and the private file; no credentials were printed.",
  );
  process.exitCode = 1;
}
