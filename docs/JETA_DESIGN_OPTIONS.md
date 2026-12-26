# TheDigitalCardBox layout review

These previews vary the layout of the approved Jeta site. They share the same cream canvas, red actions, pastel surfaces, Fraunces Display and Plus Jakarta Sans, and the same photography and product features. The preview names in the URLs are retained so existing links still work.

| Layout | Preview | Homepage |
| --- | --- | --- |
| Current DEV | [Open](https://digitalcardbox-app-dev.rcummings71300.workers.dev/) | The original layout puts the introduction on the left and the samples on the right. |
| 1. Framed | [Open](https://feature-jeta-petal-7f4c7b2e-digitalcardbox-app-dev.rcummings71300.workers.dev/) | The event sign and birthday card frame a centered headline and the two actions. |
| 2. Gallery left | [Open](https://feature-jeta-mint-338be5fd-digitalcardbox-app-dev.rcummings71300.workers.dev/) | The photo examples lead on the left. The headline and actions sit on the right. |
| 3. Showcase | [Open](https://feature-jeta-sky-d523e6bd-digitalcardbox-app-dev.rcummings71300.workers.dev/) | The headline and buttons sit above one row of three interactive examples. |
| 4. Paired actions | [Open](https://feature-jeta-honey-03813074-digitalcardbox-app-dev.rcummings71300.workers.dev/) | Each action sits directly below its matching preview. The vault shares the top row with the headline. |
| 5. Guide first | [Open](https://feature-jeta-berry-c2cbe3e9-digitalcardbox-app-dev.rcummings71300.workers.dev/) | The steps for hosting or sending come before the photos and card previews. |

The HTML `data-layout` attribute selects the preview. Each branch uses the same application source. The layout choices in order are `framed`, `album`, `showcase`, `paired` and `guide`. The designer and full editor are unchanged. The five previews use the production card price of $2.99. Current DEV retains its older $4.99 test setting.

## Review on a phone and a laptop

1. Switch between hosting an event and sending a card. Play and pause the walkthrough.
2. Open Event QR Boxes, edit the title and scan the sample sign. The link should open the sample box on the same site.
3. Open Card Studio, change the photo and note, then preview the card. Try a template and check the front, inside, back and envelope in the full editor.
4. Search the sample Card Vault, open a card and return to the filtered list.
5. For host tools, choose **Continue without signing in** on the sign-in screen. Each preview has its own test workspace. Use fictional data.

The previews use DEV service settings, with a test outbox for deliveries. Live sign-in, payment providers and generated art depend on separate provider credentials. Keep the five feature branches for independent preview deployments. The existing DEV and production branches remain separate.
