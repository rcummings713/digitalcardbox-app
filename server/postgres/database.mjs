import { AsyncLocalStorage } from "node:async_hooks";
import { translate, freshRead } from "./sql.mjs";

export class PostgresDatabase {
  constructor(pool) {
    this.pool = pool;
    this.context = new AsyncLocalStorage();
  }
  async query(sql, values = []) {
    const translated = translate(sql);
    if (translated.parameters !== values.length)
      throw new Error("sql_parameter_mismatch");
    const client = this.context.getStore()?.client || this.pool;
    const result = await client.query(freshRead(translated.text), values);
    // pg int8 values must never silently lose money/sequence precision.
    return {
      ...result,
      rows: result.rows.map((row) =>
        Object.fromEntries(
          Object.entries(row).map(([key, value]) => {
            const field = result.fields.find((f) => f.name === key);
            if (
              [20, 1700].includes(field?.dataTypeID) &&
              typeof value === "string"
            ) {
              const number = Number(value);
              if (!Number.isSafeInteger(number))
                throw new Error("integer_out_of_range");
              value = number;
            }
            if (value instanceof Date) value = value.toISOString();
            return [key, value];
          }),
        ),
      ),
    };
  }
  async one(sql, ...values) {
    return (await this.query(sql, values)).rows[0];
  }
  async all(sql, ...values) {
    return (await this.query(sql, values)).rows;
  }
  async run(sql, ...values) {
    return { changes: (await this.query(sql, values)).rowCount };
  }
  async transaction(work) {
    if (this.context.getStore()) return work();
    for (let attempt = 0; attempt < 3; attempt++) {
      const client = await this.pool.connect();
      try {
        await client.query("BEGIN");
        // Preserve the current adapter's atomic read/check/write semantics while
        // domain-specific lock scopes are migrated. No provider IO belongs here.
        await client.query(
          "SELECT pg_advisory_xact_lock(hashtextextended('dcb.application.mutation.v1',0))",
        );
        const value = await this.context.run({ client }, work);
        await client.query("COMMIT");
        return value;
      } catch (error) {
        try {
          await client.query("ROLLBACK");
        } catch {}
        if (!["40001", "40P01"].includes(error.code) || attempt === 2)
          throw error;
        await new Promise((resolve) => setTimeout(resolve, 10 * (attempt + 1)));
      } finally {
        client.release();
      }
    }
  }
}
