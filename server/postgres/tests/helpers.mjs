import pg from "pg";
import { readFileSync } from "node:fs";
import { randomBytes, createHash } from "node:crypto";
import { createServer } from "node:http";
import { migrate, provisionRuntime } from "../migrate.mjs";
import { ReviewRepository } from "../../postgres-runtime/adapters/repository.mjs";
import { PostgresDatabase } from "../database.mjs";
import { createApiHandler } from "../../postgres-runtime/http.mjs";
import { BillingService } from "../../postgres-runtime/billing-service.mjs";
import { AuthService } from "../../postgres-runtime/auth-service.mjs";
import { MediaService } from "../../postgres-runtime/media-service.mjs";
import { Agent } from "../../tests/helpers.mjs";
import { postgresRuntime } from "../runtime.mjs";

export function testConfiguration() {
  if (process.env.DCB_TEST_PG_CONFIG_FILE) {
    const info = JSON.parse(
      readFileSync(process.env.DCB_TEST_PG_CONFIG_FILE, "utf8"),
    );
    const credentials = JSON.parse(
      readFileSync(info.directory + "/runtime.json", "utf8"),
    );
    return {
      admin: {
        host: "127.0.0.1",
        port: info.port,
        user: info.user,
        password: readFileSync(info.directory + "/admin.password", "utf8"),
        database: "postgres",
      },
      runtimePassword: credentials.password,
    };
  }
  const host = process.env.DCB_TEST_PG_HOST;
  if (!["127.0.0.1", "localhost"].includes(host))
    throw new Error(
      "PostgreSQL tests require an explicitly configured loopback test database.",
    );
  return {
    admin: {
      host,
      port: Number(process.env.DCB_TEST_PG_PORT || 5432),
      user: process.env.DCB_TEST_PG_USER || "postgres",
      password: process.env.DCB_TEST_PG_PASSWORD,
      database: "postgres",
    },
    runtimePassword: createHash("sha256")
      .update("isolated-postgres-fixture-runtime")
      .digest("hex"),
  };
}
export async function fixture(t, options = {}) {
  const config = testConfiguration(),
    name = "dcb_pg_test_" + randomBytes(8).toString("hex");
  const root = new pg.Client(config.admin);
  await root.connect();
  await root.query("CREATE DATABASE " + name);
  const admin = new pg.Client({ ...config.admin, database: name });
  await admin.connect();
  const key = randomBytes(32);
  await migrate(admin);
  await migrate(admin);
  await provisionRuntime(admin, {
    environment: "test",
    key: key.toString("hex"),
    password: config.runtimePassword,
  });
  const pool = new pg.Pool({
    ...config.admin,
    user: "dcb_runtime",
    password: config.runtimePassword,
    database: name,
    max: 5,
  });
  // pg-pool can resolve end() while idle clients are still disconnecting.
  // Wait for each socket before dropping this fixture's database.
  const disconnected = [];
  pool.on("connect", (client) => {
    disconnected.push(new Promise((resolve) => client.once("end", resolve)));
  });
  const db = new PostgresDatabase(pool),
    repo = new ReviewRepository(db, {
      key,
      artworkStore: options.artworkStore,
    });
  await repo.run("DELETE FROM flags");
  await repo.seed();
  const billing = new BillingService(repo, options.billingOptions),
    auth = new AuthService(repo, options.authOptions),
    media = new MediaService(repo, options.mediaOptions);
  const production = options.productionRuntime && await postgresRuntime(pool, {
    DCB_ENV: "prod",
    DCB_DATA_ENCRYPTION_KEY: key.toString("hex"),
    ...options.productionRuntime.env,
  }, {
    hosted: false,
    verifyDeployment: false,
    services: { auth, invitationFetcher: options.productionRuntime.invitationFetcher, directEmailFetcher: options.productionRuntime.directEmailFetcher },
  });
  const server = createServer(
    production?.handler ?? createApiHandler(repo, {
      rateLimit: false,
      googleContacts:options.googleContacts,
      bulkCart: options.bulkCart ?? true,
      sentHistory: options.sentHistory ?? false,
      ownerSubject: options.ownerSubject,
      services: { billing, auth, media, smsOptions: options.smsOptions },
    }),
  );
  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  const base = "http://127.0.0.1:" + server.address().port;
  t.after(async () => {
    await new Promise((resolve) => server.close(resolve));
    await pool.end();
    await Promise.all(disconnected);
    await admin.end();
    if (!/^dcb_pg_test_[a-f0-9]{16}$/.test(name))
      throw new Error("Unsafe cleanup target");
    try {
      await root.query("DROP DATABASE " + name);
    } finally {
      await root.end();
    }
  });
  return {
    base,
    host: new Agent(base),
    guest: new Agent(base),
    other: new Agent(base),
    operator: new Agent(base),
    repo,
    db,
    pool,
    admin,
    billing,
    auth,
    media,
    production,
    server,
    name,
    config,
    key,
  };
}
