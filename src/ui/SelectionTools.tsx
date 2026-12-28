import { designPhotos, photoFilters, photoLibrary } from "../modules/design/contracts";
import { createPortal } from "react-dom";
import { useEffect, useState } from "react";
import type { CSSProperties } from "react";
import type { DesignBlock, DesignDocument, DesignImage } from "../modules/design/contracts";
import { fontGroups, fontFamily, fontChoices } from "../modules/design/fonts";
import type { PanelElement } from "../modules/design/folded-card";
import { StudioIcon } from "./StudioIcons";
import { LibraryPhoto } from "./DesignImages";

const touchLayout = "(max-width:767px) and (min-height:501px), (max-width:500px)";
const textStyles = [["Title",36,true],["Subtitle",24,false],["Heading",28,true],
  ["Subheading",22,true],["Section header",18,true],["Body",16,false]] as const;
const photoLooks = {
  Natural: "", Warm: "sepia(.23) saturate(1.17)", Cool: "saturate(.92) hue-rotate(12deg)",
  Vivid: "saturate(1.4) contrast(1.15)", Soft: "contrast(.83) brightness(1.12)",
  Vintage: "sepia(.46) contrast(.88)", Mono: "grayscale(1)", "Color Pop": "saturate(1.75) contrast(1.07)",
};

export function photoAppearance(image: DesignImage) {
  return [image.filter && photoLooks[image.filter],
    image.brightness && "brightness(" + (100 + image.brightness) + "%)",
    image.contrast && "contrast(" + (100 + image.contrast) + "%)",
    image.saturation && "saturate(" + (100 + image.saturation) + "%)",
  ].filter(Boolean).join(" ") || undefined;
}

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

