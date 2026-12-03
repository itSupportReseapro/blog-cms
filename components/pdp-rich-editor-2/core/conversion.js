import { normalizeDoc, normalizeMarks, isInlineEquation, inlineContentToPlainText, equationFormattingAttributes } from "./core";
import { createId } from "../table/createTable";
import { buildTableGrid } from "../table/tableGrid";
import { astToMathMLHTML, equationAstForDisplay } from "../math/renderMathML";

const PARAGRAPH_LAYOUT_ATTRIBUTES = [
  { key: "paragraphIndentLeftMm", dataAttribute: "data-paragraph-indent-left-mm", cssProperty: "margin-left", unit: "mm" },
  { key: "paragraphIndentRightMm", dataAttribute: "data-paragraph-indent-right-mm", cssProperty: "margin-right", unit: "mm" },
  { key: "paragraphFirstLineIndentMm", dataAttribute: "data-paragraph-first-line-indent-mm", cssProperty: "text-indent", unit: "mm" },
  { key: "paragraphSpacingBeforePt", dataAttribute: "data-paragraph-spacing-before-pt", cssProperty: "margin-top", unit: "pt" },
  { key: "paragraphSpacingAfterPt", dataAttribute: "data-paragraph-spacing-after-pt", cssProperty: "margin-bottom", unit: "pt" },
];

/** ---------- HTML ESCAPING ---------- */

export function escapeHtml(s) {
  return String(s)
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#039;");
}

export function escapeAttr(s) {
  return escapeHtml(String(s));
}

function appendixHeading(block) {
  if (block?.type !== "h" && block?.type !== "p") return false;
  const text = inlineContentToPlainText(block.content).trim();
  if (/^appendix\s+[a-z]\.\d+(?:\.\d+)*(?:\s|$)/i.test(text)) return false;
  return /^appendix(?:\s+[a-z]\b)?(?:\s*[:.\-–—]\s*.*|\s+.+)?$/i.test(text);
}

function appendixLetter(index) {
  let value = index + 1;
  let label = "";
  while (value > 0) {
    value -= 1;
    label = String.fromCharCode(65 + (value % 26)) + label;
    value = Math.floor(value / 26);
  }
  return label;
}

export function normalizeHexColor(c) {
  const s = String(c || "").trim();
  
  // Log if this looks like it's processing a style color
  if (s.includes('ff') || s.includes('255')) {
    console.log("[normalizeHexColor] Input:", s);
  }
  
  if (/^#[0-9a-fA-F]{6}$/.test(s)) {
    const result = s.toLowerCase();
    if (s.includes('ff')) console.log("[normalizeHexColor] Matched hex6, returning:", result);
    return result;
  }
  if (/^#[0-9a-fA-F]{3}$/.test(s)) {
    const r = s[1], g = s[2], b = s[3];
    const result = `#${r}${r}${g}${g}${b}${b}`.toLowerCase();
    if (s.includes('f')) console.log("[normalizeHexColor] Matched hex3, returning:", result);
    return result;
  }

  const rgb = s.match(/^rgba?\((\d+)\s*,\s*(\d+)\s*,\s*(\d+)(?:\s*,\s*[\d.]+)?\)$/i);
  if (rgb) {
    const toHex = (n) => Number(n).toString(16).padStart(2, "0");
    const result = `#${toHex(rgb[1])}${toHex(rgb[2])}${toHex(rgb[3])}`.toLowerCase();
    if (s.includes('255')) console.log("[normalizeHexColor] Matched RGB, returning:", result);
    return result;
  }

  const named = {
    black: "#111827",
    red: "#ef4444",
    orange: "#f59e0b",
    green: "#22c55e",
    blue: "#3b82f6",
    purple: "#a855f7",
    white: "#ffffff",
  };

  return named[s.toLowerCase()] || "";
}

export function normalizeFontSize(size) {
  const s = String(size || "").trim().toLowerCase();
  if (!s) return "";
  if (/^\d+(?:\.\d+)?px$/.test(s)) return s;
  if (/^\d+(?:\.\d+)?$/.test(s)) return `${Math.round(Number(s))}px`;

  const pt = s.match(/^(\d+(?:\.\d+)?)pt$/);
  if (pt) return `${Math.round(Number(pt[1]) * 96 / 72)}px`;

  return "";
}

function hexToRgb(hex) {
  const normalized = normalizeHexColor(hex);
  if (!normalized) return null;
  return {
    r: parseInt(normalized.slice(1, 3), 16),
    g: parseInt(normalized.slice(3, 5), 16),
    b: parseInt(normalized.slice(5, 7), 16),
  };
}

function mixHex(base, other, ratio = 0.5) {
  const a = hexToRgb(base);
  const b = hexToRgb(other);
  if (!a || !b) return normalizeHexColor(base) || normalizeHexColor(other) || "";
  const t = Math.max(0, Math.min(1, ratio));
  const toHex = (n) => Math.round(n).toString(16).padStart(2, "0");
  return `#${toHex(a.r * (1 - t) + b.r * t)}${toHex(a.g * (1 - t) + b.g * t)}${toHex(a.b * (1 - t) + b.b * t)}`;
}

function pickReadableTextColor(bg) {
  const rgb = hexToRgb(bg);
  if (!rgb) return "#1e3a8a";
  const luminance = (0.299 * rgb.r + 0.587 * rgb.g + 0.114 * rgb.b) / 255;
  return luminance > 0.72 ? "#1e293b" : "#ffffff";
}

export function getTableHeaderPresentation(headerColor, theme = "blue") {
  const safeHeaderColor = normalizeHexColor(headerColor) || "#dbeafe";
  const safeTheme = theme === "plain" ? "plain" : "blue";
  const background = safeTheme === "plain"
    ? mixHex(safeHeaderColor, "#ffffff", 0.42)
    : mixHex(safeHeaderColor, "#ffffff", 0.14);
  return {
    headerColor: safeHeaderColor,
    background,
    textColor: pickReadableTextColor(background),
  };
}

