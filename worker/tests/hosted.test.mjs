import test from "node:test";
import { createHmac, randomUUID } from "node:crypto";
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { createServer } from "node:net";
import { mkdtemp, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { setTimeout as delay } from "node:timers/promises";
import { cardDesignWithNote, createDesign } from "../../src/modules/design/contracts.ts";
import { Agent, card } from "../../server/tests/helpers.mjs";

test(
  "hosted DEV stores real private invitations and feedback across independent browser sessions",
  { timeout: 60000 },
  async (t) => {
    const probe = createServer();
    await new Promise((resolve) => probe.listen(0, "127.0.0.1", resolve));
    const port = probe.address().port;
    await new Promise((resolve) => probe.close(resolve));
    const directory = await mkdtemp(join(tmpdir(), "dcb-worker-"));
    const password = "worker-test-operator-private-2026";
    const args = [
      "node_modules/wrangler/bin/wrangler.js",
      "dev",
      "--config",
      "wrangler.dev.jsonc",
      "--ip",
      "127.0.0.1",
      "--port",
      String(port),
      "--persist-to",
      directory,
      "--var",
      "DCB_LOCAL_TEST:true",
      "--var",
      "DCB_SMS_MODE:outbox",
      "--var",
      "STRIPE_SECRET_KEY:sk_test_worker_fixture_only",
      "--var",
      "STRIPE_PRICE_CARD_299:price_worker_299_fixture",
      "--var",
      "STRIPE_WEBHOOK_SECRET:whsec_worker_fixture_only",
      "--var",
      "AI_CARDS_ENABLED:false",
      "--var",
      "DCB_OPERATOR_PASSWORD:" + password,
    ];
    let worker,
      logs = "";
    async function start({ legacyPricing = false } = {}) {
      // Seed delivered cards under the old collection. Restart with the actual
      // shared DEV settings to test those links and the new purchase requirement.
      const launch = legacyPricing ? [...args, "--var", "DCB_CARD_PRICE_MINOR:499"] : args;
      worker = spawn(process.execPath, launch, {
        env: { ...process.env, WRANGLER_SEND_METRICS: "false" },
        stdio: ["ignore", "pipe", "pipe"],
      });
      worker.stdout.on("data", (chunk) => {
        logs = (logs + chunk).slice(-5000);
      });
      worker.stderr.on("data", (chunk) => {
        logs = (logs + chunk).slice(-5000);
      });
      for (let n = 0; n < 160; n++) {
        if (worker.exitCode !== null)
          throw new Error(
            "Worker exited during startup: " +
              logs.replaceAll(password, "[redacted]"),
          );
        try {
          const response = await fetch(base + "/api/health");
          if (response.ok) return;
        } catch {}
        await delay(150);
      }
      throw new Error(
        "Worker startup timed out. " + logs.replaceAll(password, "[redacted]"),
      );
    }
    async function stop() {
      if (worker.exitCode === null) {
        worker.kill("SIGTERM");
        await Promise.race([
          new Promise((resolve) => worker.once("exit", resolve)),
          delay(3000),
        ]);
        if (worker.exitCode === null) worker.kill("SIGKILL");
      }
    }
    t.after(async () => {
      await stop();
      await rm(directory, { recursive: true, force: true });
    });
    const base = `http://127.0.0.1:${port}`;
    await start({ legacyPricing: true });
    const host = new Agent(base),
      guest = new Agent(base),
      stranger = new Agent(base),
      operator = new Agent(base);
    await t.test(
      "published local passwords cannot authenticate; anonymous workspaces are private",
      async () => {
        assert.equal(
          (
            await operator.call("/api/session", "POST", {
              email: "operator@digitalcardbox.test",
              password: "CardBoxReview!2026",
            })
          ).status,
          401,
        );
        assert.equal((await stranger.call("/api/host/workspace")).status, 401);
        const session = await host.call("/api/review/session", "POST", {});
        assert.equal(session.status, 200, JSON.stringify(session.data));
        assert(session.data.account.id.startsWith("visitor-"));
        assert.equal(session.data.account.role, "host");
        assert.equal(session.data.configuration.hosted, true);
        assert.equal(session.data.configuration.publicSiteUrl, base);
      },
    );
    let event;
    await t.test(
      "publish, open an invitation on another device, send, and read it from the host",
      async () => {
        const date = new Date().toISOString().slice(0, 10);
        const created = await host.call("/api/host/events", "POST", {
          title: "Live cross-device QR event",
          hosts: "Test host",
          type: "Baby shower",
          date,
          timezone: "America/New_York",
          location: "",
          welcome: "A private invitation for our guests.",
          cover: "flowers",
          status: "published",
        });
        assert.equal(created.status, 201, JSON.stringify(created.data));
        event = created.data.event;
        const path = "/api/invitations/" + event.token;
        assert.equal((await guest.call(path)).status, 200);
        const sent = await guest.call(path + "/cards", "POST", {
          ...card(),
          style: "gilded-rose",
          gif: "rings",
        });
        assert.equal(sent.status, 201, JSON.stringify(sent.data));
        const workspace = await host.call("/api/host/workspace");
        assert.equal(workspace.data.entries.length, 1);
        assert.equal(workspace.data.entries[0].gif, "rings");
        assert.equal(
          (await stranger.call("/api/host/events/" + event.id)).status,
          401,
        );
        assert.equal((await guest.call("/api/host/workspace")).status, 401);
        assert.equal(
          (await guest.call("/api/invitations/" + "z".repeat(43))).status,
          404,
        );
        assert.equal(
          (await guest.call("/api/config")).data.ai.available,
          false,
        );
      },
    );
    await t.test("stable DEV accepts private editor imports only for their originating studio session", async () => {
      const editor = new Agent(base);
      assert.equal((await editor.call("/api/config")).data.studioUploads, true);
      await editor.call("/api/studio/session");
      const image = await readFile(new URL("../../public/images/wedding-welcome-small.webp", import.meta.url));
      const result = await editor.call("/api/studio/photos", "POST", {
        kind: "card", image: image.toString("base64"), requestKey: randomUUID(),
      });
      assert.equal(result.status, 201);
      const path = "/api/studio/art/" + result.data.artId;
      const cookie = [...editor.jar.values()].map(item => item.pair).join("; ");
      const owned = await fetch(base + path, { headers: { cookie } });
      assert.equal(owned.status, 200);
      assert.equal(owned.headers.get("cache-control"), "no-store");
      assert.deepEqual(Buffer.from(await owned.arrayBuffer()), image);
      const other = new Agent(base);
      await other.call("/api/studio/session");
      assert.equal((await other.call(path)).status, 404);
    });
    await t.test(
      "feedback saves privately and only the secret-protected operator can review it",
      async () => {
        const login = await operator.call("/api/session", "POST", {
          email: "operator@digitalcardbox.test",
          password,
        });
        assert.equal(login.status, 200, JSON.stringify(login.data));
        const feedback = new Agent(base);
        await feedback.call("/api/feedback/session");
        assert.equal(
          (
            await feedback.call("/api/feedback", "POST", {
              requestKey: "worker-feedback-0001",
              rating: 4,
              category: "Suggestion",
              message: "Please make the wedding card even more beautiful.",
              email: "",
              contactConsent: false,
              website: "",
            })
          ).status,
          201,
        );
        assert.equal((await host.call("/api/admin/feedback")).status, 403);
        const response = await operator.call("/api/admin/feedback");
        assert.equal(response.status, 200);
        assert.equal(response.data.feedback.length, 1);
        assert.equal((await feedback.call("/api/admin/feedback")).status, 401);
        const asset = await fetch(base + "/");
        assert.equal(asset.status, 200);
        assert(
          asset.headers
            .get("content-security-policy")
            .includes("connect-src 'self'"),
        );
        assert.equal(
          (await stranger.call("/api/payments", "POST", {})).status,
          404,
        );
      },
    );
    let standalone;
    const directSender = new Agent(base);
    const directDraft = () => ({
      requestKey: randomUUID(),
      sender: { name: "Alex Rivera", email: "alex@example.test" },
      recipient: { name: "Sam", phone: "+12025550122" },
      design: cardDesignWithNote(createDesign("card", "Birthday", "studio-cherry-v1"), "A few personal words from the test sender."),
      gift: null,
      privacyConsent: true,
      personalDelivery: true,
    });
    await t.test(
      "Worker persists an account-free private card and its scoped outbox without an event",
      async () => {
        await directSender.call("/api/direct/session");
        assert.equal(
          (
            await directSender.call("/api/direct/verification", "POST", {
              phone: "+12025551234",
              smsConsent: true,
            })
          ).status,
          422,
          "Hosted outbox rejects non-reserved phones",
        );
        const codeRequest = await directSender.call(
          "/api/direct/verification",
          "POST",
          { phone: "+12025550121", smsConsent: true },
        );
        assert.equal(codeRequest.status, 200, JSON.stringify(codeRequest.data));
        const out = await directSender.call("/api/direct/outbox");
        const code = out.data.messages[0].body.match(/code: (\d{6})/)[1];
        assert.equal(
          (
            await directSender.call(
              "/api/direct/verification/confirm",
              "POST",
              { challengeId: codeRequest.data.challengeId, code },
            )
          ).status,
          200,
        );
        const created = await directSender.call("/api/direct/cards", "POST", directDraft());
        assert.equal(created.status, 201, JSON.stringify(created.data));
        const sent = await directSender.call(
          "/api/direct/cards/" + created.data.card.id + "/send",
          "POST",
          { confirmed: true },
        );
        assert.equal(sent.status, 200, JSON.stringify(sent.data));
        standalone = sent.data.card;
        const received = await stranger.call(
          "/api/direct/received/" + standalone.cardPath.split("/").pop(),
        );
        assert.equal(received.status, 200);
        assert.equal(received.data.senderName, "Alex Rivera");
        assert.equal(received.data.sender, undefined);
        assert.equal(
          (await stranger.call("/api/direct/cards/" + standalone.id)).status,
          401,
        );
        const page = await fetch(base + standalone.cardPath);
        assert.equal(
          page.headers.get("x-robots-tag"),
          "noindex, nofollow, noarchive",
        );
      },
    );
    await t.test("Private guest links and import callbacks never enter caches or search",async()=>{
      for(const path of ["/details/"+ "A".repeat(43),"/contacts/google/callback"]){
        const page=await fetch(base+path);
        assert.equal(page.headers.get("x-robots-tag"),"noindex, nofollow, noarchive");
        assert.match(page.headers.get("cache-control"),/no-store/);
        assert.equal(page.headers.get("referrer-policy"),"no-referrer");
      }
    });
    await t.test("DEV email uses only .test addresses and a private sender outbox", async () => {
      const sender = new Agent(base);
      const session = await sender.call("/api/direct/session");
      assert.equal(session.data.configuration.emailMode, "outbox");
      const verify = (email) => sender.call("/api/direct/email/verification", "POST", { email, emailConsent: true });
      assert.equal((await verify("sender@example.org")).status, 422);
      const email = "sender@example.test";
      const issued = await verify(email);
      assert.equal(issued.status, 200);
      const outbox = () => sender.call("/api/direct/email/outbox");
      const code = (await outbox()).data.messages[0].body.match(/code: (\d{6})/)[1];
      const checked = await sender.call("/api/direct/email/verification/confirm", "POST", {
        challengeId: issued.data.challengeId, code,
      });
      assert.equal(checked.data.verifiedEmail, email);
      const draft = (address) => sender.call("/api/direct/cards", "POST", {
        requestKey: "worker-email-card",
        deliveryChannel: "email",
        sender: { name: "Alex", email },
        recipient: { name: "Sam", email: address },
        design: cardDesignWithNote(createDesign("card", "Birthday", "studio-cherry-v1"), "Happy birthday, Sam!"),
        gift: null,
        privacyConsent: true,
        personalDelivery: true,
      });
      assert.equal((await draft("sam@example.org")).status, 422);
      const created = await draft("sam@example.test");
      assert.equal(created.status, 201);
      const sent = await sender.call("/api/direct/cards/" + created.data.card.id + "/send", "POST", { confirmed: true });
      assert.equal(sent.status, 200);
      const recipient = (await outbox()).data.messages.find(message => message.kind === "recipient");
      assert.equal(recipient.to, "sam@example.test");
      assert.ok(recipient.body.includes(sent.data.card.cardPath));
      assert.deepEqual((await directSender.call("/api/direct/email/outbox")).data.messages, []);
      assert.deepEqual((await sender.call("/api/direct/outbox")).data.messages, []);
      const opened = await stranger.call("/api/direct/received/" + sent.data.card.cardPath.split("/").pop());
      assert.equal(opened.status, 200);
      assert.equal(opened.data.deliveryChannel, "email");
    });
    const billingEvent = JSON.stringify({
      id: "evt_worker_billing_probe",
      type: "test.billing.probe",
      livemode: false,
      data: { object: { id: "probe" } },
    });
    const stamp = Math.floor(Date.now() / 1000);
    const signature = createHmac("sha256", "whsec_worker_fixture_only")
      .update(stamp + "." + billingEvent)
      .digest("hex");
    const postBillingEvent = () =>
      fetch(base + "/api/billing/stripe/webhook", {
        method: "POST",
        headers: {
          "content-type": "application/json",
          "stripe-signature": "t=" + stamp + ",v1=" + signature,
        },
        body: billingEvent,
      });
    await t.test(
      "Worker verifies raw Stripe HMAC and durably deduplicates a sandbox event",
      async () => {
        assert.equal((await postBillingEvent()).status, 200);
        assert.equal((await (await postBillingEvent()).json()).repeated, true);
      },
    );
    await t.test(
      "Worker restart preserves the invitation, host session, card and feedback",
      async () => {
        await stop();
        await start();
        assert.equal((await (await postBillingEvent()).json()).repeated, true);
        assert.equal(
          (
            await stranger.call(
              "/api/direct/received/" + standalone.cardPath.split("/").pop(),
            )
          ).status,
          200,
        );
        assert.equal(
          (await directSender.call("/api/direct/outbox")).data.messages.filter(
            (m) => m.kind !== "verification",
          ).length,
          2,
        );
        assert.equal(
          (await guest.call("/api/invitations/" + event.token)).status,
          200,
        );
        assert.equal(
          (await host.call("/api/host/workspace")).data.entries.length,
          1,
        );
        assert.equal(
          (await operator.call("/api/admin/feedback")).data.feedback.length,
          1,
        );
      },
    );
    await t.test("shared DEV quotes $2.99 and blocks unpaid cards after the pricing change", async () => {
      const config = await guest.call("/api/config");
      assert.equal(config.data.billing.prices["premium-card"], 299);
      assert.equal(config.data.billing.testMode, true);
      assert.equal(config.data.billing.payToKeep, true);
      assert.equal(config.data.billing.earlyBookPreview, false);
      const session = await directSender.call("/api/direct/session");
      assert.equal(session.data.configuration.paidCollection, true);
      assert.equal(session.data.configuration.premiumPriceMinor, 299);

      const draft = await directSender.call("/api/direct/cards", "POST", directDraft());
      assert.equal(draft.status, 201);
      const path = "/api/direct/cards/" + draft.data.card.id;
      const quote = await directSender.call(path + "/quote", "POST", {});
      assert.equal(quote.status, 200);
      assert.equal(quote.data.order.amountMinor, 299);
      const sent = await directSender.call(path + "/send", "POST", { confirmed: true });
      assert.equal(sent.status, 402);
      assert.equal(sent.data.error.code, "premium_payment_required");
      const texts = (await directSender.call("/api/direct/outbox")).data.messages;
      assert.equal(texts.filter(message => message.kind === "recipient").length, 1);

      const unpaid = await guest.call("/api/invitations/" + event.token + "/cards", "POST", card(randomUUID()));
      assert.equal(unpaid.status, 402);
      assert.equal(unpaid.data.error.code, "premium_payment_required");
    });
  },
);