export function SelectionTools({ block, image, uploadUrl, element, font, ink, changeText, changeImage, changeElement,
  openPanel, close, typing, edit, arrangement, textLimit, anchor, copy, setCopy, canDuplicate, duplicate, canDelete, remove, lock }: {
  typing: boolean;
  edit: () => void;
  arrangement: Array<{ label: string; disabled: boolean; run: () => void }>;
  block?: DesignBlock;
  image?: DesignImage;
  uploadUrl?: string;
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
  const [mobile, setMobile] = useState(() => matchMedia(touchLayout).matches);
  const [positionTab, setPositionTab] = useState("Arrange");
  const [query, setQuery] = useState("");
  useEffect(() => {
    const phone = matchMedia(touchLayout);
    const resize = () => { setMobile(phone.matches); setPopover(""); };
    phone.addEventListener("change", resize);
    return () => phone.removeEventListener("change", resize);
  }, []);
  const item = block ?? image ?? element;
  if (!item) return null;
  const [showTouchHint, setShowTouchHint] = useState(() => {
    try { return sessionStorage.getItem("dcb:typing-hint-seen") !== "yes"; }
    catch { return true; }
  });
  useEffect(() => {
    if (typing) setShowTouchHint(false);
  }, [typing]);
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
  const panelButton = (label: string, name = label, icon = label) =>
    button(label, icon, () => toggle(name), false, popover === name);
  const more = () => toggle("More");
  const tint = <button type="button" aria-label="Color" onClick={() => toggle("Color")}>
    <span className="color-symbol" style={{ "--ink": color } as CSSProperties}>{block ? "A" : ""}</span>
    <span className="touch-label">Color</span>
  </button>;
  const face = panelButton("Font");
  const styleButton = panelButton("Text styles");
  const advanced = panelButton("Advanced", "Advanced settings", "Spacing");
  const fontSize = panelButton("Font size");
  const sizeRange = block && <input aria-label="Font size slider" type="range" min={12} max={max}
    value={block.size} onChange={e => size(+e.target.value)} />;
  const emphasis = block && ([["bold","Bold",<b>B</b>],["italic","Italics",<i>I</i>],["underline","Underline",<u>U</u>],
    ["strike","Strikethrough",<s>S</s>],["uppercase","Uppercase","aA"]] as const).map(([field,name,label]) =>
      <button key={field} type="button" title={name} aria-label={name} aria-pressed={!!block[field]}
        onClick={() => changeText({ [field]: !block[field] })}>{label}</button>);
  const alignment = block && button("Align " + block.align, "Align", () => changeText({
    align: block.align === "left" ? "center" : block.align === "center" ? "right" : block.align === "right" ? "justify" : "left",
  }));
  const list = (numbered: boolean) => {
    if (!block) return null;
    const active = numbered ? /^1\. /.test(block.text) : block.text.startsWith("• ");
    const text = block.text.split("\n").map((line, i) =>
      (active ? "" : numbered ? (i+1)+". " : "• ") + line.replace(/^(?:• |\d+\. )/, "")).join("\n");
    return button(numbered ? "Numbered list" : "Bulleted list", numbered ? "Numbers" : "List",
      () => changeText({ text }), text.length > textLimit, active);
  };
  const position = (patch: { x?: number; y?: number; rotation?: number }) =>
    block ? changeText(patch) : image ? changeImage(patch) : changeElement(patch);
  const inset = block ? 3 : 0;
  const alignPage = <div className="effect-options">
    {(["Left","Center","Right","Top","Middle","Bottom"] as const).map((name, i) => <button type="button" key={name} onClick={() => {
      const space = 100 - (i < 3 ? item.width : item.height);
      position({ [i < 3 ? "x" : "y"]: [inset, space / 2, space - inset][i % 3] });
    }}>{name}</button>)}
  </div>;
  const rotate = <label>Rotate · {item.rotation || 0}° <input type="range" min={-180} max={180} value={item.rotation || 0}
    onChange={e => change({ rotation: +e.target.value })} /></label>;
  const layers = button("Layers", "Layers", () => open("Layers"));
  const animation = button("Animate", "Animate", () => open("Animate"));
  const mobileButtons = typing && block ? <>
    {tint}{face}{fontSize}{emphasis}{alignment}{list(false)}{styleButton}{advanced}
  </> : <>
    {block && <>
      {button("Edit", "Keyboard", edit)}{face}{styleButton}{fontSize}{tint}
      {panelButton("Format")}{advanced}{panelButton("Effects")}
    </>}
    {image && <>
      {panelButton("Replace")}{button("Edit", "Edit", () => open("Images"))}
      {panelButton("Adjust")}{panelButton("Filters")}{panelButton("Crop")}{panelButton("Flip")}
    </>}
    {element && <>
      {button("Type", "Elements", () => open("Elements"))}
      {tint}{panelButton("Stroke style", "Stroke style", "Stroke")}
    </>}
    {animation}{panelButton("Transparency")}{layers}{panelButton("Position")}{panelButton("Nudge")}
    {button("More", "More", more)}
  </>;
  const positionTabs = ["Arrange", "Align", "Advanced"];
  const chooseTab = (name: string) => <button type="button" key={name}
    aria-pressed={positionTab === name} onClick={() => setPositionTab(name)}>{name}</button>;
  const touchPanel = <>
    {popover === "More" && <div className="more-actions">
      {block && button(copy ? "Paste style" : "Copy style", "Copy", () => { applyStyle(); setPopover(""); }, false, !!copy)}
      {button("Duplicate", "Duplicate", duplicate, !canDuplicate)}
      {button("Delete", "Delete", remove, !canDelete)}
      {button("Align to page", "Position", () => { setPositionTab("Align"); toggle("Position"); })}
      {button("Lock", "Lock", () => { setPopover(""); lock(); })}
    </div>}
    {popover === "Font" && block && <>
      <input type="search" placeholder="Search fonts" aria-label="Search fonts" value={query} onChange={e => setQuery(e.target.value)} />
      <div className="sheet-options">
        {fontGroups.flatMap(group => group.fonts.filter(([,name]) => name.toLowerCase().includes(query.toLowerCase())).map(([id,name]) =>
          <button type="button" key={id} aria-pressed={(block.font || font) === id} style={{ fontFamily: fontFamily(id) }}
            onClick={() => changeText({ font:id })}>{name}</button>))}
      </div>
    </>}
    {popover === "Text styles" && block && <div className="sheet-options">
      <strong>Document styles</strong>
      {textStyles.map(([name,points,bold]) => <button key={name} type="button"
        style={{ fontWeight: bold ? 700 : 400, fontSize: Math.min(28,points) }}
        onClick={() => changeText({ size:points, bold })}>{name}</button>)}
    </div>}
    {popover === "Format" && block && <>
      <div className="format-row">{emphasis}</div>
      <div className="format-row">
        {(["left","center","right","justify"] as const).map(align => <button type="button" key={align} aria-label={"Align " + align}
          aria-pressed={block.align===align} onClick={() => changeText({align})}><StudioIcon name={align} /></button>)}
      </div>
      <div className="format-row">{list(false)}{list(true)}</div>
    </>}
    {popover === "Color" && <div className="swatches">
      {paint}
      {["#ffffff","#000000",ink,"#6150b6","#1e6dc7","#27936c","#ffcb5f","#e97f55","#e43665","#c775cf"].filter((v,i,a) => a.indexOf(v) === i).map(swatch =>
        <button type="button" key={swatch} aria-label={"Choose " + swatch} style={{background:swatch}} aria-pressed={color === swatch}
          onClick={() => block ? changeText({color:swatch}) : changeElement({color:swatch})} />)}
    </div>}
    {popover === "Stroke style" && element && <label>Stroke weight · {element.stroke}
      <input type="range" min={0} max={12} value={element.stroke} onChange={e=>changeElement({stroke:+e.target.value})} />
    </label>}
    {popover === "Position" && <>
      {positionTab === "Arrange" && <div className="arrange-row">
        {arrangement.map(option => <button key={option.label} disabled={option.disabled} type="button" onClick={option.run}>
          <StudioIcon name={option.label}/>{option.label}
        </button>)}
      </div>}
      {positionTab === "Align" && alignPage}
      {positionTab === "Advanced" && <>
        {rotate}
        {(["x","y"] as const).map(axis => <label key={axis}>{axis.toUpperCase()} · {item[axis].toFixed(1)}%
          <input type="range" min={inset} max={100-inset-(axis === "x" ? item.width : item.height)} step=".1"
            value={item[axis]} onChange={e => position({[axis]:+e.target.value})}/>
        </label>)}
      </>}
      <div className="format-row">{positionTabs.map(chooseTab)}</div>
    </>}
    {popover === "Nudge" && <div className="format-row">
      {([["left",-1,0,"←"],["up",0,-1,"↑"],["down",0,1,"↓"],["right",1,0,"→"]] as const).map(([label,dx,dy,arrow]) =>
        <button type="button" key={label} aria-label={"Move selection " + label} onClick={() => {
          const width = anchor?.clientWidth || 400, height = anchor?.clientHeight || 560;
          position({ x: Math.max(inset,Math.min(100-inset-item.width,item.x+dx*100/width)),
            y: Math.max(inset,Math.min(100-inset-item.height,item.y+dy*100/height)) });
        }}>{arrow}</button>)}
    </div>}
  </>;

  return <div className="selection-tools" data-mobile={mobile} data-typing={typing}>
    <div className="selection-strip" onMouseDown={e => {
      if (mobile && typing && (e.target as Element).closest(".selection-scroll button")) e.preventDefault();
    }} role="toolbar" aria-label="Selected element">
      <div className="selection-scroll" key={typing && mobile ? "typing" : "selection"}>
      {item.locked ? button("Unlock", "Unlock", lock) : mobile ? mobileButtons : <>
        {block && <>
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
          {paint}{emphasis}{alignment}{list(false)}
          {button("Spacing", "Spacing", () => toggle("Spacing"), false, popover === "Spacing")}
        </>}
        {element && paint}
        {!block && <button type="button" onClick={() => open(actions)}>Edit</button>}
        {image && <>
          <button type="button" onClick={() => toggle("Replace")}>Replace</button>
          <button type="button" onClick={() => toggle("Adjust")}>Adjust</button>
          <button type="button" onClick={() => toggle("Filters")}>Filters</button>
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
    {popover && !item.locked && <div key={popover} className="selection-menu" data-option={popover} role="group" aria-label={popover}>
      <strong>{popover}</strong>
      <button className="selection-dismiss" type="button" aria-label="Close options" onClick={() => setPopover("")}>{mobile ? "Done" : <StudioIcon name="Close" />}</button>
      {mobile && touchPanel}
      {popover === "Font size" && <div className="numeric-row">{sizeRange}{sizeControl}</div>}
      {(popover === "Spacing" || popover === "Advanced settings") && block && <>
        {mobile && <b>Spacing</b>}
        <label>Letter spacing · {Math.round((block.tracking ?? 0)*1000)}<input type="range" min={-100} max={500} value={Math.round((block.tracking ?? 0)*1000)}
          onChange={e => changeText({ tracking: +e.target.value / 1000 })} /></label>
        <label>Line spacing · {block.leading ?? 1.15}<input type="range" min={0.5} max={3} step={0.05} value={block.leading ?? 1.15}
          onChange={e => changeText({ leading: +e.target.value })} /></label>
      </>}
      {popover === "Effects" && block && <div className="effect-options">
        {([undefined, "shadow", "lift", "outline", "echo", "neon"] as const).map(effect =>
          <button type="button" key={effect ?? "none"} aria-pressed={block.effect === effect}
            onClick={() => changeText({ effect })}>{effect ? effect[0].toUpperCase() + effect.slice(1) : "None"}</button>)}
      </div>}
      {popover === "Adjust" && image && <>
        {(["brightness","contrast","saturation"] as const).map(field => <label key={field}>
          {field[0].toUpperCase() + field.slice(1)} · {image[field] ?? 0}
          <input aria-label={field[0].toUpperCase() + field.slice(1)} type="range" min="-100" max="100" value={image[field] ?? 0}
            onChange={e => changeImage({ [field]: +e.target.value })} />
        </label>)}
        <button type="button" onClick={() => changeImage({ brightness:undefined, contrast:undefined, saturation:undefined })}>Reset</button>
      </>}
      {popover === "Filters" && image && <div className="filter-options">
        {photoFilters.map(filter => <button type="button" key={filter} aria-pressed={(image.filter || "Natural") === filter}
          onClick={() => changeImage({ filter: filter === "Natural" ? undefined : filter })}>
          <img alt="" src={image.source === "upload" ? uploadUrl : designPhotos[image.source].url} style={{ filter:photoLooks[filter] }}/>{filter}</button>)}
      </div>}
      {popover === "Transparency" && <label>Opacity · {Math.round((item.opacity ?? 1)*100)}%
        <input type="range" min={0} max={100} value={Math.round((item.opacity ?? 1) * 100)}
        onChange={e => change({ opacity: +e.target.value / 100 })} /></label>}
      {popover === "Replace" && image && <div className="replacement-photos">
        {(Object.keys(photoLibrary) as (keyof typeof photoLibrary)[]).map(source =>
          <button key={source} type="button" aria-pressed={image.source === source} onClick={() => {
            changeImage({ source, alt: designPhotos[source].label });
            setPopover("");
          }}>
            <LibraryPhoto photo={photoLibrary[source]} />{photoLibrary[source].label}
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
      {!mobile && popover === "Position" && <>
        {rotate}{alignPage}
        <button type="button" onClick={() => open("Layers")}>Arrange layers</button>
      </>}
    </div>}
    {anchor && !item.locked && !popover && createPortal(<div className="selection-actions" data-below={item.y < 19 && item.y + item.height < 78} role="toolbar" aria-label="Object actions"
      style={{ "--target-x": (item.x + item.width / 2) + "%", "--target-y": item.y + "%", "--target-bottom": (item.y + item.height) + "%" } as CSSProperties}>
      {mobile && block && showTouchHint && !typing && <span className="selection-tip">Tap again to type</span>}
      {!mobile && button("Lock", "Lock", lock)}
      {button("Duplicate selection", "Duplicate", duplicate, !canDuplicate)}
      {button("Delete selection", "Delete", remove, !canDelete)}
      {button("More options", "More", mobile ? more : () => open(actions))}
    </div>, anchor)}
  </div>;
}