/** ---------- MARKS WRAPPING ---------- */

export function marksWrap(html, marks) {
  const link = marks.find((m) => m.type === "a" && m.href);
  const citation = link?.href?.startsWith("pdp-citation:") ? link.href : "";
  const color = marks.find((m) => m.type === "color" && m.value);
  const background = marks.find((m) => m.type === "background" && m.value);
  const fontSize = marks.find((m) => m.type === "fontSize" && m.value);
  const fontFamily = marks.find((m) => m.type === "fontFamily" && m.value);
  const textCase = marks.find((m) => m.type === "textCase" && m.value);
  const others = marks.filter((m) => m.type !== "a" && m.type !== "color" && m.type !== "background" && m.type !== "fontSize" && m.type !== "fontFamily" && m.type !== "textCase");

  let out = html;

  for (const m of others) {
    if (m.type === "b") out = `<strong>${out}</strong>`;
    if (m.type === "i") out = `<em>${out}</em>`;
    if (m.type === "u") out = `<u>${out}</u>`;
    if (m.type === "s") out = `<s>${out}</s>`;
    if (m.type === "sup") out = `<sup>${out}</sup>`;
    if (m.type === "sub") out = `<sub>${out}</sub>`;
  }

  const inlineStyles = [];
  if (color?.value) inlineStyles.push(`color:${escapeAttr(color.value)}${color.articleOverride ? "!important" : ""}`);
  if (background?.value) inlineStyles.push(`background-color:${escapeAttr(background.value)}`);
  if (fontSize?.value) inlineStyles.push(`font-size:${escapeAttr(fontSize.value)}${fontSize.articleOverride ? "!important" : ""}`);
  if (fontFamily?.value) inlineStyles.push(`font-family:${escapeAttr(fontFamily.value)}${fontFamily.articleOverride ? "!important" : ""}`);
  const overrideAttrs = [
    color?.articleOverride ? 'data-article-color="true"' : "",
    fontSize?.articleOverride ? 'data-article-font-size="true"' : "",
    fontFamily?.articleOverride ? 'data-article-font-family="true"' : "",
  ].filter(Boolean).join(" ");
  if (inlineStyles.length) out = `<span ${overrideAttrs} style="${inlineStyles.join(";")};">${out}</span>`;
  if (textCase?.value) out = `<span data-article-text-case="${escapeAttr(textCase.value)}">${out}</span>`;
  if (citation) {
    out = `<span data-pdp-citation="${escapeAttr(citation)}">${out}</span>`;
  } else if (link?.href) {
    out = `<a href="${escapeAttr(link.href)}" target="_blank" rel="noopener noreferrer">${out}</a>`;
  }
  return out;
}

/** ---------- DOC TO EDITABLE HTML ---------- */

