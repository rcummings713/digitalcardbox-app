import { useEffect, useRef, useState } from "react";
import { useStore } from "./state";
import { Link } from "./shared";

export function ProfileMenu({ route }: { route: string }) {
  const { account, data, actions, busy, mode, configuration } = useStore();
  const [open, setOpen] = useState(false);
  const root = useRef<HTMLDivElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const displayName = (account?.name || data.profile.name || "").trim();
  const name = displayName && displayName !== "My workspace" ? displayName : "Account";
  const initials = name
    .split(/\s+/)
    .slice(0, 2)
    .map((part) => part[0])
    .join("")
    .toUpperCase();
  useEffect(() => setOpen(false), [route]);
  useEffect(() => {
    if (!open) return;
    const outside = (event: PointerEvent) => {
      if (!root.current?.contains(event.target as Node)) setOpen(false);
    };
    const escape = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setOpen(false);
        trigger.current?.focus();
      }
    };
    document.addEventListener("pointerdown", outside);
    document.addEventListener("keydown", escape);
    return () => {
      document.removeEventListener("pointerdown", outside);
      document.removeEventListener("keydown", escape);
    };
  }, [open]);
  return (
    <div
      className="profile-menu"
      ref={root}
      onBlur={(event) => {
        if (!event.currentTarget.contains(event.relatedTarget as Node))
          setOpen(false);
      }}
    >
      <button
        className="profile-trigger"
        ref={trigger}
        aria-label={`Account menu for ${name}`}
        aria-expanded={open}
        aria-controls="account-menu"
        onClick={() => setOpen(!open)}
      >
        <span className="profile-avatar" aria-hidden="true">
          {initials}
        </span>
        <span className="profile-name">{name.split(/\s+/)[0]}</span>
        <span aria-hidden="true">⌄</span>
      </button>
      {open && (
        <nav
          className="profile-dropdown"
          id="account-menu"
          aria-label="Your account"
        >
          <div className="profile-identity">
            <strong>{name}</strong>
            <span>{account?.email || "Design workspace"}</span>
          </div>
          <Link to="/workspace/account?section=profile">Profile</Link>
          {account?.registered && configuration.sentHistory &&
            <Link to="/workspace/account?section=sent">Sent Cards</Link>}
          <Link to="/workspace/account">
            Account &amp; settings
          </Link>
          <div className="profile-menu-divider" />
          <Link to="/contact">Help</Link>
          <Link to="/feedback">Feedback</Link>
          {mode === "server" && account && (
            <>
              <div className="profile-menu-divider" />
              <button
                disabled={busy}
                onClick={async () => {
                  setOpen(false);
                  await actions.refresh();
                }}
              >
                Refresh
              </button>
              <button
                disabled={busy}
                onClick={async () => {
                  setOpen(false);
                  await actions.logout();
                }}
              >
                Sign out
              </button>
            </>
          )}
        </nav>
      )}
    </div>
  );
}
