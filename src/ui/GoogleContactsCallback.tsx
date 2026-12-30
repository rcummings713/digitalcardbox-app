import { useEffect, useRef, useState } from "react";
import { request } from "./api";
import { useStore } from "./state";
import {
  collect,
  person,
  type ParsedPerson,
  type ParseResult,
} from "../modules/contacts/public";
async function post<T>(step: string, input: object) {
  const { csrfToken } = await request<{ csrfToken: string }>("/api/session");
  return request<T>(
    "/api/contacts/google/" + step,
    { method: "POST", body: JSON.stringify(input) },
    csrfToken,
  );
}
const channel = (state: string) =>
  new BroadcastChannel("google-import-" + state);
export default function GoogleContactsCallback() {
  const [status, set] = useState("Getting your contacts…");
  const started = useRef(false);
  useEffect(() => {
    if (started.current) return;
    started.current = true;
    const params = new URLSearchParams(location.search),
      state = params.get("state"),
      code = params.get("code");
    history.replaceState(null, "", location.pathname);
    if (!state || !/^[\w-]{43}$/.test(state)) {
      set("Return to your card and try again.");
      return;
    }
    const connection = channel(state);
    async function finish() {
      try {
        if (!code) throw Error("Google Contacts was cancelled.");
        const result = await post<{ id: string }>("callback", { code, state });
        connection.postMessage(result);
        set("Return to the original tab to choose people.");
        window.close();
      } catch (e) {
        set((e as Error).message);
        connection.postMessage({ cancelled: true });
      } finally {
        connection.close();
      }
    }
    void finish();
  }, []);
  return (
    <section className="panel">
      <h1>Google Contacts</h1>
      <p role="status">{status}</p>
    </section>
  );
}
export function GoogleImport({
  open,
  expire,
}: {
  open: (people: ParseResult) => void;
  expire: () => void;
}) {
  const { configuration } = useStore();
  const [error, E] = useState(""),
    [busy, B] = useState(false);
  const current = useRef<BroadcastChannel | null>(null);
  const timer = useRef<number | undefined>(undefined);
  useEffect(
    () => () => {
      current.current?.close();
      clearTimeout(timer.current);
    },
    [],
  );
  if (!configuration.googleContacts || typeof BroadcastChannel === "undefined")
    return null;
  async function begin() {
    E("");
    const tab = window.open("about:blank", "_blank");
    if (!tab) {
      E("Allow the Google sign-in tab and try again.");
      return;
    }
    tab.opener = null;
    B(true);
    try {
      const { url } = await post<{ url: string }>("start", {});
      const target = new URL(url),
        state = target.searchParams.get("state");
      if (target.origin !== "https://accounts.google.com" || !state)
        throw Error("Google Contacts is unavailable.");
      current.current?.close();
      const connection = (current.current = channel(state));
      const waiting = window.setInterval(() => {
        if (tab.closed || connection !== current.current) {
          clearInterval(waiting);
          if (current.current === connection) B(false);
        }
      }, 1000);
      clearTimeout(timer.current);
      timer.current = window.setTimeout(() => {
        clearInterval(waiting);
        connection.close();
        B(false);
      }, 600000);
      connection.onmessage = async ({ data }) => {
        clearInterval(waiting);
        clearTimeout(timer.current);
        connection.close();
        try {
          if (data.cancelled) throw Error("Google Contacts was cancelled.");
          const result = await post<{
            people: ParsedPerson[];
            remainingMs: number;
            truncated: boolean;
          }>("take", { id: data.id });
          if (!result.people.length)
            throw Error("No Google contacts with email addresses were found.");
          if (result.truncated)
            E("Showing email addresses from the first 2,000 contacts.");
          open(
            collect(
              result.people.map((p) =>
                person({
                  name: p.name,
                  firstName: p.firstName,
                  email: p.email,
                  source: "google",
                }),
              ),
            ),
          );
          timer.current = window.setTimeout(expire, result.remainingMs);
        } catch (e) {
          E((e as Error).message);
        } finally {
          B(false);
        }
      };
      tab.location.href = target.href;
    } catch (e) {
      tab.close();
      B(false);
      E((e as Error).message);
    }
  }
  return (
    <>
      <button
        type="button"
        className="secondary"
        onClick={begin}
        disabled={busy}
      >
        Google Contacts
      </button>
      {error && <p role="alert">{error}</p>}
    </>
  );
}