export function docToEditableHTML(doc) {
  const d = normalizeDoc(doc);
  const INLINE_CARET_GUARD = "\uFEFF";
  const lockedMetadataRoles = new Set([
    "article-type",
    "article-title",
    "article-subtitle",
    "authors",
    "affiliations",
    "correspondence",
    "copyright-notice",
    "article-history",
    "article-history-label",
    "jel-classification-label",
    "jel-classification",
    "doi",
    "abstract-label",
    "abstract",
    "keywords-label",
    "keywords",
  ]);
  const metadataAttrs = (block) => [
    block.id ? `data-node-id="${escapeAttr(block.id)}"` : "",
    block.semanticRole ? `data-semantic-role="${escapeAttr(block.semanticRole)}"` : "",
    lockedMetadataRoles.has(String(block.semanticRole || "")) ? 'contenteditable="false"' : "",
    ["column", "full"].includes(block.placement) ? `data-placement="${block.placement}"` : "",
    block.manualPlacement === true ? 'data-manual-placement="true"' : "",
    block.attrs?.articleAlignmentOverride === true ? 'data-article-alignment="true"' : "",
    block.attrs?.articleIndentOverride === true ? 'data-article-indent="true"' : "",
    ["indent", "none"].includes(block.attrs?.firstLineIndent) ? `data-first-line-indent="${block.attrs.firstLineIndent}"` : "",
    block.attrs?.paragraphLayoutOverride === true ? 'data-paragraph-layout="true"' : "",
    ...PARAGRAPH_LAYOUT_ATTRIBUTES.map(({ key, dataAttribute }) => Number.isFinite(block.attrs?.[key])
      ? `${dataAttribute}="${escapeAttr(block.attrs[key])}"`
      : ""),
    ["page", "column"].includes(block.attrs?.breakBefore) ? `data-break-before="${block.attrs.breakBefore}"` : "",
  ].filter(Boolean).join(" ");
  const paragraphLayoutStyle = (block) => PARAGRAPH_LAYOUT_ATTRIBUTES
    .filter(({ key }) => block.attrs?.paragraphLayoutOverride === true && Number.isFinite(block.attrs[key]))
    .map(({ key, cssProperty, unit }) => `${cssProperty}:${block.attrs[key]}${unit}!important;`)
    .join("");

  const renderRunText = (text) => {
    const value = String(text ?? "");
    if (value === "") return "\u200B";

    return value
      .split("\n")
      .map((part) => {
        if (part === "") return "\u200B";
        const escaped = escapeHtml(part);
        return escaped.replace(/(^ +| +$)/g, (spaces) => spaces.length > 1 ? spaces.replaceAll(" ", "&nbsp;") : spaces);
      })
      .join("<br/>");
  };
  const renderJelClassification = (content) => {
    const text = inlineContentToPlainText(content).replace(/\u00a0/g, " ").trim();
    const label = /^JEL\s+Classification\s*:?\s*/i.exec(text);
    if (!label) return null;
    const values = text.slice(label[0].length).replace(/\s+/g, " ").trim().replace(/,\s*/g, "; ");
    if (!values) return "";
    return `<span data-jel-classification-label>JEL CLASSIFICATION</span>${values ? `<br/><span data-jel-classification-values>${escapeHtml(values)}</span>` : ""}`;
  };

  const withSuperscriptAffiliationMarker = (runs) => {
    const normalized = [];
    let atLineStart = true;
    for (const run of runs || []) {
      if (isInlineEquation(run) || typeof run.text !== "string") {
        normalized.push(run);
        atLineStart = false;
        continue;
      }

      const regularMarks = (Array.isArray(run.marks) ? run.marks : []).filter((mark) => mark.type !== "sup");
      const lines = run.text.split(/(\n)/);
      for (const line of lines) {
        if (line === "\n") {
          normalized.push({ ...run, text: line, marks: regularMarks });
          atLineStart = true;
          continue;
        }
        if (!line) continue;

        const match = atLineStart
          ? line.match(/^([ \t\u00a0]*)(\d+(?:[ \t\u00a0]*[,;][ \t\u00a0]*\d+)*)([.)]?)(?=[ \t\u00a0]|$)/)
          : null;
        if (match) {
          if (match[1]) normalized.push({ ...run, text: match[1], marks: regularMarks });
          normalized.push({ ...run, text: match[2], marks: [...regularMarks, { type: "sup" }] });
          const remainder = `${match[3] === "." ? "" : match[3]}${line.slice(match[0].length)}`;
          if (remainder) normalized.push({ ...run, text: remainder, marks: regularMarks });
          atLineStart = false;
        } else {
          normalized.push({ ...run, text: line, marks: regularMarks });
          if (line.trim()) atLineStart = false;
        }
      }
    }
    return normalized;
  };

  const inlineRuns = (runs) =>
    (runs || [])
      .map((node) => {
        if (isInlineEquation(node)) {
          const display = node.display === "block" ? "block" : "inline";
          const astJson = encodeURIComponent(
            JSON.stringify(
              node.ast || {
                type: "row",
                children: [],
              }
            )
          );

          const mathHTML = astToMathMLHTML(equationAstForDisplay(node.source, node.ast));

          return (
            `${INLINE_CARET_GUARD}` +
            `<span ` +
              `class="re-equation-block re-equation-block--${display}" ` +
              `data-re-node="equation" ` +
              `data-id="${escapeAttr(node.id || "")}" ` +
              `data-display="${display}" ` +
              `data-source="${escapeAttr(node.source || "")}" ` +
              `data-equation="${astJson}" ` +
              `${equationFormattingAttributes(node)} ` +
              `contenteditable="false">` +
                `<math ` +
                  `xmlns="http://www.w3.org/1998/Math/MathML" ` +
                  `display="${display}">` +
                  `${mathHTML}` +
                `</math>` +
            `</span>` +
            `${INLINE_CARET_GUARD}`
          );
        }

        const text = renderRunText(node.text);
        const marks = Array.isArray(node.marks)
          ? node.marks
          : [];

        return marksWrap(text, marks);
      })
      .join("");

  const blocks = [];
  const visualCaptions = new Map();
  const captionParagraphIndexes = new Set();
  let figureNumber = 0;
  let tableNumber = 0;
  let appendixNumber = -1;
  let currentAppendixLetter = null;
  let currentAppendixLevel = 1;
  let appendixFigureNumber = 0;
  let appendixTableNumber = 0;
  const captionFromParagraph = (block, label, number) => {
    if (block?.type !== "p") return null;
    const text = (block.content || []).map((run) => String(run.text || "")).join("").trim();
    const numberPattern = `(?:${number}|[A-Z]\\d+|[A-Z]\\.\\d+(?:\\.\\d+)*)`;
    const match = text.match(new RegExp(`^${label}\\s+\\(?${numberPattern}\\)?\\s*[:.]\\s*(.+)$`, "i"));
    return match ? match[1].trim() : null;
  };
  const cleanCaption = (value, label) => {
    const text = String(value || "").trim();
    if (!text || new RegExp(`^${label}\\s+caption$`, "i").test(text)) return "";
    return text.replace(new RegExp(`^${label}\\s+\\(?(?:[A-Z]\\d+|[A-Z]\\.\\d+(?:\\.\\d+)*|\\d+)\\)?\\s*[:.]\\s*`, "i"), "").trim();
  };
  d.content.forEach((block, index) => {
    if (appendixHeading(block)) {
      appendixNumber += 1;
      currentAppendixLetter = appendixLetter(appendixNumber);
      currentAppendixLevel = block.type === "h" ? Number(block.level) || 1 : 1;
      appendixFigureNumber = 0;
      appendixTableNumber = 0;
      return;
    }

    if (["references", "references-label", "reference-source", "reference-source-label", "formatted-references-label", "formatted-reference-entry"].includes(block.semanticRole || "")) {
      currentAppendixLetter = null;
      return;
    }

    if (currentAppendixLetter && block.type === "h" && (Number(block.level) || 1) <= currentAppendixLevel) {
      currentAppendixLetter = null;
    }
    if (block.type !== "image" && block.type !== "table") return;
    const label = block.type === "image" ? "Figure" : "Table";
    let number;
    if (block.type === "image") {
      figureNumber += 1;
      number = currentAppendixLetter
        ? `${currentAppendixLetter}${++appendixFigureNumber}`
        : figureNumber;
    } else {
      tableNumber += 1;
      number = currentAppendixLetter
        ? `${currentAppendixLetter}${++appendixTableNumber}`
        : tableNumber;
    }
    const storedCaptionContent = block.type === "image"
      ? block.captionContent
      : block.attrs?.captionContent;
    const savedCaption = block.type === "image"
      ? block.caption || (Array.isArray(storedCaptionContent) ? inlineContentToPlainText(storedCaptionContent) : "")
      : block.attrs?.caption || block.caption || (Array.isArray(storedCaptionContent) ? inlineContentToPlainText(storedCaptionContent) : "");
    let caption = cleanCaption(savedCaption, label);
    let captionContent = storedCaptionContent;
    if (Array.isArray(captionContent)) {
      const contentCaption = cleanCaption(inlineContentToPlainText(captionContent), label);
      if (contentCaption !== caption) captionContent = null;
    } else {
      captionContent = null;
    }
    for (const captionIndex of [index - 1, index + 1]) {
      if (captionParagraphIndexes.has(captionIndex)) continue;
      const paragraphCaption = captionFromParagraph(d.content[captionIndex], label, number);
      if (paragraphCaption !== null) {
        captionParagraphIndexes.add(captionIndex);
        caption = cleanCaption(paragraphCaption, label);
        captionContent = null;
        break;
      }
    }
    visualCaptions.set(index, { number, caption, captionContent });
  });
  let i = 0;

  while (i < d.content.length) {
    const b = d.content[i];

    if (captionParagraphIndexes.has(i)) {
      i++;
      continue;
    }

    if (b.type === "image") {
      const visualCaption = visualCaptions.get(i);
      const align = ["left", "center", "right"].includes(b.align) ? b.align : "center";
      const width = Math.min(1600, Math.max(80, Number(b.width) || 780));
      const rotation = Number.isFinite(Number(b.rotation)) ? Number(b.rotation) : 0;
      const wrap = b.wrap || "break-text";
      const rotationStyle = rotation ? `transform:rotate(${rotation}deg);transform-origin:center center;` : "";
      const floatingPosition = b.floatingPosition;
      const hasFloatingPosition = floatingPosition
        && Number.isFinite(Number(floatingPosition.x))
        && Number.isFinite(Number(floatingPosition.y));
      const floatingPositionAttrs = hasFloatingPosition
        ? `data-floating-position="true" data-floating-x="${Number(floatingPosition.x)}" data-floating-y="${Number(floatingPosition.y)}"`
        : "";
      const floatSide = /^(square|tight|through)-(left|right)$/.exec(wrap)?.[2];
      const floatingPositionStyle = hasFloatingPosition && floatSide
        ? `float:${floatSide};clear:none;margin-top:${Number(floatingPosition.y)}px;margin-right:${floatSide === "right" ? `${Number(floatingPosition.x)}px` : "16px"};margin-bottom:10px;margin-left:${floatSide === "left" ? `${Number(floatingPosition.x)}px` : "16px"};`
        : hasFloatingPosition && wrap === "break-text"
          ? `margin-top:${Number(floatingPosition.y)}px;transform:translate(${Number(floatingPosition.x)}px,0px);`
        : hasFloatingPosition
          ? `transform:translate(${Number(floatingPosition.x)}px,${Number(floatingPosition.y)}px);`
          : "";
      const captionContent = visualCaption.captionContent
        ? inlineRuns(visualCaption.captionContent)
        : escapeHtml(visualCaption.caption);
      const renderedCaption = captionContent || "\u200B";

      blocks.push(
        `<figure class="re-image-block" data-re-node="image" data-id="${escapeAttr(
          b.id
        )}" ${metadataAttrs(b)} data-src="${escapeAttr(b.src)}" data-alt="${escapeAttr(
          b.alt || ""
        )}" data-caption="${escapeAttr(visualCaption.caption)}" data-width="${width}" data-rotation="${rotation}" data-align="${align}" data-wrap="${escapeAttr(
          wrap
        )}" ${floatingPositionAttrs} style="--re-image-width:${width}px;${floatingPositionStyle}" contenteditable="false"><div class="re-image-media re-image-media--${align}"><img src="${escapeAttr(
          b.src
        )}" alt="${escapeAttr(
          b.alt || ""
        )}" width="${width}" style="width:${width}px;max-width:100%;height:auto;margin:0;${rotationStyle}" draggable="false"/></div><figcaption><strong>Figure ${visualCaption.number}.</strong> <span data-visual-caption-content contenteditable="false">${renderedCaption}</span></figcaption></figure>`
      );

      i++;
      continue;
    }

    if (b.type === "equation") {
      const display = b.display === "block" ? "block" : "inline";
      const astJson = encodeURIComponent(JSON.stringify(b.ast || { type: "row", children: [] }));
      const mathHTML = astToMathMLHTML(equationAstForDisplay(b.source || b.latex, b.ast));

      blocks.push(
        `<span class="re-equation-block re-equation-block--${display}" data-re-node="equation" data-id="${escapeAttr(
          b.id
        )}" data-display="${display}" data-source="${escapeAttr(
          b.source || ""
        )}" data-equation="${astJson}" ${equationFormattingAttributes(b)} contenteditable="false"><math xmlns="http://www.w3.org/1998/Math/MathML" display="${display}">${mathHTML}</math></span>`
      );

      i++;
      continue;
    }

    if (b.type === "table") {
      const visualCaption = visualCaptions.get(i);
      const captionContent = visualCaption.captionContent
        ? inlineRuns(visualCaption.captionContent)
        : escapeHtml(visualCaption.caption);
      const renderedCaption = captionContent || "\u200B";
      const theme = b.attrs?.theme || (b.theme === "plain" ? "plain" : "blue");
      const alignment = b.attrs?.alignment || "left";
      const tableId = b.id || createId("table");
      const sourceRows = b.rows || [];
      const headerRows = Math.max(0, Math.min(
        sourceRows.length,
        Number.isFinite(Number(b.attrs?.headerRows))
          ? Number(b.attrs.headerRows)
          : (sourceRows[0]?.cells.some((cell) => cell.type === "tableHeader") ? 1 : 0),
      ));
      const tableGrid = buildTableGrid(b);
      const rows = (b.rows || []).map((row, rIdx) => {
        const rowId = row.id || createId("row");
        let fallbackColumn = 0;
        const cells = (row.cells || []).map((cell, cIdx) => {
          const cellId = cell.id || createId("cell");
          const inner = inlineRuns(cell.content) || "<br/>";
          const tag = rIdx < headerRows ? "th" : "td";
          const rowSpan = cell.attrs?.rowSpan || 1;
          const colSpan = cell.attrs?.colSpan || 1;
          const columnIndex = tableGrid[rIdx]?.find((slot) => slot?.isOrigin && slot.cellObj === cell)?.originColumn ?? fallbackColumn;
          fallbackColumn = columnIndex + colSpan;

          const styles = [
            cell.attrs?.width ? `width:${escapeAttr(cell.attrs.width)}` : null,
            cell.attrs?.minWidth ? `min-width:${cell.attrs.minWidth}px` : null,
            cell.attrs?.textAlign ? `text-align:${escapeAttr(cell.attrs.textAlign)}` : null,
            cell.attrs?.verticalAlign ? `vertical-align:${escapeAttr(cell.attrs.verticalAlign)}` : null,
            cell.attrs?.backgroundColor ? `background-color:${escapeAttr(cell.attrs.backgroundColor)}` : null,
          ].filter(Boolean).join(";");

          return `<${tag} contentEditable="true" data-cell-id="${escapeAttr(cellId)}" data-cell-index="${cIdx}" data-row-index="${rIdx}" data-column-index="${columnIndex}" rowspan="${rowSpan}" colspan="${colSpan}" style="${styles}">${inner}</${tag}>`;
        }).join("");
        return `<tr data-row-id="${escapeAttr(rowId)}" data-row-index="${rIdx}">${cells}</tr>`;
      });
      const thead = headerRows > 0 ? `<thead>${rows.slice(0, headerRows).join("")}</thead>` : "";
      const tbody = rows.slice(headerRows).join("");
      blocks.push(`<div class="re-table-caption" data-caption-for="${escapeAttr(tableId)}" contenteditable="false"><strong>Table ${visualCaption.number}.</strong> <span data-visual-caption-content contenteditable="false">${renderedCaption}</span></div>`);
      blocks.push(`<table class="re-content-table" data-table-id="${escapeAttr(tableId)}" data-header-rows="${headerRows}" ${metadataAttrs(b)} data-theme="${theme}" data-alignment="${alignment}" data-caption="${escapeAttr(visualCaption.caption)}">${thead}<tbody>${tbody}</tbody></table>`);
      i++;
      continue;
    }

    if (b.type === "li") {
      const listType = b.list === "ol" ? "ol" : "ul";
      const items = [];
      let j = i;

      while (
        j < d.content.length &&
        d.content[j].type === "li" &&
        (d.content[j].list === "ol" ? "ol" : "ul") === listType
      ) {
        const li = d.content[j];
        const align = li.align || "left";
        const indent = Number.isFinite(li.indent) ? li.indent : 0;
        const ml = li.attrs?.articleIndentOverride ? `margin-left:${indent * 24}px!important;` : indent ? `margin-left:${indent * 24}px;` : "";
        const inner = inlineRuns(li.content) || "<br/>";
        items.push(`<li ${metadataAttrs(li)} style="text-align:${align}${li.attrs?.articleAlignmentOverride ? "!important" : ""};${ml}${paragraphLayoutStyle(li)}">${inner}</li>`);
        j++;
      }

      blocks.push(`<${listType}>${items.join("")}</${listType}>`);
      i = j;
      continue;
    }

    const align = b.align || "left";
    const indent = Number.isFinite(b.indent) ? b.indent : 0;
    const ml = b.attrs?.articleIndentOverride ? `margin-left:${indent * 24}px!important;` : indent ? `margin-left:${indent * 24}px;` : "";
    const content = b.semanticRole === "affiliations"
      ? withSuperscriptAffiliationMarker(b.content)
      : b.content;
    const jelClassification = b.semanticRole === "jel-classification"
      ? renderJelClassification(b.content)
      : null;
    if (jelClassification === "") {
      i++;
      continue;
    }
    const inner = jelClassification ?? inlineRuns(content) ?? "<br/>";

    if (b.type === "h") {
      const lvl = [1, 2, 3].includes(b.level) ? b.level : 2;
      blocks.push(`<h${lvl} ${metadataAttrs(b)} style="text-align:${align}${b.attrs?.articleAlignmentOverride ? "!important" : ""};${ml}${paragraphLayoutStyle(b)}">${inner}</h${lvl}>`);
    } else if (b.type === "code") {
      blocks.push(`<pre class="re-code-block">${inner}</pre>`);
    } else {
      blocks.push(`<p ${metadataAttrs(b)} style="text-align:${align}${b.attrs?.articleAlignmentOverride ? "!important" : ""};${ml}${paragraphLayoutStyle(b)}">${inner}</p>`);
    }

    i++;
  }

  return blocks.join("");
}

