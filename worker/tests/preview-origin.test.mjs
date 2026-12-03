import test from "node:test";
import assert from "node:assert/strict";
import { approvedPreviewOrigin } from "../preview-origin.mjs";
test("DEV preview returns are limited to the configured Worker and account hostname", () => {
  const env = {
    DCB_ENV: "dev",
    DCB_PREVIEW_BASE_ORIGIN: "https://digitalcardbox-app-dev.owner.workers.dev",
  };
  const good =
    "https://feature-example-12345678-digitalcardbox-app-dev.owner.workers.dev";
  assert.equal(approvedPreviewOrigin(env, good + "/send?order=opaque"), good);
  for (const value of [
    "https://attacker.invalid",
    "http://feature-example-12345678-digitalcardbox-app-dev.owner.workers.dev",
    "https://feature-example-12345678-digitalcardbox-app-dev.attacker.workers.dev",
    good + ".attacker.invalid",
    good + ":8443",
    "https://spoof.example-digitalcardbox-app-dev.owner.workers.dev",
    "https://user:secret@" + good.slice(8),
  ])
    assert.equal(approvedPreviewOrigin(env, value), null, value);
  assert.equal(approvedPreviewOrigin({ ...env, DCB_ENV: "prod" }, good), null);
  assert.equal(approvedPreviewOrigin({ DCB_ENV: "dev" }, good), null);
});
