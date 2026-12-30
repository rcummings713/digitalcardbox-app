# Cart browser review · TASK-06

Chromium captures from the connected test with ten fictional recipients and a 10% fixture discount. No real device was used. The checkout name field stays focused during the resize test. The phone action bar moves out of the way while typing.

| Size | People | Cart | Check | Checkout |
| --- | --- | --- | --- | --- |
| 390 × 844 | [People](people-390.png) | [Cart](cart-390.png) | [Check](check-390.png) | [Checkout](checkout-390.png) |
| 1280 × 800 | [People](people-1280.png) | [Cart](cart-1280.png) | [Check](check-1280.png) | [Checkout](checkout-1280.png) |
| 382 × 580 | [People](people-382.png) | [Cart](cart-382.png) | [Check](check-382.png) | [Checkout](checkout-382.png) |
| 594 × 368 | [People](people-594.png) | [Cart](cart-594.png) | [Check](check-594.png) | [Checkout](checkout-594.png) |
| 669 × 867 | [People](people-669.png) | [Cart](cart-669.png) | [Check](check-669.png) | [Checkout](checkout-669.png) |
| 951 × 585 | [People](people-951.png) | [Cart](cart-951.png) | [Check](check-951.png) | [Checkout](checkout-951.png) |
| 385 × 571 | [People](people-385.png) | [Cart](cart-385.png) | [Check](check-385.png) | [Checkout](checkout-385.png) |

## Repeat the connected journeys in mobile WebKit

Install WebKit for the project's Playwright version, then run the new checkout, discount, contact import and guest flows against the isolated development server.

```sh
npx playwright install webkit
DCB_CONNECTED_WEBKIT=1 npm run test:connected -- --grep "cart.spec.ts|hosts can choose one saved|bulk discount steps"
```

WebKit begins at 390 × 844 with touch enabled. The message-field regression uses 382 × 580. The layout checks resize the page through all 21 sizes. Keep the message field focused until the tap on **Check everything**. The inline action should stay in place until the tap completes.

The provider fixtures run locally. Chromium uses intercepted HTTP redirects. Mobile WebKit uses a scripted return to the local test origin because its interception API cannot supply a redirect. These checks exercise form and browser behavior. Physical keyboards, operating system contact pickers and provider-hosted checkout still need separate verification.
