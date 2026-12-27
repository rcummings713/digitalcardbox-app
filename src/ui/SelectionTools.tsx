import { designPhotos } from "../modules/design/contracts";
import { createPortal } from "react-dom";
import { useState } from "react";
import type { CSSProperties } from "react";
import type { DesignBlock, DesignDocument, DesignImage } from "../modules/design/contracts";
import { fontGroups, fontFamily, fontChoices } from "../modules/design/fonts";
import type { PanelElement } from "../modules/design/folded-card";
import { StudioIcon } from "./StudioIcons";

export type TextStyle = Pick<DesignBlock, "font" | "size" | "align" | "bold" | "italic" | "underline" |
  "strike" | "uppercase" | "tracking" | "leading" | "effect" | "color">;

export function textAppearance(block: DesignBlock): CSSProperties {
  const shadows = {
    shadow: ".075em .075em .09em #0006",
    lift: "0 .08em .2em #0007",
    echo: ".04em .04em #89898988, .08em .08em #9996",
    neon: "0 0 .06em currentColor, 0 0 .2em currentColor",
    outline: "none",
  };
  return {
    textDecoration: [block.underline && "underline", block.strike && "line-through"].filter(Boolean).join(" ") || "none",
    textTransform: block.uppercase ? "uppercase" : undefined,
    lineHeight: block.leading,
    letterSpacing: block.tracking === undefined ? undefined : block.tracking + "em",
    rotate: block.rotation ? block.rotation + "deg" : undefined,
    opacity: block.opacity,
    textShadow: block.effect ? shadows[block.effect] : undefined,
    WebkitTextStroke: block.effect === "outline" ? ".04em currentColor" : undefined,
    WebkitTextFillColor: block.effect === "outline" ? "transparent" : undefined,
  };
}

