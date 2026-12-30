import test from "node:test";
import { setup } from "./helpers.mjs";
import { detailsChecks } from "./guest-details-fixture.mjs";
test("guest details isolation, replacement, limits and explicit opt-in", (t) =>
  detailsChecks(t, setup));
