import { useState } from "react";
import { toggleTemplateFavorite, useTemplateFavorites } from "../modules/design/template-favorites";

export function TemplateFavorite({ id, name }: { id: string; name: string }) {
  const favorite = useTemplateFavorites().includes(id);
  const [notice, setNotice] = useState("");
  return <>
    <button type="button" className="secondary template-favorite" aria-pressed={favorite}
      aria-label={favorite ? `Remove ${name} from favorites` : `Save ${name} to favorites`}
      onClick={() => {
        const saved = toggleTemplateFavorite(id);
        setNotice(saved === undefined ? "Favorites are unavailable in this browser" : saved ? "Saved to favorites" : "Removed from favorites");
      }}><span aria-hidden="true">{favorite ? "♥" : "♡"}</span></button>
    <span className="sr-only" role="status">{notice}</span>
  </>;
}
