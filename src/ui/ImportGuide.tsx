import { useState, type RefObject } from "react";
const key = "dcb.imported";
export function rememberImport() {
  try {
    localStorage.setItem(key, "yes");
  } catch {
    /* private browsing */
  }
}
function imported() {
  try {
    return localStorage.getItem(key) === "yes";
  } catch {
    return false;
  }
}
export function ImportGuide({
  dialog,
  upload,
}: {
  dialog: RefObject<HTMLDialogElement | null>;
  upload: () => void;
}) {
  const [qr, setQr] = useState("");
  const ios =
    /iPhone|iPad|iPod/.test(navigator.userAgent) ||
    (/Mac/.test(navigator.platform) && navigator.maxTouchPoints > 1);
  const mac = !ios && /Mac/.test(navigator.platform);
  return (
    <dialog
      ref={dialog}
      aria-label="Import contacts"
      className="contact-dialog"
    >
      <div className="bulk-fields">
        <h2>Choose from contacts</h2>
        <details open={!imported()}>
          <summary>
            {ios
              ? "On iPhone or iPad"
              : mac
                ? "From Mac Contacts"
                : "Export a contacts file"}
          </summary>
          {mac ? (
            <p>In Contacts, select people, then File, Export, Export vCard.</p>
          ) : ios ? (
            <ol className="bulk-steps">
              <li>Open Contacts and tap Lists.</li>
              <li>Hold a list, such as All iPhone, then tap Export.</li>
              <li>Keep names and email addresses, then tap Done.</li>
              <li>Tap Save to Files, then come back here.</li>
            </ol>
          ) : (
            <p>
              Save your contacts as a vCard or CSV. On iPhone, hold a list in
              Contacts and choose Export.
            </p>
          )}
        </details>
        <p className="bulk-lead">
          The file stays on this device. Pick who to add by email. We don’t keep
          the rest.
        </p>
        <button type="button" className="primary" onClick={()=>{dialog.current?.close();upload()}}>
          Choose the contacts file
        </button>
        {!ios && (
          <button
            type="button"
            className="secondary"
            onClick={async () =>
              setQr(
                await (
                  await import("qrcode")
                ).default.toDataURL(
                  location.origin +
                    (location.pathname.startsWith("/workspace/")
                      ? "/workspace"
                      : "/send"),
                  { width: 180 },
                ),
              )
            }
          >
            Continue on your phone
          </button>
        )}
        {qr && (
          <>
            <img
              width="180"
              src={qr}
              alt="Scan to open DigitalCardBox on your phone"
            />
            <p>
              Open the site and sign in on your phone. Unsaved changes stay
              here.
            </p>
          </>
        )}
        <button
          type="button"
          className="text-link"
          onClick={() => dialog.current?.close()}
        >
          Back to typing or pasting
        </button>
      </div>
    </dialog>
  );
}
