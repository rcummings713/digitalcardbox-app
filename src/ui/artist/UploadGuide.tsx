import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { fontFamily, fontGroups, type StudioFont } from "../../modules/design/fonts";
import "./uploadGuide.css";

// Keep the sample and the importer on the same named, locally hosted typefaces.
export function ImportFontOptions() {
  return fontGroups.map((group) => (
    <optgroup key={group.label} label={group.label}>
      {group.fonts
        .filter(([key]) => !["serif", "sans", "script"].includes(key))
        .map(([key, name]) => (
          <option key={key} value={key}>
            {name}
          </option>
        ))}
    </optgroup>
  ));
}

function Stills() {
  const [details, setDetails] = useState(true);
  return (
    <>
      <h3>Start with a clean background</h3>
      <p>
        Choose a portrait <strong>5:7</strong> canvas. We recommend 1500 × 2100 px. Import one PNG, JPEG or
        still WebP up to 15 MB. Export directly from your layered design. PNG keeps fine lettering and flat
        colors sharp. Studio keeps up to 2,400 pixels on the longest side.
      </p>
      <div className="dg-columns">
        <div>
          <h4>Keep the artwork intact</h4>
          <p>
            Leave patterns, borders and permanent lettering in place. Hide the names, dates and photos customers
            will change. Export a clean copy and keep a finished example for comparison.
          </p>
          <h4>Build the editable version</h4>
          <p>
            In <strong>Import template</strong>, choose the clean file. Discard boxes around decorations. Select{" "}
            <strong>Keep background fixed for customers</strong>, then <strong>Create draft</strong> after
            review. Add wording with <strong>Text</strong> and separate pictures with <strong>Upload</strong>.
          </p>
        </div>
        <figure>
          <div className="dg-paper">
            <span>Save the Date</span>
            {details && (
              <>
                <b>Riley &amp; Sam</b>
                <small>JUNE 16, 2028</small>
              </>
            )}
          </div>
          <figcaption>
            <label>
              <input type="checkbox" checked={details} onChange={(e) => setDetails(e.target.checked)} /> Show
              editable details
            </label>
            <span aria-live="polite">{details ? "Finished example" : "Clean background to upload"}</span>
          </figcaption>
        </figure>
      </div>
      <h4>Already have a finished image?</h4>
      <p>
        Import it and mark the editable areas. See <strong>Text &amp; photos</strong> for the steps. For a
        patterned background, select <strong>Use clean artwork behind the items</strong> and supply a matching
        still without those items.
      </p>
      <p className="dg-note">
        Keep layered originals for revisions. Export artwork from Canva, Photoshop, Illustrator or Figma before
        importing. Studio can’t open their project files directly.
      </p>
    </>
  );
}

function Animation() {
  return (
    <>
      <h3>Plan the reveal</h3>
      <p>
        Choose <strong>Import template</strong> for an MP4 or GIF up to 50 MB and 30 seconds. We recommend a
        portrait 5:7 H.264 MP4 at 1080 × 1512 px or larger, about 6 to 12 seconds long. Choose the original
        MP4 when you also have a smaller GIF. Check the poster and playback sizes in Review the design.
      </p>
      <h4>Export a clean animation</h4>
      <p>
        Keep the decorations but remove personalized words and photos from every frame. Leave space for them in
        a fixed position once the design opens. After importing, use <strong>Text</strong> and{" "}
        <strong>Upload</strong> in the draft to add the editable items.
      </p>
      <div className="dg-note">
        <strong>Example · 10-second envelope opening</strong>
        <ol>
          <li>0 to 3 seconds · The envelope opens.</li>
          <li>At 3 seconds · The card settles. Reveal the editable fields.</li>
          <li>8 to 10 seconds · Hold the finished layout for the still preview.</li>
        </ol>
      </div>
      <h4>Set the timing</h4>
      <p>
        Use <strong>Inspect frame</strong>. Set the reveal slider to zero for one scene, or just before
        personalized content appears. The same boxes apply to every frame after the reveal.
      </p>
      <p>
        If names also appear on the cover, mark the details text first. Choose{" "}
        <strong>Show opening cover</strong> and <strong>Repeat on cover</strong>, select the field and draw
        around the cover names.
      </p>
      <h4>One envelope and one card?</h4>
      <p>
        For a greeting card, select <strong>This animation opens its own envelope</strong>. Studio skips the
        extra opening and empty pages. Leave unused faces blank.
      </p>
      <p className="dg-note">
        Studio plays the animation once without sound, sampling up to 16 frames per second and 200 frames total.
        Playback keeps up to 1,200 pixels on the longest side. Longer clips have fewer frames per second.
        Hold the final layout still for the last 20% so the poster used for editing, print and reduced motion
        shows the complete design.
      </p>
    </>
  );
}

