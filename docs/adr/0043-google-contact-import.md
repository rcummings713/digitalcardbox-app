# 0043. Temporary Google Contacts import

Accepted for DEV testing. Production stays disabled pending verification.

A signed-in sender uses a separate Contacts OAuth client with only `contacts.readonly`. The browser opens Google from a user action and keeps the original picker. The same-origin callback removes the query string, submits the code and state with host CSRF, and signals the opener through a per-flow BroadcastChannel. The callback uses no Google script. The existing CSP remains unchanged.

State is hashed, bound to the same account and login session, expires in ten minutes and is consumed atomically. The server uses PKCE S256 and keeps the verifier encrypted. It exchanges the code once and reads names and primary email addresses from up to two pages of 1,000 connections. Access and refresh tokens are never persisted. The encrypted result can be read once and expires after 30 minutes. Closing the picker discards unselected addresses. The original tab also expires its selection after the remaining time.

## Deployment

Use a Google Cloud project separate from account login. Enable People API, register the exact HTTPS DEV callback at `/contacts/google/callback` on `DCB_AUTH_ORIGIN`, set `DCB_CONTACTS_GOOGLE_CLIENT_ID` and bind `DCB_CONTACTS_GOOGLE_SECRET` privately. Unconfigured environments, previews and production stay off. Before release confirm domain ownership and the requested scope, provide the public home and privacy URLs and a consent demo to Google, and record approval before changing the production gate.

See the [authorization flow](https://developers.google.com/identity/protocols/oauth2/web-server), [PKCE](https://developers.google.com/identity/protocols/oauth2/native-app) and [People API](https://developers.google.com/people/api/rest/v1/people.connections/list).
