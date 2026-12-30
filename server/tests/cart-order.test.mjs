import { test } from "node:test";
import { setup } from "./helpers.mjs";
import { orderChecks } from "./cart-order-fixture.mjs";
test("cart private receipt, failed-only corrections, rotating links and support lookup", (t) =>
  orderChecks(t, setup));
