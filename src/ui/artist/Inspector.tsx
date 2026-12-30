import { cardBlockLimit } from "../../modules/limits";
import { textPanel } from "../../modules/design/folded-card";
import {
  blends,
  categories,
  collections,
  photoMasks,
  galleryTones,
  galleryRecipients,
  type Blueprint,
  type Collection,
} from "../../modules/design/artist";
import { importedType, motionChoices, palettes } from "../../modules/design/contracts";
import {
  envelopeLiners,
  envelopeSeals,
  envelopeStamps,
  pageTextures,
  type PanelName,
} from "../../modules/design/folded-card";
import { fontFamily, fontGroups } from "../../modules/design/fonts";
import { contrastRatio } from "../../modules/design/contrast";
import { detailLevels } from "../../modules/media/template-detail";
import { clamp, isArt, required, type Layer, type Patch } from "./layers";

export function Color({
  name,
  value,
  onChange,
}: {
  name: string;
  value: string;
  onChange: (v: string) => void;
}) {
  return (
    <label className="ds-color">
      {name}
      <span>
        <input type="color" value={value} onChange={(e) => onChange(e.target.value)} />
        <input
          aria-label={name + " hex"}
          key={value}
          defaultValue={value}
          maxLength={7}
          onBlur={(e) => {
            if (/^#[a-f0-9]{6}$/i.test(e.target.value)) onChange(e.target.value);
            else e.target.value = value;
          }}
          onKeyDown={(e) => {
            if (e.key === "Enter") e.currentTarget.blur();
          }}
        />
      </span>
    </label>
  );
}
function Field({
  name,
  value,
  min = 0,
  max = 100,
  step = 1,
  onChange,
}: {
  name: string;
  value: number;
  min?: number;
  max?: number;
  step?: number;
  onChange: (v: number) => void;
}) {
  return (
    <label>
      {name}
      <input
        type="number"
        min={min}
        max={max}
        step={step}
        key={value}
        defaultValue={value}
        onBlur={(e) => {
          if (Number.isFinite(e.target.valueAsNumber)) onChange(clamp(e.target.valueAsNumber, min, max));
          else e.target.value = String(value);
        }}
        onKeyDown={(e) => {
          if (e.key === "Enter") e.currentTarget.blur();
        }}
      />
    </label>
  );
}
function Menu<T extends string>({
  name,
  value,
  list,
  onChange,
}: {
  name: string;
  value: T;
  list: readonly T[];
  onChange: (v: T) => void;
}) {
  return (
    <label>
      {name}
      <select value={value} onChange={(e) => onChange(e.target.value as T)}>
        {list.map((item) => (
          <option key={item} value={item}>
            {item}
          </option>
        ))}
      </select>
    </label>
  );
}
export function Publishing({ draft: d, edit, collectionScopes, original, live, collectionChanged, onCollection }: {
  draft: Blueprint;
  edit: (v: Blueprint) => void;
  collectionScopes?: Collection[];
  original: boolean;
  live: boolean;
  collectionChanged: boolean;
  onCollection: (kind: Collection) => void;
}) {
  const patch = (p: Partial<Blueprint>) => edit({ ...d, ...p });
  const destinations = collectionScopes?.filter(kind => kind !== d.kind) ?? [];
  return (
    <>
      <h3>Gallery listing</h3>
      {collectionScopes && <>
        <label>
          <span id="ds-collection-label">Collection</span>
          <select value={d.kind} disabled={!destinations.length} aria-labelledby="ds-collection-label"
            aria-describedby="ds-collection-help"
            onChange={e => onCollection(e.target.value as Collection)}>
            <option value={d.kind}>{collections[d.kind]}</option>
            {destinations.map(kind => <option value={kind} key={kind}>{collections[kind]}</option>)}
          </select>
        </label>
        <p className="ds-rule" id="ds-collection-help">{original
          ? "Built-in listings are tied to their original collection. Duplicate for a separate listing."
          : !destinations.length ? "No other collection is available for this template and your access."
          : collectionChanged ? "Review the wording and layout, then save the draft before submitting."
          : live ? "The current edition stays in the gallery until the new collection is approved and published."
          : "Invitations and save the dates use one page. Greeting cards also have inside pages, a back and an envelope."}</p>
      </>}
      <label>
        Template name
        <input value={d.name} maxLength={90} onChange={(e) => patch({ name: e.target.value })} />
      </label>
      <Menu
        name="Occasion"
        value={d.category}
        list={categories(d.kind)}
        onChange={(category) =>
          patch({ category, ...(d.kind === "card" ? { design: { ...d.design, occasion: category } } : {}) })
        }
      />
      <Menu name="Detail" value={d.detail} list={detailLevels} onChange={(detail) => patch({ detail })} />
      {d.kind === "card" && (
        <div className="ds-pair">
          <Menu
            name="Tone"
            value={d.tone || "Heartfelt"}
            list={galleryTones}
            onChange={(tone) => patch({ tone })}
          />
          <Menu
            name="Recipient"
            value={d.recipient || "Anyone"}
            list={galleryRecipients}
            onChange={(recipient) => patch({ recipient })}
          />
        </div>
      )}
      <label>
        Description
        <textarea
          value={d.description}
          maxLength={600}
          onChange={(e) => patch({ description: e.target.value })}
        />
      </label>
      <label>
        Search keywords
        <input value={d.keywords} maxLength={600} onChange={(e) => patch({ keywords: e.target.value })} />
      </label>
      <h3>Artwork rights</h3>
      <label>
        Public artist credit
        <input value={d.credit} maxLength={600} onChange={(e) => patch({ credit: e.target.value })} />
      </label>
      <label>
        Sources and originals
        <textarea value={d.source} maxLength={600} onChange={(e) => patch({ source: e.target.value })} />
      </label>
      <label>
        License, territory and restrictions
        <textarea value={d.rights} maxLength={600} onChange={(e) => patch({ rights: e.target.value })} />
      </label>
      <label className="ds-check">
        <input type="checkbox" checked={d.cleared} onChange={(e) => patch({ cleared: e.target.checked })} />I
        confirmed commercial use, editing, retention and export rights for all artwork.
      </label>
    </>
  );
}
export function Paper({
  draft: d,
  face,
  edit,
}: {
  draft: Blueprint;
  face: PanelName;
  edit: (v: Blueprint) => void;
}) {
  const design = d.design;
  const update = (p: Partial<typeof design>) => edit({ ...d, design: { ...design, ...p } });
  const palette = palettes[design.palette];
  const env = design.envelope;
  return (
    <>
      <h3>Paper & palette</h3>
      <div className="ds-palettes">
        {Object.entries(palettes).map(([key, p]) => (
          <button
            key={key}
            title={p.name}
            aria-label={p.name}
            onClick={() => update({ palette: key as typeof design.palette, background: undefined })}
          >
            {[p.paper, p.ink, p.accent].map((c) => (
              <i key={c} style={{ background: c }} />
            ))}
          </button>
        ))}
      </div>
      <Color
        name="Background"
        value={design.background || palette.paper}
        onChange={(background) => update({ background })}
      />
      {design.pages && (
        <Menu
          name="Paper finish"
          value={design.pages[face].paper}
          list={pageTextures}
          onChange={(paper) =>
            update({ pages: { ...design.pages!, [face]: { ...design.pages![face], paper } } })
          }
        />
      )}
      {design.template !== "blank" && (
        <button onClick={() => update({ template: "blank" })}>Remove base illustration</button>
      )}
      {env && (
        <>
          <h3>Envelope</h3>
          <div className="ds-pair">
            <Color
              name="Paper"
              value={env.color || palette.paper}
              onChange={(color) => update({ envelope: { ...env, color } })}
            />
            <Color
              name="Seal"
              value={env.sealColor || palette.accent}
              onChange={(sealColor) => update({ envelope: { ...env, sealColor } })}
            />
            <Menu
              name="Liner"
              value={env.liner}
              list={envelopeLiners}
              onChange={(liner) => update({ envelope: { ...env, liner } })}
            />
            <Menu
              name="Closure"
              value={env.seal}
              list={envelopeSeals}
              onChange={(seal) => update({ envelope: { ...env, seal } })}
            />
          </div>
          <Menu
            name="Stamp"
            value={env.stamp || "none"}
            list={envelopeStamps}
            onChange={(stamp) => update({ envelope: { ...env, stamp } })}
          />
        </>
      )}
      <h3>Canvas shortcuts</h3>
      <p>
        Shift-click to select several layers. Use the arrows to nudge, Shift for larger steps. Hold Alt to
        bypass snapping or Shift to constrain proportions.
      </p>
      <p>
        ⌘ / Ctrl + D duplicates. G groups art. Z undoes. Shift + Z redoes. S saves. Hold Space and drag to
        pan.
      </p>
    </>
  );
}
export function Inspector({
  draft,
  layer: l,
  patch,
}: {
  draft: Blueprint;
  layer: Layer;
  patch: (p: Patch) => void;
}) {
  const design = draft.design;
  const palette = palettes[design.palette];
  const art = isArt(l);
  const geometry = (key: "x" | "y" | "width" | "height", name: string) => (
    <Field name={name} value={l[key]} min={-100} max={200} step={0.1} onChange={(v) => patch({ [key]: v })} />
  );
  return (
    <>
      <label>
        Layer name
        <input value={l.label} maxLength={40} onChange={(e) => patch({ label: e.target.value })} />
      </label>
      <div className="ds-pair">
        {geometry("x", "X %")}
        {geometry("y", "Y %")}
        {geometry("width", "Width %")}
        {geometry("height", "Height %")}
        <Field
          name="Rotation °"
          value={l.rotation || 0}
          min={-180}
          max={180}
          onChange={(rotation) => patch({ rotation })}
        />
        {art ? (
          <Field name="Opacity %" value={l.opacity} onChange={(opacity) => patch({ opacity })} />
        ) : (
          <Field
            name="Size"
            value={l.size}
            min={draft.importDigest ? importedType.min : 12}
            step={draft.importDigest ? .01 : 1}
            max={l.id.startsWith("lettering-") && l.panel === "front" ? 120 : draft.importDigest ? importedType.max : 40}
            onChange={(size) => patch({ size })}
          />
        )}
      </div>
      {art ? (
        <>
          {l.shape === "image" ? (
            <>
              <h3>Photo treatment</h3>
              <Menu
                name="Photo mask"
                value={l.mask || "rectangle"}
                list={photoMasks}
                onChange={(mask) => patch({ mask })}
              />
              <Menu
                name="Crop"
                value={l.fit || "cover"}
                list={["cover", "contain"] as const}
                onChange={(fit) => patch({ fit })}
              />
              <div className="ds-pair">
                <Field name="Focus X" value={l.focusX ?? 50} onChange={(focusX) => patch({ focusX })} />
                <Field name="Focus Y" value={l.focusY ?? 50} onChange={(focusY) => patch({ focusY })} />
              </div>
              {(["brightness", "saturation", "contrast"] as const).map((key) => (
                <label key={key}>
                  {key} · {l[key] ?? 100}%
                  <input
                    type="range"
                    min={0}
                    max={200}
                    value={l[key] ?? 100}
                    onChange={(e) => patch({ [key]: +e.target.value })}
                  />
                </label>
              ))}
              <button
                onClick={() => patch({ brightness: 100, saturation: 100, contrast: 100, blur: 0, shadow: 0 })}
              >
                Reset adjustments
              </button>
            </>
          ) : (
            <>
              <h3>Fill & stroke</h3>
              {!["line", "ink"].includes(l.shape) && (
                <>
                  <div className="ds-pair">
                    <Color name="Fill" value={l.fill} onChange={(fill) => patch({ fill })} />
                    <label className="ds-check">
                      <input
                        type="checkbox"
                        checked={!!l.outline}
                        onChange={(e) => patch({ outline: e.target.checked, weight: l.weight || 1 })}
                      />
                      Outline
                    </label>
                  </div>
                  <label className="ds-check">
                    <input
                      type="checkbox"
                      checked={!!l.gradient}
                      onChange={(e) => patch({ gradient: e.target.checked ? "#ffde9a" : undefined })}
                    />
                    Linear gradient
                  </label>
                  {l.gradient && (
                    <div className="ds-pair">
                      <Color name="End" value={l.gradient} onChange={(gradient) => patch({ gradient })} />
                      <Field
                        name="Angle °"
                        max={360}
                        value={l.angle ?? 0}
                        onChange={(angle) => patch({ angle })}
                      />
                    </div>
                  )}
                </>
              )}
              <div className="ds-pair">
                <Color name="Stroke" value={l.stroke} onChange={(stroke) => patch({ stroke })} />
                <Field
                  name="Weight"
                  value={l.weight}
                  step={0.25}
                  max={30}
                  onChange={(weight) => patch({ weight })}
                />
              </div>
            </>
          )}
          {["image", "rectangle"].includes(l.shape) && (
            <Field
              name="Corner radius %"
              value={l.radius}
              max={50}
              onChange={(radius) => patch({ radius })}
            />
          )}
          <div className="ds-pair">
            <button aria-pressed={!!l.flip} onClick={() => patch({ flip: !l.flip })}>
              Flip X
            </button>
            <button aria-pressed={!!l.flipY} onClick={() => patch({ flipY: !l.flipY })}>
              Flip Y
            </button>
          </div>
          <h3>Effects</h3>
          <Menu
            name="Blend mode"
            value={l.blend || "normal"}
            list={blends}
            onChange={(blend) => patch({ blend })}
          />
          <div className="ds-pair">
            <Field name="Shadow" value={l.shadow ?? 0} max={40} onChange={(shadow) => patch({ shadow })} />
            <Field name="Blur" value={l.blur ?? 0} max={20} onChange={(blur) => patch({ blur })} />
          </div>
        </>
      ) : (
        <>
          <h3>Typography</h3>
          <label>
            Editable text
            <textarea
              maxLength={draft.kind === "card" ? cardBlockLimit(l.id, textPanel(l) === "front") : 200}
              value={l.text}
              onChange={(e) => patch({ text: e.target.value })}
            />
          </label>
          <label>
            Typeface
            <select
              value={l.font || design.font}
              style={{ fontFamily: fontFamily(l.font || design.font), fontSize: 16 }}
              onChange={(e) => patch({ font: e.target.value as typeof l.font })}
            >
              {fontGroups.map((group) => (
                <optgroup key={group.label} label={group.label}>
                  {group.fonts.map(([key, name]) => (
                    <option key={key} value={key} style={{ fontFamily: fontFamily(key) }}>
                      {name}
                    </option>
                  ))}
                </optgroup>
              ))}
            </select>
          </label>
          <div className="ds-pair">
            <Field
              name="Tracking · em"
              value={l.tracking ?? 0}
              min={-0.1}
              max={0.6}
              step={0.01}
              onChange={(tracking) => patch({ tracking })}
            />
            <Field
              name="Line height"
              value={l.leading ?? 1.35}
              min={0.8}
              max={3}
              step={0.05}
              onChange={(leading) => patch({ leading })}
            />
          </div>
          <div className="ds-inline">
            {(["bold", "italic", "underline"] as const).map((key) => (
              <button
                key={key}
                aria-label={key}
                aria-pressed={!!l[key]}
                onClick={() => patch({ [key]: !l[key] })}
              >
                {key[0].toUpperCase()}
              </button>
            ))}
            {(["left", "center", "right"] as const).map((align) => (
              <button key={align} aria-pressed={l.align === align} onClick={() => patch({ align })}>
                {align}
              </button>
            ))}
          </div>
          <Color name="Text color" value={l.color || palette.ink} onChange={(color) => patch({ color })} />
          <p>
            Paper contrast{" "}
            {contrastRatio(l.color || palette.ink, design.background || palette.paper).toFixed(2)}∶1. Check
            over artwork in Proof.
          </p>
          <Menu
            name="Entrance"
            value={l.motion || "none"}
            list={Object.keys(motionChoices) as (keyof typeof motionChoices)[]}
            onChange={(motion) => patch({ motion })}
          />
          {required(l.id) && <p>This field stays editable for customers.</p>}
        </>
      )}
    </>
  );
}
