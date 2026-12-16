import { createDesign, type DesignKind, type DesignVariant } from "../modules/design/contracts";
import { templates } from "../modules/media/catalog";
import { useEffect, useRef, useState } from "react";

export function addressedTemplate() {
  return new URLSearchParams(location.search).get("template");
}

export function designFromTemplateAddress(
  kind: DesignKind, occasion: string, variant?: DesignVariant, guest = false,
) {
  const id = addressedTemplate();
  const template = templates.find(item => item.id === id);
  if (!template || ("kinds" in template && template.kinds && !(template.kinds as readonly string[]).includes(kind)))
    return undefined;
  if (guest && "tone" in template && template.tone === "Cheeky" && /baby|graduat|remembrance|sympathy/i.test(occasion))
    return undefined;
  return createDesign(kind, template.id === "blank" ? occasion : template.category, template.id, variant);
}

function currentStep(fallback: boolean) {
  return !!addressedTemplate() || (!history.state?.dcbTemplateGallery && fallback);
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
    } else if (draftId !== history.state?.draftId || url.searchParams.get("template") !== template) {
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
