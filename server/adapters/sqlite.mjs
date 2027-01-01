import { DatabaseSync } from "node:sqlite";
import {
  readFileSync,
  mkdirSync,
  chmodSync,
  existsSync,
  writeFileSync,
} from "node:fs";
import { dirname, join } from "node:path";
import { randomBytes } from "node:crypto";
import { ReviewRepository } from "./repository.mjs";
export class SqliteReviewRepository extends ReviewRepository {
  constructor(path, options = {}) {
    if (path !== ":memory:")
      mkdirSync(dirname(path), { recursive: true, mode: 0o700 });
    const keyPath =
      path === ":memory:" ? null : join(dirname(path), "review-link.key");
    if (keyPath && !existsSync(keyPath))
      writeFileSync(keyPath, randomBytes(32), { mode: 0o600, flag: "wx" });
    const key = keyPath ? readFileSync(keyPath) : randomBytes(32);
    const db = new DatabaseSync(path);
    if (path !== ":memory:") chmodSync(path, 0o600);
    db.exec(
      "PRAGMA foreign_keys = ON; PRAGMA journal_mode = WAL; PRAGMA busy_timeout = 5000;",
    );
    const migrations = [
      "001-local-review.sql",
      "002-gift-routing.sql",
      "003-media-feedback.sql",
      "004-design-studio.sql",
      "005-stationery-paypal.sql",
      "006-product-checkout.sql",
      "007-managed-accounts-card-drafts.sql",
      "008-recent-authentication.sql",
      "009-product-wallets.sql",
      "010-direct-cards.sql",
      "011-direct-payment-methods.sql",
      "012-card-collection-pricing.sql",
      "013-account-billing.sql",
      "014-invitation-delivery.sql",
      "015-private-keepsake.sql",
      "016-composition-drafts.sql",
      "017-direct-card-email.sql",
      "018-promotions-access.sql",
      "019-flat-keepsake.sql",
      "020-designer-studio.sql",
      "021-template-project-history.sql",
      "022-workspace-activity.sql",
      ...(options.templateReview ? ["023-template-review.sql"] : []),
      ...(options.sentHistory ? ["024-sent-cards.sql"] : []),
      "025-delivery-retry.sql",
      "026-bulk-cart.sql",
      "027-contacts.sql",
      "028-google-contacts.sql",
      "029-cart-invitations.sql",
      "030-guest-details.sql",
      "031-prepaid.sql",
      "032-corporate.sql",
      "033-corporate-quantity.sql",
    ].map((name) => ({
      version: Number(name.slice(0, 3)),
      sql: readFileSync(
        new URL("../migrations/" + name, import.meta.url),
        "utf8",
      ),
    }));
    super(db, { ...options, key, migrations });
  }
}
