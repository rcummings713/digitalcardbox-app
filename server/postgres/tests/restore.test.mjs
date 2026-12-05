import test from "node:test";
import assert from "node:assert/strict";
import pg from "pg";
import { spawn } from "node:child_process";
import { existsSync, createReadStream } from "node:fs";
import { mkdtemp, rm } from "node:fs/promises";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { randomBytes } from "node:crypto";
import { fixture } from "./helpers.mjs";
import { card } from "../../tests/helpers.mjs";
import { schemas } from "../tables.mjs";
import { encryptArchive, decryptArchive } from "../archive.mjs";

test(
  "native encrypted PostgreSQL export restores records, constraints and identity sequences into an isolated empty database",
  { timeout: 60000 },
  async (t) => {
    const f = await fixture(t);
    await f.host.login();
    const workspace = await f.host.call("/api/host/workspace");
    const event = workspace.data.events[0];
    await f.guest.call("/api/invitations/" + event.token);
    assert.equal(
      (
        await f.guest.call(
          "/api/invitations/" + event.token + "/cards",
          "POST",
          card("postgres-recovery-card-reference"),
        )
      ).status,
      201,
    );
    const target = "dcb_pg_test_" + randomBytes(8).toString("hex"),
      root = new pg.Client(f.config.admin);
    await root.connect();
    await root.query("CREATE DATABASE " + target);
    const directory = await mkdtemp(join(tmpdir(), "dcb-native-pg-restore-"));
    t.after(async () => {
      await root.query("DROP DATABASE " + target + " WITH (FORCE)");
      await root.end();
      await rm(directory, { recursive: true, force: true });
    });
    function command(tool, database, args) {
      const container = process.env.DCB_TEST_PG_CONTAINER,
        local = "/Applications/Postgres.app/Contents/Versions/latest/bin";
      const binary = process.env.DCB_TEST_PG_BIN
        ? join(process.env.DCB_TEST_PG_BIN, tool)
        : existsSync(join(local, tool))
          ? join(local, tool)
          : tool;
      const common = [
        "-h",
        "127.0.0.1",
        "-p",
        String(container ? 5432 : f.config.admin.port),
        "-U",
        f.config.admin.user,
        "--dbname=" + database,
        ...args,
      ];
      const child = container
        ? spawn(
            "docker",
            ["exec", "-i", "--env", "PGPASSWORD", container, tool, ...common],
            { env: { ...process.env, PGPASSWORD: f.config.admin.password } },
          )
        : spawn(binary, common, {
            env: { ...process.env, PGPASSWORD: f.config.admin.password },
          });
      child.stderr.resume();
      const done = new Promise((resolve, reject) => {
        child.once("error", reject);
        child.once("exit", (code) =>
          code === 0 ? resolve() : reject(new Error(tool + "_failed")),
        );
      });
      return { child, done };
    }
    const archive = join(directory, "database.dcbpg"),
      dump = join(directory, "authenticated.dump"),
      key = randomBytes(32).toString("hex"),
      project = "https://isolated-fixture.supabase.co";
    const backup = command("pg_dump", f.name, [
      "--format=custom",
      "--no-owner",
      "--no-acl",
      ...schemas.flatMap((schema) => ["--schema", schema]),
    ]);
    backup.child.stdin.end();
    await Promise.all([
      encryptArchive(backup.child.stdout, archive, key, project),
      backup.done,
    ]);
    await decryptArchive(archive, dump, key, project);
    const restore = command("pg_restore", target, [
      "--no-owner",
      "--no-acl",
      "--single-transaction",
      "--exit-on-error",
    ]);
    restore.child.stdout.resume();
    createReadStream(dump).pipe(restore.child.stdin);
    await restore.done;
    const restored = new pg.Client({ ...f.config.admin, database: target });
    await restored.connect();
    try {
      assert.deepEqual(
        (await restored.query("SELECT * FROM cards.submissions ORDER BY rowid"))
          .rows,
        (await f.admin.query("SELECT * FROM cards.submissions ORDER BY rowid"))
          .rows,
      );
      assert.deepEqual(
        (
          await restored.query(
            "SELECT version,digest FROM platform.schema_migrations ORDER BY version",
          )
        ).rows,
        (
          await f.admin.query(
            "SELECT version,digest FROM platform.schema_migrations ORDER BY version",
          )
        ).rows,
      );
      const original = (
          await restored.query("SELECT * FROM cards.submissions LIMIT 1")
        ).rows[0],
        copy = {
          ...original,
          id: randomBytes(16).toString("hex"),
          event_id: "missing",
          request_key: "restored-fk-probe",
        };
      delete copy.rowid;
      const columns = Object.keys(copy),
        insert =
          "INSERT INTO cards.submissions(" +
          columns.map((name) => '"' + name + '"').join(",") +
          ") VALUES(" +
          columns.map((_, index) => "$" + (index + 1)).join(",") +
          ") RETURNING rowid";
      await assert.rejects(
        restored.query(insert, Object.values(copy)),
        (error) => error.code === "23503",
      );
      copy.event_id = original.event_id;
      const added = await restored.query(insert, Object.values(copy));
      assert(Number(added.rows[0].rowid) > Number(original.rowid));
    } finally {
      await restored.end();
    }
  },
);
