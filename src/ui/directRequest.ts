import type { DirectSession } from "../modules/direct/contracts";
export async function directRequest<T>(
  path: string,
  method = "GET",
  body?: unknown,
  csrf?: string,
  accountCsrf?: string | null,
): Promise<T> {
  const r = await fetch("/api/direct" + path, {
    method,
    credentials: "same-origin",
    headers: {
      "x-dcb-request": "1",
      ...(body === undefined ? {} : { "content-type": "application/json" }),
      ...(accountCsrf ? { "x-dcb-account-csrf": accountCsrf } : {}),
      ...(csrf ? { "x-csrf-token": csrf } : {}),
    },
    ...(body === undefined ? {} : { body: JSON.stringify(body) }),
  });
  const value = await r.json();
  if (!r.ok)
    throw Object.assign(
      Error(value.error?.message || "This action could not be completed."),
      { code: value.error?.code, quote: value.quote },
    );
  return value;
}
let opening: Promise<DirectSession> | null = null;
export function openSession() {
  return (opening ??= directRequest<DirectSession>("/session").finally(() => {
    opening = null;
  }));
}
