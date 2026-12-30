import { test } from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { setup } from "./helpers.mjs";
import { directPayload } from "./direct-payment-fixture.mjs";
import { base, cartChecks, addLine } from "./cart-fixture.mjs";
import { CartService } from "../cart-service.mjs";
import { StudioService } from "../studio-service.mjs";
test("private cart and per-line address matching", async (t) =>
  cartChecks(await setup(t)));
test("name substitution is plain text, one pass, even for markup or replacement syntax", () => {
  const cart = new CartService(),
    line = {
      note: "Dear {{first_name}}!",
      fallback: "friend",
      design: directPayload().design,
    };
  for (const firstName of ["", "Mel", "<b>", "$&", "🌊", "{{first_name}}"]) {
    const { note, design } = cart.personalize(line, {
      nameOnCard: firstName,
      firstName,
    });
    assert.equal(note, "Dear " + (firstName || "friend") + "!");
    assert.equal(design.envelope.to, firstName);
  }
  assert.throws(() => cart.personalize(line, { firstName: "x".repeat(601) }));
});
test("one approved job is pinned for two lines and ten people until abandonment", async (t) => {
  const f = await setup(t);
  await f.host.call("/api/studio/session");
  await f.host.call("/api/direct/session");
  const studio = f.repo.one("SELECT token_hash FROM studio_sessions LIMIT 1"),
    artId = randomUUID();
  f.repo.run(
    "INSERT INTO studio_jobs(id,session_hash,request_key,kind,choices,state,image,mime,created_at) VALUES(?,?,?,'card','photo:fake','approved',?,'image/webp',?)",
    artId,
    studio.token_hash,
    "approved-cart-fixture",
    Buffer.from("RIFF0000WEBP-test"),
    f.repo.now(),
  );
  const design = { ...directPayload().design, artId };
  const first = await addLine(f.host, design),
    second = await addLine(f.host, design);
  const result = await f.host.call(
    base + "/lines/" + first + "/recipients",
    "POST",
    {
      requestKey: randomUUID(),
      recipients: Array.from({ length: 10 }, (_, i) => ({
        email: "photo" + i + "@example.test",
      })),
    },
  );
  assert.equal(result.data.added, 10);
  assert.equal(f.repo.one("SELECT count(*) n FROM direct_cart_artwork").n, 2);
  await f.host.call(base + "/lines/" + second, "DELETE");
  assert.equal(
    f.repo.one("SELECT cart_line_id FROM studio_jobs WHERE id=?", artId)
      .cart_line_id,
    first,
  );
  f.repo.run("UPDATE studio_sessions SET expires_at='2026-01-01T00:00:00Z'");
  const plan = f.repo.all(
    "EXPLAIN QUERY PLAN SELECT * FROM direct_cart_recipients WHERE line_id=? ORDER BY position",
    first,
  );
  assert.ok(plan.some((x) => x.detail.includes("cart_recipient_list")));
  f.repo.run("UPDATE direct_carts SET updated_at='2026-01-01T00:00:00Z'");
  new CartService(f.repo, null, new StudioService(f.repo)).expire();
  assert.equal(
    f.repo.one("SELECT count(*) n FROM direct_cart_recipients").n,
    0,
  );
  assert.equal(
    f.repo.one("SELECT cart_line_id FROM studio_jobs WHERE id=?", artId)
      .cart_line_id,
    null,
  );
});
test("the cart switch leaves single sends enabled and blocks cart creation",async t=>{
 const f=await setup(t,{bulkCart:false});
 assert.equal((await f.host.call("/api/config")).data.bulkCart,false);
 assert.equal((await f.host.call("/api/direct/session")).status,200);
 assert.equal((await f.host.call(base)).status,404);
 assert.equal((await f.host.call(base+"/lines","POST",{requestKey:randomUUID(),design:directPayload().design})).status,404);
});