/** ---------- EDITABLE HTML TO DOC ---------- */

export function htmlToDoc(html) {
  const parser = new DOMParser();
  const doc = parser.parseFromString(html || "", "text/html");
  const body = doc.body;
  body.querySelectorAll("[data-re-page-break]").forEach((element) => element.remove());
  body.normalize();
  const headingRoleAllowList = new Set(["body", "article-title"]);

  const blocks = [];

  const walkInline = (node, activeMarks = []) => {
    const out = [];

    if (node.nodeType === Node.TEXT_NODE) {
      const raw = node.nodeValue || "";
      const cleaned = raw.replace(/[\u200B\uFEFF]/g, "").replaceAll("\u00A0", " ");
      out.push({
        text: cleaned,
        marks: activeMarks.length ? activeMarks.map((m) => ({ ...m })) : undefined,
      });
      return out;
    }

    if (node.nodeType !== Node.ELEMENT_NODE) return out;

    if (node.getAttribute("data-re-node") === "equation") {
      let ast = { type: "row", children: [] };
      const rawAst = node.getAttribute("data-equation");
      if (rawAst) {
        try {
          ast = JSON.parse(decodeURIComponent(rawAst));
        } catch {}
      }

      const marks = [...activeMarks];
      const color = normalizeHexColor(node.style.color);
      const size = normalizeFontSize(node.style.fontSize);
      const background = normalizeHexColor(node.style.backgroundColor);
      if (color) marks.push({ type: "color", value: color, articleOverride: true });
      if (size) marks.push({ type: "fontSize", value: size, articleOverride: true });
      if (background) marks.push({ type: "background", value: background });
      if (node.style.fontWeight === "700" || node.style.fontWeight === "bold") marks.push({ type: "b" });
      if (node.style.fontStyle === "italic") marks.push({ type: "i" });
      if (node.style.textDecoration.includes("underline")) marks.push({ type: "u" });
      if (node.style.textDecoration.includes("line-through")) marks.push({ type: "s" });
      const alignment = node.getAttribute("data-equation-align");
      out.push({
        type: "equation",
        id:
          node.getAttribute("data-id") ||
          (typeof crypto !== "undefined" && crypto.randomUUID
            ? crypto.randomUUID()
            : `eq_${Math.random().toString(36).slice(2, 9)}`),
        display: node.getAttribute("data-display") === "block" ? "block" : "inline",
        source: node.getAttribute("data-source") || "",
        ast,
        marks: normalizeMarks(marks),
        ...(["left", "center", "right", "justify"].includes(alignment) ? { attrs: { equationAlignment: alignment } } : {}),
      });

      return out;
    }

    const tag = node.tagName.toLowerCase();
    let nextMarks = activeMarks;

    const citation = node.getAttribute("data-pdp-citation");
    if (citation) nextMarks = [...nextMarks, { type: "a", href: citation }];

    const styleColor = normalizeHexColor(node.style?.color || "");
    if (styleColor) nextMarks = [...nextMarks, { type: "color", value: styleColor, ...(node.getAttribute("data-article-color") === "true" ? { articleOverride: true } : {}) }];

    const styleBackground = normalizeHexColor(node.style?.backgroundColor || "");
    if (styleBackground) nextMarks = [...nextMarks, { type: "background", value: styleBackground }];

    const styleFontSize = normalizeFontSize(node.style?.fontSize || "");
    if (styleFontSize) nextMarks = [...nextMarks, { type: "fontSize", value: styleFontSize, ...(node.getAttribute("data-article-font-size") === "true" ? { articleOverride: true } : {}) }];

    const styleFontFamily = String(node.style?.fontFamily || "").trim();
    if (styleFontFamily && styleFontFamily.length <= 120 && /^[\w\s,"'-]+$/.test(styleFontFamily)) {
      nextMarks = [...nextMarks, { type: "fontFamily", value: styleFontFamily, ...(node.getAttribute("data-article-font-family") === "true" ? { articleOverride: true } : {}) }];
    }

    const inlineTextCase = node.getAttribute("data-article-text-case");
    if (["uppercase", "lowercase", "capitalize", "proper-case"].includes(inlineTextCase)) {
      nextMarks = [...nextMarks, { type: "textCase", value: inlineTextCase, articleOverride: true }];
    }

    if (tag === "strong" || tag === "b") nextMarks = [...nextMarks, { type: "b" }];
    if (tag === "em" || tag === "i") nextMarks = [...nextMarks, { type: "i" }];
    if (tag === "u") nextMarks = [...nextMarks, { type: "u" }];
    if (tag === "s" || tag === "strike" || tag === "del") nextMarks = [...nextMarks, { type: "s" }];
    if (tag === "sup") nextMarks = [...nextMarks, { type: "sup" }];
    if (tag === "sub") nextMarks = [...nextMarks, { type: "sub" }];

    if (tag === "a") {
      const href = node.getAttribute("href") || "";
      if (href) nextMarks = [...nextMarks, { type: "a", href }];
    }

    if (tag === "br") {
      out.push({
        text: "\n",
        marks: activeMarks.length ? activeMarks.map((m) => ({ ...m })) : undefined,
      });
      return out;
    }

    for (const child of node.childNodes) out.push(...walkInline(child, nextMarks));
    return out;
  };

  const mergeRuns = (runs) => {
    const key = (marks) =>
      (marks || [])
        .map((m) =>
          m.type === "a"
            ? `a:${m.href || ""}`
            : m.type === "color"
              ? `color:${m.value || ""}`
              : m.type === "fontSize"
                ? `fontSize:${m.value || ""}`
                : m.type === "background"
                  ? `background:${m.value || ""}`
                  : m.type
        )
        .sort()
        .join("|");

    const cleaned = (runs || []).map((node) => {
      if (isInlineEquation(node)) {
        return {
          ...node,
          type: "equation",
          id: node.id,
          display: node.display === "block" ? "block" : "inline",
          source: String(node.source || ""),
          ast:
            node.ast || {
              type: "row",
              children: [],
            },
        };
      }

      return {
        text:
          typeof node.text === "string"
            ? node.text
            : "",
        marks:
          Array.isArray(node.marks) &&
          node.marks.length
            ? node.marks
            : undefined,
      };
    });

    const out = [];

    for (const node of cleaned) {
      if (isInlineEquation(node)) {
        out.push(node);
        continue;
      }

      const last = out[out.length - 1];

      if (
        last &&
        !isInlineEquation(last) &&
        key(last.marks) === key(node.marks)
      ) {
        last.text += node.text;
      } else {
        out.push(node);
      }
    }

    const meaningful = out.filter(
      (node) =>
        isInlineEquation(node) ||
        String(node.text || "") !== ""
    );

    return meaningful.length
      ? meaningful
      : [{ text: "" }];
  };

  const normalizeEmptyBlockRuns = (runs) =>
    runs.length === 1 && runs[0].text === "\n"
      ? [{ ...runs[0], text: "" }]
      : runs;

  const pickAlign = (el) => {
    const a = (el.style?.textAlign || "").toLowerCase();
    if (a === "center" || a === "right" || a === "justify") return a;
    return "left";
  };

  const pickIndent = (el) => {
    const ml = (el.style?.marginLeft || "").toLowerCase().trim();
    const px = parseInt(ml.replace("px", ""), 10);
    if (!Number.isFinite(px) || px <= 0) return 0;
    return Math.round(px / 24);
  };

  const getPxAttr = (el, attr) => {
    const v = el.getAttribute(attr);
    if (!v) return null;
    const px = normalizeFontSize(v);
    return px ? parseInt(px, 10) : null;
  };
  const metadata = (el) => {
    const breakBefore = el.getAttribute("data-break-before");
    const paragraphLayoutValues = Object.fromEntries(PARAGRAPH_LAYOUT_ATTRIBUTES.flatMap(({ key, dataAttribute }) => {
      const value = el.getAttribute(dataAttribute);
      const number = value === null ? NaN : Number(value);
      return Number.isFinite(number) ? [[key, number]] : [];
    }));
    const attrs = {
      ...(el.getAttribute("data-article-alignment") === "true" ? { articleAlignmentOverride: true } : {}),
      ...(el.getAttribute("data-article-indent") === "true" ? { articleIndentOverride: true } : {}),
      ...(["indent", "none"].includes(el.getAttribute("data-first-line-indent")) ? { firstLineIndent: el.getAttribute("data-first-line-indent") } : {}),
      ...(el.getAttribute("data-paragraph-layout") === "true" ? { paragraphLayoutOverride: true, ...paragraphLayoutValues } : {}),
      ...(["page", "column"].includes(breakBefore) ? { breakBefore } : {}),
    };
    return {
      ...(el.getAttribute("data-node-id") ? { id: el.getAttribute("data-node-id") } : {}),
      ...(el.getAttribute("data-semantic-role") ? { semanticRole: el.getAttribute("data-semantic-role") } : {}),
      ...(["column", "full"].includes(el.getAttribute("data-placement")) ? { placement: el.getAttribute("data-placement") } : {}),
      ...(el.getAttribute("data-manual-placement") === "true" ? { manualPlacement: true } : {}),
      ...(Object.keys(attrs).length ? { attrs } : {}),
    };
  };
  const visualCaptionRuns = (element) => mergeRuns(
    Array.from(element.childNodes || []).flatMap((child) => walkInline(child))
  );
  const captionText = (runs) => inlineContentToPlainText(runs)
    .replace(/[\u200B\uFEFF]/g, "")
    .trim();

  const nodes = Array.from(body.childNodes || []);
  let inlineGroup = [];

  const flushInlineGroup = () => {
    if (!inlineGroup.length) return;
    const runs = mergeRuns(inlineGroup.flatMap((n) => walkInline(n)));
    const meaningful = runs.some(
      (r) => isInlineEquation(r) || String(r?.text || "").trim() !== ""
    );
    if (meaningful) {
      blocks.push({ type: "p", align: "left", indent: 0, content: runs });
    }
    inlineGroup = [];
  };

  for (const node of nodes) {
    if (node.nodeType === Node.TEXT_NODE) {
      inlineGroup.push(node);
      continue;
    }

    if (node.nodeType === Node.ELEMENT_NODE) {
      const tag = node.tagName.toLowerCase();

      if (tag === "figure" && node.getAttribute("data-re-node") === "image") {
        flushInlineGroup();
        const img = node.querySelector("img");
        if (img?.getAttribute("src")) {
          const captionContentElement = node.querySelector("figcaption [data-visual-caption-content]");
          const captionContent = captionContentElement ? visualCaptionRuns(captionContentElement) : null;
          const savedCaption = node.getAttribute("data-caption") || "";
          const caption = captionContent ? captionText(captionContent) : savedCaption || node.querySelector("figcaption")?.textContent || "";
          const hasCaptionFormatting = captionContent?.some((run) => Array.isArray(run.marks) && run.marks.length > 0);
          const keepCaptionContent = captionContent && (caption !== savedCaption || hasCaptionFormatting);
          const floatingX = Number(node.getAttribute("data-floating-x"));
          const floatingY = Number(node.getAttribute("data-floating-y"));
          const floatingPosition = node.getAttribute("data-floating-position") === "true"
            && Number.isFinite(floatingX)
            && Number.isFinite(floatingY)
            ? { x: floatingX, y: floatingY }
            : null;
          blocks.push({
            ...metadata(node),
            type: "image",
            id: node.getAttribute("data-id") || (typeof crypto !== "undefined" && crypto.randomUUID ? crypto.randomUUID() : `img_${Math.random().toString(36).slice(2, 9)}`),
            src: img.getAttribute("src") || "",
            alt: img.getAttribute("alt") || node.getAttribute("data-alt") || "",
            caption,
            ...(keepCaptionContent ? { captionContent } : {}),
            width: Math.min(1600, Math.max(80, Number(node.getAttribute("data-width")) || Number(img.getAttribute("width")) || 780)),
            height: null,
            rotation: Number(node.getAttribute("data-rotation")) || 0,
            align: node.getAttribute("data-align") || "center",
            wrap: node.getAttribute("data-wrap") || "break-text",
            ...(floatingPosition ? { floatingPosition } : {}),
          });
        }
        continue;
      }

      if (tag === "div" && node.classList.contains("re-table-caption")) {
        flushInlineGroup();
        continue;
      }

      if (tag === "table") {
        flushInlineGroup();
        const tableId = node.getAttribute("data-table-id") || createId("table");
        const theme = node.getAttribute("data-theme") === "plain" ? "plain" : "blue";

        const rows = [];
        // Support tables with or without thead, tbody, tfoot, or direct tr children
        const tableRows = Array.from(node.querySelectorAll("tr")).filter((tr) => tr.closest("table") === node);
        let headerRowCount = 0;
        const declaredHeaderRows = node.getAttribute("data-header-rows");

        for (let rIdx = 0; rIdx < tableRows.length; rIdx++) {
          const tr = tableRows[rIdx];
          const rowId = tr.getAttribute("data-row-id") || createId("row");
          const cells = [];
          const tds = Array.from(tr.querySelectorAll("td, th")).filter((cell) => cell.closest("tr") === tr);
          const isTheadRow = tr.closest("thead") && tr.closest("table") === node;
          if (isTheadRow) headerRowCount++;

          for (const td of tds) {
            const cellId = td.getAttribute("data-cell-id") || createId("cell");
            const runs = normalizeEmptyBlockRuns(mergeRuns(walkInline(td)));
            const cellType = (td.tagName.toLowerCase() === "th" || isTheadRow) ? "tableHeader" : "tableCell";
            const rowSpan = Math.max(1, parseInt(td.getAttribute("rowspan") || "1", 10));
            const colSpan = Math.max(1, parseInt(td.getAttribute("colspan") || "1", 10));

            cells.push({
              id: cellId,
              type: cellType,
              attrs: {
                rowSpan,
                colSpan,
                width: td.style?.width || null,
                minWidth: getPxAttr(td, "data-min-width") || (td.style?.minWidth ? parseInt(td.style.minWidth, 10) : null),
                textAlign: td.style?.textAlign || null,
                verticalAlign: td.style?.verticalAlign || null,
                backgroundColor: normalizeHexColor(td.style?.backgroundColor) || null,
              },
              content: runs.length > 0 ? runs : [{ text: "" }],
            });
          }
          if (cells.length > 0) {
            rows.push({ id: rowId, type: "tableRow", attrs: { minHeight: null }, cells });
          }
        }

        if (rows.length > 0 && rows[0].cells.length > 0) {
            const captionElement = Array.from(body.querySelectorAll(".re-table-caption"))
              .find((element) => element.getAttribute("data-caption-for") === tableId);
            const captionContentElement = captionElement?.querySelector("[data-visual-caption-content]");
            const captionContent = captionContentElement ? visualCaptionRuns(captionContentElement) : null;
            const savedCaption = node.getAttribute("data-caption") || "";
            const caption = captionContent ? captionText(captionContent) : savedCaption;
            const hasCaptionFormatting = captionContent?.some((run) => Array.isArray(run.marks) && run.marks.length > 0);
            const keepCaptionContent = captionContent && (caption !== savedCaption || hasCaptionFormatting);
            const rawAlign = node.getAttribute("data-alignment") || (node.style?.marginLeft === "auto" && node.style?.marginRight === "auto" ? "center" : node.style?.marginLeft === "auto" ? "right" : (node.getAttribute("align") || "left"));
          const tableAlignment = ["left", "center", "right"].includes(rawAlign) ? rawAlign : "left";
          blocks.push({
            ...metadata(node),
            id: tableId,
            type: "table",
            attrs: {
              width: "100%",
              alignment: tableAlignment,
              layout: "fixed",
              theme,
              caption,
              ...(keepCaptionContent ? { captionContent } : {}),
              headerRows: declaredHeaderRows !== null && Number.isInteger(Number(declaredHeaderRows))
                ? Math.max(0, Math.min(rows.length, Number(declaredHeaderRows)))
                : (headerRowCount > 0 ? headerRowCount : (rows[0].cells.some(c => c.type === "tableHeader") ? 1 : 0)),
              headerColumns: 0,
            },
            rows,
          });
        }
        continue;
      }

      if (tag === "p" || tag === "h1" || tag === "h2" || tag === "h3" || tag === "pre" || tag === "ul" || tag === "ol") {
        flushInlineGroup();

        if (tag === "ul" || tag === "ol") {
          const listType = tag === "ol" ? "ol" : "ul";
          const lis = Array.from(node.querySelectorAll(":scope > li"));
          for (const li of lis) {
            const align = pickAlign(li);
            const indent = pickIndent(li);
            const runs = normalizeEmptyBlockRuns(mergeRuns(walkInline(li)));
            blocks.push({ ...metadata(li), type: "li", list: listType, align, indent, content: runs });
          }
          continue;
        }

        const align = pickAlign(node);
        const indent = pickIndent(node);
        const runs = normalizeEmptyBlockRuns(mergeRuns(walkInline(node)));

        if (tag === "h1" || tag === "h2" || tag === "h3") {
          const meta = metadata(node);
          const semanticRole = String(meta.semanticRole || "");
          if (semanticRole && !headingRoleAllowList.has(semanticRole)) {
            blocks.push({ ...meta, type: "p", align, indent, content: runs });
          } else {
            const level = tag === "h1" ? 1 : tag === "h2" ? 2 : 3;
            blocks.push({ ...meta, type: "h", level, align, indent, content: runs });
          }
        }
        else if (tag === "pre") blocks.push({ type: "code", align: "left", indent: 0, content: runs });
        else blocks.push({ ...metadata(node), type: "p", align, indent, content: runs });
        continue;
      }

      // Inline elements (span, equation spans, a, b, i, etc.) at top-level
      inlineGroup.push(node);
    }
  }

  flushInlineGroup();

  return normalizeDoc({
    type: "doc",
    content: blocks.length ? blocks : [{ type: "p", align: "left", indent: 0, content: [{ text: "" }] }],
  });
}
