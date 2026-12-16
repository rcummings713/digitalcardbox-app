import { useEffect, useRef, useState } from "react";

function currentStep(fallback: boolean) {
  const url = new URL(location.href);
  return url.searchParams.has("template") || (!history.state?.dcbTemplateGallery && fallback);
}

export function useTemplateStep(resume = false) {
  const [editing, setEditing] = useState(() => currentStep(resume));
  const resumable = useRef(resume);
  resumable.current = resume;
  useEffect(() => {
    const restore = () => setEditing(currentStep(resumable.current));
    addEventListener("popstate", restore);
    return () => removeEventListener("popstate", restore);
  }, []);

  function open(template: string, draftId?: string) {
    const url = new URL(location.href);
    if (!url.searchParams.has("template")) {
      history.replaceState({ ...history.state, dcbTemplateGallery: true }, "", url);
      url.searchParams.set("template", template);
      history.pushState({ dcbTemplateOpened: true, draftId }, "", url);
    } else if (draftId && draftId !== history.state?.draftId) {
      url.searchParams.set("template", template);
      history.replaceState({ ...history.state, draftId }, "", url);
    }
    setEditing(true);
    window.scrollTo({ top: 0, behavior: "instant" });
  }

  function gallery() {
    if (history.state?.dcbTemplateOpened) {
      history.back();
      return;
    }
    const url = new URL(location.href);
    url.searchParams.delete("template");
    history.replaceState({ dcbTemplateGallery: true }, "", url);
    setEditing(false);
    window.scrollTo({ top: 0, behavior: "instant" });
  }

  return { editing, open, gallery, setEditing };
}