function Personalization() {
  const [sample, setSample] = useState("Riley & Sam");
  const [font, setFont] = useState<StudioFont>("playfair-display");
  const [ink, setInk] = useState("#753d46");
  return (
    <>
      <h3>Choose what customers can change</h3>
      <p>
        For a finished design, open <strong>Mark areas</strong>. Choose <strong>Text</strong> or{" "}
        <strong>Photo</strong> and drag around one complete item. Use <strong>Discard box</strong> to keep the
        original artwork. <strong>Erase</strong> removes the item without making a layer.
      </p>
      <h4>Check the lettering</h4>
      <p>
        Studio estimates fonts from the picture. Correct the words, <strong>Typeface</strong>,{" "}
        <strong>Alignment</strong> and <strong>Ink</strong>. Match size, weight, tracking and line height in the
        draft. For stationery, assign the event title, date and place, and message to the right fields.
      </p>
      <fieldset>
        <legend>Try a typeface</legend>
        <div className="dg-fields">
          <label>
            Sample text
            <input maxLength={60} value={sample} onChange={(e) => setSample(e.target.value)} />
          </label>
          <label>
            Sample font
            <select value={font} onChange={(e) => setFont(e.target.value as StudioFont)}>
              <ImportFontOptions />
            </select>
          </label>
          <label>
            Color
            <input type="color" value={ink} onChange={(e) => setInk(e.target.value)} />
          </label>
        </div>
        <div className="dg-example" style={{ fontFamily: fontFamily(font), color: ink }}>
          {sample || "Aa"}
        </div>
        <small>{ink.toUpperCase()} · Preview only. Your design stays unchanged.</small>
      </fieldset>
      <h4>Separate each replaceable photo</h4>
      <p>
        A fixed background allows up to four customer photos. Each imported photo must cover at least 10% of the
        page width and height. Keep overlapping frames as separate transparent PNGs.
      </p>
      <p>
        For photos added with <strong>Upload</strong> in the editor, select the unlocked image and check{" "}
        <strong>Customers can edit or delete this photo</strong>. The layer lock controls your own editing.
      </p>
    </>
  );
}

function Review() {
  return (
    <>
      <h3>Check the design before submitting</h3>
      <h4>1. Confirm the collection and pages</h4>
      <p>
        Choose <strong>Greeting cards</strong> for a personal greeting. Studio puts the import on the front. Add
        inside and back artwork in the editor if needed.
      </p>
      <p>
        <strong>Save the dates</strong> announce a date, often with “Invitation to follow.”{" "}
        <strong>Invitations</strong> ask guests to attend or RSVP. Both use a single face. Check the suggested
        collection even if the filename looks right.
      </p>
      <h4>2. Look behind the editable areas</h4>
      <p>
        Use <strong>Check background</strong> to spot leftover letters, broken patterns or photo edges. Inspect
        the opening, middle and end of a movie. Only keep the original print and motion if every field matches
        and all original content may be public.
      </p>
      <h4>3. Test personalization in the draft</h4>
      <p>
        Try a longer name and remove a photo. In <strong>Proof</strong>, compare each face and the envelope at
        320, 390 and 600 px with your finished example. Check wrapping, contrast, crops and timing. Undo test
        changes before saving.
      </p>
      <h4>4. Confirm credit and rights</h4>
      <p>
        Complete <strong>Listing</strong> with the artist credit, source and permissions for commercial use,
        edits, retention and export. Confirm the entire photo can be public, including cropped areas. Save your
        draft and choose <strong>Submit for review</strong>.
      </p>
    </>
  );
}

const topics = { "Still designs": Stills, Animation, "Text & photos": Personalization, "Final checks": Review };
type Topic = keyof typeof topics;

export function UploadGuide({
  initial = "Still designs",
  startImport,
}: {
  initial?: Topic;
  startImport?: () => void;
}) {
  const [host, setHost] = useState<HTMLDialogElement | null>(null);
  const [topic, setTopic] = useState<Topic>(initial);
  const dialog = useRef<HTMLDialogElement>(null);
  const Content = topics[topic];
  useEffect(() => {
    if (host) dialog.current?.showModal();
  }, [host]);

  return (
    <>
      <button
        type="button"
        aria-haspopup="dialog"
        className="dg-launch"
        onKeyDown={(e) => {
          // Space activates this button even when the workbench uses it for panning.
          if (e.key === " ") e.stopPropagation();
        }}
        onClick={(e) => {
          setTopic(initial);
          setHost(e.currentTarget.closest("dialog"));
        }}
      >
        <svg
          aria-hidden="true"
          width="17"
          height="17"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.8"
          strokeLinejoin="round"
        >
          <path d="M12 6Q8 3 2 5v15q6-2 10 1 4-3 10-1V5Q16 3 12 6v15" />
        </svg>
        Upload guide
      </button>
      {host &&
        createPortal(
          <dialog
            className="ds-guide"
            ref={dialog}
            aria-labelledby="dg-title"
            onClose={() => setHost(null)}
            onCancel={(e) => e.stopPropagation()}
            onKeyDown={(e) => {
              // Keep the workbench's window shortcuts away from the sample and the underlying draft.
              e.stopPropagation();
              if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "s") e.preventDefault();
            }}
          >
            <div className="dg-head">
              <h2 id="dg-title">Template upload guide</h2>
              <button type="button" aria-label="Close upload guide" onClick={() => dialog.current?.close()}>
                ×
              </button>
            </div>
            <div className="dg-topics" role="group" aria-label="Guide topics">
              {(Object.keys(topics) as Topic[]).map((name) => (
                <button type="button" key={name} aria-pressed={name === topic} onClick={() => setTopic(name)}>
                  {name}
                </button>
              ))}
            </div>
            <div className="dg-content" key={topic} tabIndex={0} role="region" aria-label={topic}>
              <Content />
              {startImport && (
                <button
                  type="button"
                  className="dg-start"
                  onClick={() => {
                    dialog.current?.close();
                    startImport();
                  }}
                >
                  Start import
                </button>
              )}
            </div>
          </dialog>,
          host,
        )}
    </>
  );
}
