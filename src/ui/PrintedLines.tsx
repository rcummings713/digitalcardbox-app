import { useLayoutEffect, useRef, type CSSProperties } from "react";
import type { DesignBlock, LineStyle } from "../modules/design/contracts";
import { fontFamily } from "../modules/design/fonts";

function appearance(line?: LineStyle): CSSProperties {
  if (!line) return {};
  return {
    fontFamily: line.font && fontFamily(line.font),
    fontWeight: line.bold === undefined ? undefined : line.bold ? 700 : 400,
    fontStyle: line.italic === undefined ? undefined : line.italic ? "italic" : "normal",
    textTransform: line.uppercase === undefined ? undefined : line.uppercase ? "uppercase" : "none",
    letterSpacing: line.tracking === undefined ? undefined : line.tracking + "em",
    fontSize: line.scale && line.scale + "em",
    color: line.color,
  };
}

function rows(text: string) {
  return text.split("\n").map((line, i, all) => (i === all.length - 1 ? line : line + "\n"));
}
export function printedLines(block: DesignBlock, text: string) {
  return block.lineStyles
    ? rows(text).map((row, i) => (
        <span key={i} style={appearance(block.lineStyles?.[i])}>
          {row}
        </span>
      ))
    : text;
}

// Browsers represent pasted breaks as BR elements or separate paragraphs.
// Read only text and breaks, even if the browser supplied styled HTML.
function plainText(node: Node): string {
  if (node.nodeType === Node.TEXT_NODE) return node.textContent ?? "";
  if (node.nodeName === "BR") return "\n";
  // An empty block has a placeholder break. The block boundary already
  // supplies its newline, including when the last character is deleted.
  if ((node.nodeName === "DIV" || node.nodeName === "P") && node.childNodes.length === 1 &&
      node.firstChild?.nodeName === "BR") return "";
  return Array.from(
    node.childNodes,
    (child, i) => (i && (child.nodeName === "DIV" || child.nodeName === "P") ? "\n" : "") + plainText(child),
  ).join("");
}

// Preserve one plain text value for the event binding and undo history. A
// textarea cannot show a date and an address in different typefaces.
export function PrintedLinesInput({
  block,
  style,
  label,
  start,
  limit,
  change,
  cancel,
  finish,
}: {
  block: DesignBlock;
  style: CSSProperties;
  label: string;
  start: number;
  limit: number;
  change: (text: string) => void;
  cancel: () => void;
  finish: () => void;
}) {
  const input = useRef<HTMLDivElement>(null);
  const composing = useRef(false);
  const cursor = useRef(start);
  function paint(field: HTMLElement, text: string) {
    const parts = rows(text);
    if (
      field.childNodes.length === parts.length &&
      parts.every(
        (part, i) =>
          field.children[i]?.tagName === "SPAN" &&
          field.children[i].textContent === part &&
          !field.children[i].childElementCount,
      )
    )
      return;
    let offset = cursor.current;
    const spans = parts.map((row, i) => {
      const span = document.createElement("span");
      span.append(document.createTextNode(row));
      for (const [key, value] of Object.entries(appearance(block.lineStyles?.[i]))) {
        if (value !== undefined) Object.assign(span.style, { [key]: value });
      }
      return span;
    });
    field.replaceChildren(...spans);
    for (const [i, span] of spans.entries()) {
      if (offset < parts[i].length || i === spans.length - 1) {
        window.getSelection()?.collapse(span.firstChild, Math.min(offset, parts[i].length));
        break;
      }
      offset -= parts[i].length;
    }
  }
  useLayoutEffect(() => {
    const field = input.current!;
    field.focus({ preventScroll: true });
    if (!composing.current) paint(field, block.text);
  }, [block.text]);
  function update(field: HTMLElement) {
    const selection = window.getSelection();
    if (selection?.focusNode && field.contains(selection.focusNode)) {
      const range = document.createRange();
      range.selectNodeContents(field);
      range.setEnd(selection.focusNode, selection.focusOffset);
      cursor.current = range.toString().length;
    }
    // innerText includes CSS capitalization. Plaintext-only editing preserves
    // typed case and explicit newlines in the text nodes.
    const text = plainText(field).slice(0, limit);
    paint(field, text);
    if (text !== block.text) change(text);
  }
  return (
    <div
      ref={input}
      contentEditable="plaintext-only"
      role="textbox"
      aria-multiline="true"
      data-layer-id={block.id}
      data-custom-ink={block.color ? "" : undefined}
      aria-label={label}
      className="design-text-layer design-inline-input"
      style={style}
      onCompositionStart={() => {
        composing.current = true;
      }}
      onCompositionEnd={(e) => {
        composing.current = false;
        update(e.currentTarget);
      }}
      onInput={(e) => {
        if (!composing.current) update(e.currentTarget);
      }}
      onBlur={finish}
      onKeyDown={(e) => {
        if (e.key === "Escape") {
          e.preventDefault();
          cancel();
        }
        if ((e.metaKey || e.ctrlKey) && e.key === "Enter") {
          e.preventDefault();
          e.currentTarget.blur();
        }
      }}
    />
  );
}
