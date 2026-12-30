import { ContactsService, contactOwner } from "./contacts-service.mjs";
import { fail } from "./domain/events.mjs";
export async function contactsHttp({
  repo,
  direct,
  session,
  requireCsrf,
  method,
  path,
  request,
  readBody,
  send,
}) {
  const match = path.match(/^\/api\/contacts(?:\/([a-f0-9-]{36}))?$/);
  if (!match) return false;
  const owner = contactOwner(session),
    id = match[1],
    contacts = new ContactsService(repo, direct);
  if (method === "GET" && !id) {
    send(200, { contacts: contacts.list(owner) });
    return true;
  }
  requireCsrf();
  const input = await readBody(request, 131072);
  const result = repo.transaction(() => {
    if (method === "POST" && !id) return contacts.add(owner, input);
    if (method === "DELETE" && !id) return contacts.clear(owner, input);
    if (id && ["PATCH", "DELETE"].includes(method))
      return contacts.edit(owner, id, input, method === "DELETE");
    fail(405, "Choose a contact action.");
  });
  send(200, result);
  return true;
}
