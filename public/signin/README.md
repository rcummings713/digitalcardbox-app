# Sign-in provider assets

These local marks identify the service used by a sign-in button. They do not
indicate an enabled provider or an endorsement. Provider trademarks belong to
their respective owners. No external image/font request is needed at runtime.

- `google.png`: unchanged current gradient G from Google's official
  [sign-in branding guide](https://developers.google.com/identity/branding-guidelines),
  https://developers.google.com/static/identity/images/g-logo.png (retrieved
  12 December 2026). Display at its original aspect ratio on white, with the
  full action label. Google Sans Medium is hosted in `../fonts/google-sans/`
  under its accompanying SIL OFL 1.1 license; Latin WOFF2 from Google Fonts v77.
- `apple.svg`, `facebook.svg`: Simple Icons 15.16.0; Facebook uses its brand blue.
- `amazon.svg`: Simple Icons 13.21.0 (the mark is absent in 15.16.0).
  These three paths are distributed under CC0 1.0; see
  `SIMPLE_ICONS_LICENSE.md`. Source:
  https://github.com/simple-icons/simple-icons/tree/15.16.0/icons and
  https://github.com/simple-icons/simple-icons/blob/13.21.0/icons/amazon.svg.

The component supports Facebook for the pending social-provider extension;
this UI patch does not enable or expose a new provider. Amazon remains an
existing design-review choice, not a managed sign-in integration. Amazon Pay
checkout is separate.
