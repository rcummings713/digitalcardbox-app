# TheDigitalCardBox design review

The five Jeta options share the production application at `fde0aac` with the compact Jeta pages. Each feature branch selects a presentation through the HTML `data-look` attribute. The customer editor and Designer Studio retain the production styles. No final design has been selected.

| Option | Preview | Design |
| --- | --- | --- |
| Current DEV | [Open](https://digitalcardbox-app-dev.rcummings71300.workers.dev/) | Original Jeta design for comparison |
| Petal | [Open](https://feature-jeta-petal-7f4c7b2e-digitalcardbox-app-dev.rcummings71300.workers.dev/) | Blush florals, an arched photo and a scalloped edge |
| Mint | [Open](https://feature-jeta-mint-338be5fd-digitalcardbox-app-dev.rcummings71300.workers.dev/) | A photo album on the left, green accents and a ruled guide |
| Sky | [Open](https://feature-jeta-sky-d523e6bd-digitalcardbox-app-dev.rcummings71300.workers.dev/) | A centered title and three side-by-side examples |
| Honey | [Open](https://feature-jeta-honey-03813074-digitalcardbox-app-dev.rcummings71300.workers.dev/) | Taped prints, airmail stripes and warm paper |
| Berry | [Open](https://feature-jeta-berry-c2cbe3e9-digitalcardbox-app-dev.rcummings71300.workers.dev/) | A plum background, golden accents and playful lettering |

## Review on a phone and a laptop

1. Switch between hosting an event and sending a card. Play and pause the walkthrough.
2. Open Event QR Boxes, edit the title and scan the sample sign. The link should open the sample box on the same site.
3. Open Card Studio, change the photo and note, then preview the card. Try a template and check the front, inside, back and envelope in the full editor.
4. Search the sample Card Vault, open a card and return to the filtered list.
5. For host tools, choose **Continue without signing in** on the sign-in screen. Each preview has its own test workspace. Use fictional data.

The previews use DEV service settings, with a test outbox for deliveries. Live sign-in, payment providers and generated art depend on separate provider credentials. Keep the five feature branches for independent preview deployments. The existing DEV and production branches remain separate.
