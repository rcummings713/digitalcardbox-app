import test from "node:test";
import { setup } from "./helpers.mjs";
import { mixedChecks } from "./mixed-fixture.mjs";
for (const mode of ["open", "free", "closed", "stale", "cancel"])
  test("mixed invitations " + mode, (t) => mixedChecks(t, setup, mode));
