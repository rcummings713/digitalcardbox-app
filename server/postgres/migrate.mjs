import { readFileSync, readdirSync } from "node:fs";
import { createHash } from "node:crypto";
import { schemas } from "./tables.mjs";

function migrationFiles(directory) {
  return readdirSync(directory)
    .filter((name) => /^\d{3}-[a-z0-9-]+\.sql$/.test(name)).sort()
    .map((name) => {
      const sql = readFileSync(new URL(name, directory), "utf8");
      return { version: Number(name.slice(0, 3)), sql, digest: createHash("sha256").update(sql).digest("hex") };
    });
}

export function migrationManifest(directory = new URL("./migrations/", import.meta.url)) {
  return migrationFiles(directory).map(({ version, digest }) => ({ version, digest }));
}

export async function migrate(
  client,
  { directory = new URL("./migrations/", import.meta.url) } = {},
) {
  await client.query("BEGIN");
  try {
    await client.query(
      "SELECT pg_advisory_xact_lock(hashtextextended('dcb.schema.migration.v1',0))",
    );
    let installed = (
      await client.query(
        "SELECT to_regclass('platform.schema_migrations') AS installed",
      )
    ).rows[0].installed;
    for (const { version, sql, digest } of migrationFiles(directory)) {
      const previous = installed
        ? (
            await client.query(
              "SELECT digest FROM platform.schema_migrations WHERE version=$1",
              [version],
            )
          ).rows[0]
        : null;
      if (previous) {
        if (previous.digest !== digest)
          throw new Error("migration_digest_mismatch");
        continue;
      }
      await client.query(sql);
      await client.query(
        "INSERT INTO platform.schema_migrations(version,digest) VALUES($1,$2)",
        [version, digest],
      );
      installed = true;
    }
    await client.query("COMMIT");
  } catch (error) {
    await client.query("ROLLBACK");
    throw error;
  }
}

export async function provisionRuntime(
  client,
  { password, environment, key, authIssuer },
) {
  if (
    !/^[a-f0-9]{64}$/.test(password || "") ||
    !/^[a-f0-9]{64}$/.test(key || "") ||
    !["dev", "test", "prod"].includes(environment)
  )
    throw new Error("invalid_private_configuration");
  await client.query("BEGIN");
  try {
    const present = (
      await client.query(
        "SELECT rolname,rolsuper,rolcreatedb,rolcreaterole,rolbypassrls,rolinherit FROM pg_roles WHERE rolname='dcb_runtime'",
      )
    ).rows[0];
    if (!present) {
      await client.query(
        "CREATE ROLE dcb_runtime LOGIN NOINHERIT NOSUPERUSER NOCREATEDB NOCREATEROLE NOBYPASSRLS",
      );
      const sql = (
        await client.query(
          "SELECT format('ALTER ROLE dcb_runtime PASSWORD %L',$1::text) AS statement",
          [password],
        )
      ).rows[0].statement;
      await client.query(sql);
    } else if (
      present.rolsuper ||
      present.rolcreatedb ||
      present.rolcreaterole ||
      present.rolbypassrls ||
      present.rolinherit
    )
      throw new Error("unsafe_runtime_role");
    if (
      (
        await client.query(
          "SELECT 1 FROM pg_auth_members WHERE member=(SELECT oid FROM pg_roles WHERE rolname='dcb_runtime')",
        )
      ).rowCount
    )
      throw new Error("unsafe_runtime_membership");
    const fingerprint = createHash("sha256")
      .update(Buffer.from(key, "hex"))
      .digest("hex");
    const identity = [
      ["environment", environment],
      ["data_key_fingerprint", fingerprint],
    ];
    if (
      environment === "prod" &&
      !/^https:\/\/[a-z0-9-]+\.supabase\.co$/.test(authIssuer || "")
    )
      throw new Error("production_auth_project_required");
    if (authIssuer) identity.push(["auth_issuer", authIssuer]);
    for (const [name, value] of identity) {
      const prior = (
        await client.query(
          "SELECT value FROM platform.deployment_metadata WHERE key=$1",
          [name],
        )
      ).rows[0];
      if (prior && prior.value !== value)
        throw new Error("deployment_identity_mismatch");
      await client.query(
        "INSERT INTO platform.deployment_metadata(key,value) VALUES($1,$2) ON CONFLICT DO NOTHING",
        [name, value],
      );
    }
    // Supabase's function advisor requires a fixed resolution path. This is
    // repeatable provisioning hardening; never edit the applied migration.
    await client.query(
      "ALTER FUNCTION platform.artwork_byte_length(bytea) SET search_path=pg_catalog",
    );
    await client.query("REVOKE CREATE ON SCHEMA public FROM PUBLIC");
    for (const schema of schemas) {
      await client.query('REVOKE ALL ON SCHEMA "' + schema + '" FROM PUBLIC');
      await client.query(
        'REVOKE ALL ON ALL TABLES IN SCHEMA "' + schema + '" FROM PUBLIC',
      );
      await client.query(
        'GRANT USAGE ON SCHEMA "' + schema + '" TO dcb_runtime',
      );
      await client.query(
        'GRANT SELECT,INSERT,UPDATE,DELETE ON ALL TABLES IN SCHEMA "' +
          schema +
          '" TO dcb_runtime',
      );
      await client.query(
        'GRANT USAGE,SELECT ON ALL SEQUENCES IN SCHEMA "' +
          schema +
          '" TO dcb_runtime',
      );
      for (const role of ["anon", "authenticated"])
        if (
          (
            await client.query("SELECT 1 FROM pg_roles WHERE rolname=$1", [
              role,
            ])
          ).rowCount
        ) {
          await client.query(
            'REVOKE ALL ON SCHEMA "' + schema + '" FROM ' + role,
          );
          await client.query(
            'REVOKE ALL ON ALL TABLES IN SCHEMA "' + schema + '" FROM ' + role,
          );
        }
    }
    for (const table of [
      "platform.schema_migrations",
      "platform.deployment_metadata",
    ]) {
      await client.query("REVOKE ALL ON " + table + " FROM dcb_runtime");
      await client.query("GRANT SELECT ON " + table + " TO dcb_runtime");
    }
    await client.query(
      "REVOKE UPDATE,DELETE ON platform.audit_events,billing.provider_events,billing.promotion_redemptions,cards.template_editions,cards.template_history FROM dcb_runtime",
    );
    await client.query("COMMIT");
  } catch (error) {
    await client.query("ROLLBACK");
    throw error;
  }
}
