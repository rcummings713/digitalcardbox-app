# Enable AI artwork in PROD

9 December 2026: the actual PROD Worker has no `OPENAI_API_KEY`. Artwork
generation remains unavailable. Templates/manual editing remain independent.
The owner confirmed no OpenAI API project/key exists yet. The connected
provisioning catalogue has no OpenAI provider, so this account step needs the
business owner's OpenAI Platform login. No account, paid plan or usage has been
purchased by the agent.

1. Sign in at [OpenAI Platform](https://platform.openai.com/) using the business
   owner's account. Select the intended API organization. An organization owner
   can create a project: open the project selector, choose **Create project**,
   name it **TheDigitalCardBox PROD**, and create it. Keep DEV/UAT keys separate.
2. Review API billing/available credits and current image-generation prices
   privately in the dashboard. The owner chooses the actual funding and limits;
   this does not require a Supabase upgrade. Configure usage alerts. Project
   budget alerts alone are not a guaranteed spending stop.
3. In that project's **API Keys**, create a dedicated restricted project key for
   **TheDigitalCardBox PROD website**. Permit the operations actually used by
   this integration: `POST /v1/images/generations` and `POST /v1/moderations`.
   Confirm the project can access the configured image/moderation models and
   complete organization verification if requested. Save the key in the
   business password manager; never paste it into chat or a frontend variable.
4. In local Terminal, from the reviewed application checkout, install the key
   using Wrangler's private prompt:

   ```sh
   cd /private/tmp/dcb-production-readiness
   nvm use 22
   npx wrangler secret put OPENAI_API_KEY --config wrangler.jsonc --env prod
   ```

   Paste the key only into that prompt. The existing target is
   **digitalcardbox-app**. Omit a `--name` override. Preserve its existing
   database, Supabase, Stripe, encryption and recovery settings.
5. Tell the agent **PROD AI key installed**, without sharing its value. We will
   verify actual generation, moderation, private saved-artwork access, quotas
   and fallback. The current application limits are 20 generations/day overall
   and two per guest/studio session/day. Those request limits are not a fixed
   dollar cap. Do not treat an installed key as a successful generation test.

References: [project/key management](https://help.openai.com/en/articles/9186755-managing-projects-in-the-api-platform),
[image-generation requirements](https://developers.openai.com/api/docs/guides/image-generation),
[current API pricing](https://developers.openai.com/api/docs/pricing).
