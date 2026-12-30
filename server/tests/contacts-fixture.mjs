import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { base, addLine } from "./cart-fixture.mjs";
export async function contactChecks({ host, operator, guest, repo }) {
  const path = "/api/contacts",
    send = (a, rows, key = randomUUID()) =>
      a.call(path, "POST", { requestKey: key, contacts: rows });
  assert.equal((await guest.call(path)).status, 401);
  await host.login();
  await operator.login("operator@digitalcardbox.test");
  const rows = [
      { name: "Maya Lee", email: "MAYA@example.test", phone: "2025550111" },
      {
        name: "Jo",
        source: "file",
        email: "jo@example.test",
        phone: "2025550122",
      },
      { name: "Jo", email: "jo@example.test" },
      { name: "Sam", source: "google", phone: "2025550133" },
    ],
    key = randomUUID();
  const first = await send(host, rows, key);
  assert.equal(first.status, 200, JSON.stringify(first.data));
  assert.equal(first.data.added.length, 2);
  assert.equal(first.data.existing.length, 1);
  assert.equal(first.data.rejected.length, 1);
  assert.deepEqual((await send(host, rows, key)).data, first.data);
  assert.equal((await send(host, rows.slice(1), key)).status, 409);
  const list = (await host.call(path)).data.contacts,
    maya = list.find((x) => x.name === "Maya Lee"),
    jo = list.find((x) => x.name === "Jo");
  assert.equal(maya.nameOnCard, "Maya");
  assert.equal(maya.phoneOrigin, "typed");
  assert.equal(jo.phone, "");
  assert.deepEqual((await operator.call(path)).data.contacts, []);
  const item = path + "/" + maya.id;
  for (const method of ["PATCH", "DELETE"])
    assert.equal(
      (await operator.call(item, method, { revision: 1 })).status,
      404,
    );
  assert.equal((await send(operator, [rows[0]])).data.added.length, 1);
  assert.equal(
    (await host.call(item, "PATCH", { revision: 1, name: "Maya Changed" }))
      .status,
    200,
  );
  assert.equal((await host.call(item, "DELETE", { revision: 1 })).status, 409);
  await host.call("/api/direct/session");
  const line = await addLine(host);
  const pick = (c) =>
    host.call(base + "/lines/" + line + "/recipients", "POST", {
      requestKey: randomUUID(),
      recipients: [
        {
          name: maya.name,
          phone: maya.phone,
          channel: "sms",
          source: "saved",
          contactId: c.id,
        },
      ],
    });
  assert.equal((await pick(jo)).status, 409);
  const r = await pick(maya);
  assert.equal(r.data.added, 1, JSON.stringify(r.data));
  await host.call("/api/session");
  assert.equal((await host.call(path, "DELETE", {})).status, 422);
  assert.equal(
    (await host.call(path, "DELETE", { confirmed: true })).data.removed,
    2,
  );
  assert.deepEqual((await host.call(path)).data.contacts, []);
  assert.equal((await operator.call(path)).data.contacts.length, 1);
  assert.equal(
    (await host.call(base)).data.lines[0].recipients[0].name,
    "Maya Lee",
  );

  const disposable = randomUUID();
  await repo.run(
    "INSERT INTO hosts(id,email,name,role,password_salt,password_hash) VALUES(?,?,?,'host',?,?)",
    disposable,
    "disposable@example.test",
    "Disposable",
    "test",
    "test",
  );
  await repo.run(
    "INSERT INTO contacts(id,host_id,contact_ciphertext,email_hash,source,created_at,updated_at) VALUES(?,?,?,?,'created',?,?)",
    randomUUID(),
    disposable,
    repo.encrypt("{}"),
    "test",
    repo.now(),
    repo.now(),
  );
  await repo.run("DELETE FROM hosts WHERE id=?", disposable);
  assert.equal(
    (
      await repo.one(
        "SELECT count(*) n FROM contacts WHERE host_id=?",
        disposable,
      )
    ).n,
    0,
  );
  assert.doesNotMatch(
    JSON.stringify(await repo.all("SELECT * FROM contacts")),
    /Maya|maya@example|20255501/,
  );
}
