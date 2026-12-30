import { randomUUID } from "node:crypto";
import { directPayload } from "./direct-payment-fixture.mjs";
import assert from "node:assert/strict";
export const base = "/api/direct/cart";
export async function addLine(agent, design = directPayload().design) {
  const result = await agent.call(base + "/lines", "POST", {
    requestKey: randomUUID(),
    design,
  });
  assert.equal(result.status, 201, JSON.stringify(result.data));
  return result.data.id;
}
export async function cartChecks(f) {
  const { host, other } = f;
  assert.equal((await host.call(base)).status, 401);
  for (const agent of [host, other])
    assert.equal((await agent.call("/api/direct/session")).status, 200);
  assert.equal(
    (
      await host.call(
        base + "/lines",
        "POST",
        { requestKey: randomUUID() },
        { "x-csrf-token": "wrong" },
      )
    ).status,
    403,
  );
  const id = await addLine(host),
    line = base + "/lines/" + id;
  assert.equal((await other.call(base)).data.lines.length, 0);
  assert.equal((await other.call(line, "DELETE")).status, 404);
  const person = { name: "Aunt Maya", email: "HELLO@EXAMPLE.TEST" };
  const body = {
    requestKey: randomUUID(),
    recipients: [
      person,
      { email: "oops" },
      person,
      {
        source: "file",
        channel: "sms",
        phone: "2025550123",
        phoneOrigin: "typed",
      },
    ],
  };
  for (let i = 0; i < 2; i++) {
    const r = await host.call(line + "/recipients", "POST", body);
    assert.equal(r.status, 200, JSON.stringify(r.data));
    assert.equal(r.data.added, 1);
    assert.equal(r.data.duplicates, 1);
    assert.deepEqual(
      r.data.rejected.map((x) => x.index),
      [1, 3],
    );
    assert.equal(r.data.rejected[1].code, "sms_not_for_imported");
  }
  assert.equal(
    (await host.call(line, "PATCH", { revision: 1, fallback: "pal" })).status,
    409,
  );
  const second = await addLine(host);
  assert.equal(
    (await host.call(base + "/lines/" + second + "/recipients", "POST", body))
      .data.added,
    1,
  );
  const sender = await host.call(base + "/sender", "PUT", {
    name: "Alex",
    email: "alex@example.test",
  });
  assert.equal(sender.status, 200, JSON.stringify(sender.data));
  const view = (await host.call(base)).data;
  assert.equal(view.quantity, 2);
  assert.equal(view.sender.name, "Alex");
  const row = view.lines[0].recipients[0];
  assert.equal(row.email, "hello@example.test");
  assert.equal(
    (
      await other.call(base + "/recipients/" + row.id, "PATCH", {
        name: "Other",
      })
    ).status,
    404,
  );
  assert.equal(
    (
      await host.call(base + "/recipients/" + row.id, "PATCH", {
        nameOnCard: "Maya",
      })
    ).status,
    200,
  );
  assert.equal(
    (await host.call(base + "/recipients/" + row.id, "DELETE")).status,
    200,
  );
  assert.equal((await host.call(line, "DELETE")).data.quantity, 1);
  assert.equal(
    (
      await f.repo.one(
        "SELECT count(*) n FROM direct_cart_recipients WHERE contact_ciphertext LIKE '%hello%'",
      )
    ).n,
    0,
  );
}
