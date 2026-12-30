import test from "node:test";
import { setup } from "./helpers.mjs";
import { contactChecks } from "./contacts-fixture.mjs";
test("contacts are private, encrypted, checked and copied into a cart", async (t) =>
  contactChecks(await setup(t)));