export function SelectionTools({ block, image, element, font, ink, changeText, changeImage, changeElement,
  openPanel, close, textLimit, anchor, copy, setCopy, canDuplicate, duplicate, canDelete, remove, lock }: {
  block?: DesignBlock;
  image?: DesignImage;
  element?: PanelElement;
  font: DesignDocument["font"];
  ink: string;
  changeText: (patch: Partial<DesignBlock>) => void;
  changeImage: (patch: Partial<DesignImage>) => void;
  changeElement: (patch: Partial<PanelElement>) => void;
  openPanel: (name: string) => void;
  close: () => void;
  textLimit: number;
  anchor: HTMLDivElement | null;
  copy?: TextStyle;
  setCopy: (style?: TextStyle) => void;
  canDuplicate: boolean;
  duplicate: () => void;
  canDelete: boolean;
  remove: () => void;
  lock: () => void;
}) {
  const [popover, setPopover] = useState("");
  const item = block ?? image ?? element;
  if (!item) return null;
  const max = block?.id.startsWith("lettering-") ? 120 : 40;
  const actions = image ? "Images" : element ? "Elements" : "Text";
  const toggle = (name: string) => setPopover(popover === name ? "" : name);
  const open = (name: string) => { setPopover(""); openPanel(name); };
  const change = (patch: { rotation?: number; opacity?: number }) =>
    block ? changeText(patch) : image ? changeImage(patch) : changeElement(patch);
  const button = (name: string, icon: string, action: () => void, disabled = false, active?: boolean) =>
    <button type="button" aria-label={name} title={name} aria-pressed={active} onClick={action} disabled={disabled}>
      <StudioIcon name={icon} /><span className="touch-label">{name}</span>
    </button>;
  const size = (n: number) => changeText({ size: Math.min(max, Math.max(12, n)) });
  const sizeControl = block && <span className="selection-size">
            <button type="button" aria-label="Decrease font size" disabled={block.size <= 12} onClick={() => size(block.size - 1)}>−</button>
            <input key={block.size} aria-label="Font size" type="number" min={12} max={max} defaultValue={block.size}
              onKeyDown={event => { if (event.key === "Enter") { event.preventDefault(); event.currentTarget.blur(); } }}
              onBlur={e => { if (e.target.value) size(e.target.valueAsNumber); e.target.value = String(e.target.value ? Math.min(max, Math.max(12, e.target.valueAsNumber)) : block.size); }} />
            <button type="button" aria-label="Increase font size" disabled={block.size >= max} onClick={() => size(block.size + 1)}>+</button>
          </span>;
  const color = (block?.color || element?.color || ink);
  const paint = <label className="selection-color" style={{ "--ink": color } as CSSProperties} title="Color">
    {block ? "A" : ""}<span className="touch-label">Color</span><input type="color" aria-label="Selection color" value={color}
      onChange={e => block ? changeText({ color: e.target.value }) : changeElement({ color: e.target.value })} />
  </label>;
  const applyStyle = () => {
    if (!block) return;
    if (copy) { changeText({ ...copy, size: Math.min(copy.size, max) }); setCopy(); }
    else {
      const { font, size, align, bold, italic, underline, strike, uppercase, tracking, leading, effect, color } = block;
      setCopy({ font, size, align, bold, italic, underline, strike, uppercase, tracking, leading, effect, color });
    }
  };
  return <div className="selection-tools">
    <div className="selection-strip" role="toolbar" aria-label="Selected element">
      <div className="selection-scroll">
      {item.locked ? button("Unlock", "Unlock", lock) : <>
        {block && <>
          <button type="button" className="touch-edit" onClick={() => open("Text")}><StudioIcon name="Edit" /> Edit</button>
          <label className="font-picker">
            <span className="touch-label"><b style={{ fontFamily: fontFamily(block.font || font) }}>Aa</b>Font</span>
            <select aria-label="Font" className="selection-font" value={block.font || font}
            onChange={e => changeText({ font: e.target.value as DesignBlock["font"] })}>
            {fontGroups.map(group => <optgroup key={group.label} label={group.label}>
              {group.fonts.map(([id]) => <option key={id} value={id} style={{ fontFamily: fontFamily(id) }}>{fontChoices[id]}</option>)}
            </optgroup>)}
            </select>
          </label>
          <div className="desktop-size">{sizeControl}</div>
          <button type="button" className="touch-size" onClick={() => toggle("Font size")} aria-pressed={popover === "Font size"}>
            <span aria-hidden="true">aA</span>Font size
          </button>
          {paint}
          {([["bold","Bold",<b>B</b>],["italic","Italics",<i>I</i>],["underline","Underline",<u>U</u>],
            ["strike","Strikethrough",<s>S</s>],["uppercase","Uppercase","aA"]] as const).map(([field,name,label]) =>
            <button key={field} type="button" title={name} aria-label={name} aria-pressed={!!block[field]}
              onClick={() => changeText({ [field]: !block[field] })}>{label}<span className="touch-label">{name}</span></button>)}
          {button("Align " + block.align, "Align", () => changeText({ align: block.align === "left" ? "center" : block.align === "center" ? "right" : "left" }))}
          {button("List", "List", () => {
            const listed = block.text.startsWith("• ");
            const text = block.text.split("\n").map(line => listed ? line.replace(/^• /, "") : "• " + line).join("\n");
            changeText({ text });
          }, !block.text.startsWith("• ") && block.text.length + block.text.split("\n").length * 2 > textLimit, block.text.startsWith("• "))}
          {button("Spacing", "Spacing", () => toggle("Spacing"), false, popover === "Spacing")}
        </>}
        {element && paint}
        {!block && <button type="button" onClick={() => open(actions)}>Edit</button>}
        {image && <>
          <button type="button" onClick={() => toggle("Replace")}>Replace</button>
          {button("Crop", "Crop", () => toggle("Crop"))}
          <button type="button" onClick={() => toggle("Flip")}>Flip <StudioIcon name="Down" /></button>
        </>}
        <button type="button" aria-label="Transparency" title="Transparency" onClick={() => toggle("Transparency")}><span className="checker" /></button>
        {block && <button type="button" onClick={() => toggle("Effects")}>Effects</button>}
        <button type="button" aria-label="Animate selection" onClick={() => open("Animate")}>Animate</button>
        <button type="button" onClick={() => toggle("Position")}>Position</button>
        {block && button(copy ? "Paste style" : "Copy style", "Copy", applyStyle, false, !!copy)}
      </>}
      </div>
      <button className="selection-done" type="button" aria-label="Deselect" onClick={close}>✓</button>
    </div>
    {popover && !item.locked && <div className="selection-menu" role="group" aria-label={popover}>
      <strong>{popover}</strong>
      <button className="selection-dismiss" type="button" aria-label="Close options" onClick={() => setPopover("")}><StudioIcon name="Close" /></button>
      {popover === "Font size" && sizeControl}
      {popover === "Spacing" && block && <>
        <label>Letter spacing <input type="range" min={-10} max={50} value={Math.round((block.tracking ?? 0)*100)}
          onChange={e => changeText({ tracking: +e.target.value / 100 })} /></label>
        <label>Line spacing <input type="range" min={0.5} max={3} step={0.05} value={block.leading ?? 1.15}
          onChange={e => changeText({ leading: +e.target.value })} /></label>
      </>}
      {popover === "Effects" && block && <div className="effect-options">
        {([undefined, "shadow", "lift", "outline", "echo", "neon"] as const).map(effect =>
          <button type="button" key={effect ?? "none"} aria-pressed={block.effect === effect}
            onClick={() => changeText({ effect })}>{effect ? effect[0].toUpperCase() + effect.slice(1) : "None"}</button>)}
      </div>}
      {popover === "Transparency" && <label>Opacity <input type="range" min={0} max={100} value={Math.round((item.opacity ?? 1) * 100)}
        onChange={e => change({ opacity: +e.target.value / 100 })} /></label>}
      {popover === "Replace" && image && <div className="replacement-photos">
        {(Object.keys(designPhotos) as (keyof typeof designPhotos)[]).map(source =>
          <button key={source} type="button" aria-pressed={image.source === source} onClick={() => {
            changeImage({ source, alt: designPhotos[source].label });
            setPopover("");
          }}>
            <img alt="" src={designPhotos[source].url} />{designPhotos[source].label}
          </button>)}
      </div>}
      {popover === "Flip" && image && <>
        <button type="button" aria-pressed={!!image.flipX} onClick={() => changeImage({ flipX: !image.flipX })}>Flip horizontal</button>
        <button type="button" aria-pressed={!!image.flipY} onClick={() => changeImage({ flipY: !image.flipY })}>Flip vertical</button>
      </>}
      {popover === "Crop" && image && <>
        {(["focusX", "focusY"] as const).map(field => <label key={field}>{field === "focusX" ? "Horizontal" : "Vertical"} focus
          <input type="range" min={0} max={100} value={image[field] ?? 50}
            onChange={e => changeImage({ fit: "cover", [field]: +e.target.value })} /></label>)}
        <button type="button" onClick={() => changeImage({ fit: "contain", focusX: 50, focusY: 50 })}>Fit</button>
      </>}
      {popover === "Position" && <>
        <label>Rotate · {item.rotation || 0}° <input type="range" min={-180} max={180} value={item.rotation || 0}
          onChange={e => change({ rotation: +e.target.value })} /></label>
        <div className="effect-options">
          {(["Left","Center","Right","Top","Middle","Bottom"] as const).map((name, i) => <button type="button" key={name} onClick={() => {
            const inset = block ? 3 : 0;
            const space = 100 - (i < 3 ? item.width : item.height);
            const patch = { [i < 3 ? "x" : "y"]: [inset, space / 2, space - inset][i % 3] };
            if (block) changeText(patch); else if (image) changeImage(patch); else changeElement(patch);
          }}>{name}</button>)}
        </div>
        <button type="button" onClick={() => open("Layers")}>Arrange layers</button>
      </>}
    </div>}
    {anchor && !item.locked && !popover && createPortal(<div className="selection-actions" data-below={item.y < 19 && item.y + item.height < 78} role="toolbar" aria-label="Object actions"
      style={{ "--target-x": (item.x + item.width / 2) + "%", "--target-y": item.y + "%", "--target-bottom": (item.y + item.height) + "%" } as CSSProperties}>
      {button("Lock", "Lock", lock)}
      {button("Duplicate selection", "Duplicate", duplicate, !canDuplicate)}
      {button("Delete selection", "Delete", remove, !canDelete)}
      {button("More options", "More", () => open(actions))}
    </div>, anchor)}
  </div>;
}
