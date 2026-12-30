import { fail } from "./domain/events.mjs";
export async function cartHttp({
  cart,
  direct,
  s,
  path,
  method,
  request,
  readBody,
  jar,
  output,
  hostSession,
}) {
  const tail = path.slice("/api/direct/cart".length);
  const match = tail.match(
    /^\/(lines|recipients)\/([a-f0-9-]{36})(\/recipients)?$/,
  );
  const write = method !== "GET";
  const input = !write
    ? {}
    : method === "DELETE"
      ? {
          revision: request.headers["if-match"]
            ? Number(request.headers["if-match"])
            : undefined,
        }
      : await readBody(request, match?.[3] ? 131072 : 65536);
  let status = 200;
  const response = cart.repo.transaction(() => {
    if (!write && !tail) {
      return cart.view(s);
    }
    if (tail === "/sender" && method === "PUT") return cart.setSender(s, input);
    if (tail === "/lines" && method === "POST") {
      status = 201;
      return cart.saveLine(s, null, input, jar.dcb_studio);
    }
    if (match) {
      const [, collection, id, add] = match;
      if (collection === "lines") {
        if (add && method === "POST") return cart.add(s, id, input);
        if (!add && method === "PATCH")
          return cart.saveLine(s, id, input, jar.dcb_studio);
        if (!add && method === "DELETE")
          return cart.removeLine(s, id, input.revision);
      } else if (!add && ["PATCH", "DELETE"].includes(method))
        return cart.editRecipient(s, id, input, method === "DELETE");
    }
    fail(404, "Cart action not found.");
  });
  return output(response, status);
}
