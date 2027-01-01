import { useStore } from "./state";
import { useEffect, useRef } from "react";
import { Link } from "./shared";

export function MoreLinks({ signedIn, onNavigate }: { signedIn: boolean; onNavigate?: () => void }) {
  const { configuration } = useStore();
  return <>
    {configuration.bulkCart && <Link className="corp-more" to="/corporate" onClick={onNavigate}>Corporate Digital Cards</Link>}
    {signedIn && <>
      <Link to="/about" onClick={onNavigate}>About The Digital Card Box</Link>
      <Link to="/how-it-works" onClick={onNavigate}>How It Works</Link>
      <Link to="/workspace/new" onClick={onNavigate}>Create a Card Box</Link>
    </>}
    {!signedIn && <>
      <Link to="/about" onClick={onNavigate}>About The Digital Card Box</Link>
      <Link to="/for-guests" onClick={onNavigate}>For guests</Link>
      <Link to="/card-boxes" onClick={onNavigate}>Card Boxes</Link>
    </>}
    <Link to="/invitations" onClick={onNavigate}>Invitations</Link>
    <Link to="/save-the-dates" onClick={onNavigate}>Save-the-dates</Link>
    {configuration.bulkCart && <Link to="/cart/recover" onClick={onNavigate}>Recover a purchase</Link>}
  </>;
}

export function MoreMenu({ signedIn }: { signedIn: boolean }) {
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
        <MoreLinks signedIn={signedIn} onNavigate={() => { menu.current!.open = false; }} />
      </div>
    </details>
  );
}
