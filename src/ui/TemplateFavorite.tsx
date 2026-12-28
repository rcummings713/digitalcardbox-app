import { useEffect, useRef, useState } from "react";
import { toggleTemplateFavorite, useTemplateFavorites } from "../modules/design/template-favorites";

export function TemplateFavorite({ id, name, showLabel }: { id: string; name: string; showLabel?: boolean }) {
  const favorite = useTemplateFavorites().includes(id);
  const [notice, setNotice] = useState("");
  const [pop, setPop] = useState(false);
  const popTimer = useRef<number | null>(null);
  useEffect(() => () => {
    if (popTimer.current) window.clearTimeout(popTimer.current);
  }, []);
  return <>
    <button type="button" className="secondary template-favorite" aria-pressed={favorite}
      aria-label={favorite ? `Remove ${name} from favorites` : `Save ${name} to favorites`}
      data-spacing-exempt
      onClick={() => {
        const saved = toggleTemplateFavorite(id);
        setNotice(saved === undefined ? "Favorites are unavailable in this browser" : saved ? "Saved to favorites" : "Removed from favorites");
        if (saved) {
          setPop(true);
          if (popTimer.current) window.clearTimeout(popTimer.current);
          popTimer.current = window.setTimeout(() => setPop(false), 180);
        }
      }}
      data-pop={pop ? "true" : "false"}>
      <span data-heart-circle aria-hidden="true">
        <svg viewBox="0 0 24 24" role="presentation" focusable="false">
          <path
            d="M12 20.3c-.3 0-.6-.1-.8-.3l-6-5.3c-1.6-1.4-2.5-2.8-2.5-4.6 0-2.5 2-4.6 4.5-4.6 1.5 0 2.9.7 3.8 1.9a4.73 4.73 0 0 1 3.8-1.9c2.5 0 4.5 2 4.5 4.6 0 1.8-.9 3.3-2.5 4.6l-6 5.3c-.2.2-.5.3-.8.3z"
            fill={favorite ? "var(--favorite)" : "none"}
            stroke={favorite ? "var(--favorite)" : "#231b17"}
            strokeWidth={2}
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </svg>
      </span>
      {showLabel && (favorite ? "Remove from favorites" : "Save to favorites")}
    </button>
    <span className="sr-only" role="status">{notice}</span>
  </>;
}
