# Enable AI artwork in PROD

The production Worker is configured to allow artwork when it has a dedicated
OpenAI key and the operator's AI card artwork control is on. The deployed app
reported artwork unavailable on 17 December 2026. Manual editing and collection
templates are available independently of OpenAI.

## OpenAI project

1. In [OpenAI Platform](https://platform.openai.com/settings/organization/projects),
   use the business organization and create or select **TheDigitalCardBox PROD**.
2. Confirm API funding and project limits with the business owner. Enable the
   project's hard spending limit if available. The site's request quotas are
   separate from OpenAI's tracked budget. Complete organization verification if
   OpenAI requires it for GPT Image access.
3. Allow `gpt-image-2.6-flare` and `omni-moderation-latest`. Create a dedicated
   restricted project API key with Write permission for image generation and
   moderation, corresponding to `POST /v1/images/generations` and
   `POST /v1/moderations`. Keep the key in the business password manager.

## Cloudflare installation and acceptance

Install the credential as the encrypted Worker secret `OPENAI_API_KEY` on
**digitalcardbox-app** in the production account. Use Cloudflare's masked secret
entry or Wrangler's interactive secret prompt from the current release checkout.

```bash
npx wrangler secret put OPENAI_API_KEY --config wrangler.jsonc --env prod
```

Confirm **Admin → Feature controls → AI card artwork** and verify that
`/api/config` reports `ai.available: true`. Then generate one invitation
artwork and one guest-card artwork with fictional choices. Explicitly apply the
results, verify that the images reload for their authorized session and reject
access from a separate session, and confirm that manual templates remain usable
when the artwork switch is off. Check provider usage for the controlled tests.

The application enforces 20 shared attempts per day and two per guest or studio
session, plus additional event and IP limits. It moderates the fixed prompt and
generated image, reserves quota before provider calls, and avoids automatic
paid retries. The production operator can pause public generation immediately.

[OpenAI project settings](https://help.openai.com/en/articles/9186755-managing-projects-in-the-api-platform)
· [Image API](https://developers.openai.com/api/docs/guides/image-generation)
· [Moderation API](https://developers.openai.com/api/docs/guides/moderation).
