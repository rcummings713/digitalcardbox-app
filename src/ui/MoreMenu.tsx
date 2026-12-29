import { useEffect, useRef } from "react";
import { Link } from "./shared";
import { useStore } from "./state";

export function MoreLinks({ onNavigate }: { onNavigate?: () => void }) {
  const { account } = useStore();
  return <>
    <Link to="/for-guests" onClick={onNavigate}>For guests</Link>
    <Link to={account ? "/workspace/card-boxes" : "/card-boxes"} onClick={onNavigate}>{account ? "My Card Boxes" : "Card Boxes"}</Link>
    <Link to="/invitations" onClick={onNavigate}>Invitations</Link>
    <Link to="/save-the-dates" onClick={onNavigate}>Save-the-dates</Link>
  </>;
}

export function MoreMenu() {
  const menu = useRef<HTMLDetailsElement>(null);
  useEffect(() => {
    const root = menu.current!;
    function dismiss(event: Event) {
      const target = event.target;
      if (!root.open || !(target instanceof Node) || root.contains(target)) return;
      // WebKit can focus the surrounding main before dispatching a tapped link's click.
      if (event.type === "focusin" && target.contains(root)) return;
      root.open = false;
    }
    function escape(event: KeyboardEvent) {
      if (root.open && event.key === "Escape") {
        root.open = false;
        root.querySelector("summary")?.focus();
      }
    }
    document.addEventListener("pointerdown", dismiss);
    document.addEventListener("focusin", dismiss);
    document.addEventListener("keydown", escape);
    return () => {
      document.removeEventListener("pointerdown", dismiss);
      document.removeEventListener("focusin", dismiss);
      document.removeEventListener("keydown", escape);
    };
  }, []);

  return (
    <details className="audit-design-nav" ref={menu}>
      <summary>More</summary>
      <div className="audit-design-dropdown">
        <MoreLinks onNavigate={() => { menu.current!.open = false; }} />
      </div>
    </details>
  );
}
