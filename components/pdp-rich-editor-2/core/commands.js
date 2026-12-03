// components/pdp-rich-editor/commands.js

import {
  cloneDoc,
  normalizeDoc,
  ensureSelection,
  splitDocAtTextOffset,
  docToPlainText,
  docToIndexedText,
  docToTextIndexMap,
  blockToIndexText,
  inlineContentToPlainText,
  normalizeMarks,
  mergeAdjacentRuns,
  isInlineEquation,
  inlineNodeIndexLength,
} from "./core";
import { createTable } from "../table/createTable";

/** ---------- helpers ---------- */

const PARAGRAPH_LAYOUT_ATTRIBUTES = new Set([
  "paragraphIndentLeftMm",
  "paragraphIndentRightMm",
  "paragraphFirstLineIndentMm",
  "paragraphSpacingBeforePt",
  "paragraphSpacingAfterPt",
]);
const FIRST_LINE_INDENT_STEP_MM = 5;
const MAX_FIRST_LINE_INDENT_MM = 100;

function hasInlineContent(block) {
  return Array.isArray(block?.content);
}

function hasTableRows(block) {
  return block?.type === "table" && Array.isArray(block?.rows);
}

function getRunsLength(runs) {
  return Array.isArray(runs)
    ? runs.reduce(
        (total, node) =>
          total + inlineNodeIndexLength(node),
        0
      )
    : 0;
}

function getCaptionRuns(block) {
  const content = block?.type === "image"
    ? block.captionContent
    : block?.attrs?.captionContent;
  if (Array.isArray(content)) return content;
  const caption = block?.type === "image"
    ? block.caption
    : block?.attrs?.caption;
  return [{ text: String(caption || "") }];
}

function updateCaptionRuns(block, content) {
  const caption = inlineContentToPlainText(content);
  if (block.type === "image") {
    return { ...block, caption, captionContent: content };
  }
  return {
    ...block,
    attrs: { ...block.attrs, caption, captionContent: content },
  };
}

function getInlineLength(block) {
  if (!hasInlineContent(block)) return 0;
  return getRunsLength(block.content);
}

function flattenRunsFromArray(runs) {
  if (!Array.isArray(runs)) return [];

  let pos = 0;
  const spans = [];
  for (let ri = 0; ri < runs.length; ri++) {
    const len = inlineNodeIndexLength(runs[ri]);
    spans.push({ runIndex: ri, start: pos, end: pos + len });
    pos += len;
  }
  return spans;
}

function flattenRuns(block) {
  return hasInlineContent(block) ? flattenRunsFromArray(block.content) : [];
}

function cloneRuns(runs) {
  return Array.isArray(runs) ? runs.map((r) => ({ ...r })) : [{ text: "" }];
}

function walkTableCells(block, visitor) {
  if (!hasTableRows(block)) return;

  const rows = block.rows || [];
  let pos = getRunsLength(getCaptionRuns(block)) + 1;

  for (let rowIndex = 0; rowIndex < rows.length; rowIndex++) {
    const cells = Array.isArray(rows[rowIndex]?.cells) ? rows[rowIndex].cells : [];
    for (let cellIndex = 0; cellIndex < cells.length; cellIndex++) {
      const cell = cells[cellIndex] || { content: [{ text: "" }] };
      const length = getRunsLength(cell.content);
      const start = pos;
      const end = start + length;
      visitor({ rowIndex, cellIndex, cell, start, end, length });
      pos = end;
      if (cellIndex !== cells.length - 1) pos += 1; // table cell separator
    }
    if (rowIndex !== rows.length - 1) pos += 1; // table row separator
  }
}

/**
 * Mark behavior:
 * - color/background/fontSize: replace existing value
 * - a: replace existing link
 * - b/i/u/sup/sub/s: toggle that mark
 */
function setMark(run, mark, on) {
  const next = { ...run };
  const marks = Array.isArray(next.marks) ? [...next.marks] : [];

  let base;
  if (mark.type === "color") base = marks.filter((m) => m.type !== "color");
  else if (mark.type === "background") base = marks.filter((m) => m.type !== "background");
  else if (mark.type === "fontSize") base = marks.filter((m) => m.type !== "fontSize");
  else if (mark.type === "fontFamily") base = marks.filter((m) => m.type !== "fontFamily");
  else if (mark.type === "textCase") base = marks.filter((m) => m.type !== "textCase");
  else if (mark.type === "a") base = marks.filter((m) => m.type !== "a");
  else base = marks.filter((m) => m.type !== mark.type);

  if (on) base.push(mark);

  next.marks = normalizeMarks(base);
  return next;
}

function applyMarkRangeToRuns(runs, fromInner, toInner, mark, forceOn) {
  const sourceRuns = cloneRuns(runs);
  const spans = flattenRunsFromArray(sourceRuns);
  const nextRuns = [];

  for (const sp of spans) {
    const run = sourceRuns[sp.runIndex];
    const a = sp.start;
    const c = sp.end;

    if (toInner <= a || fromInner >= c) {
      nextRuns.push(run);
      continue;
    }

    if (isInlineEquation(run)) {
      nextRuns.push(setMark(run, mark, forceOn));
      continue;
    }

    const leftCut = Math.max(fromInner, a) - a;
    const rightCut = c - Math.min(toInner, c);

    const text = String(run.text || "");
    const leftText = text.slice(0, leftCut);
    const midText = text.slice(leftCut, text.length - rightCut);
    const rightText = text.slice(text.length - rightCut);

    const baseMarks = run.marks;

    if (leftText) nextRuns.push({ text: leftText, marks: baseMarks });
    nextRuns.push(setMark({ text: midText, marks: baseMarks }, mark, forceOn));
    if (rightText) nextRuns.push({ text: rightText, marks: baseMarks });
  }

  const merged = mergeAdjacentRuns(nextRuns);
  return merged.length ? merged : [{ text: "" }];
}

function applyMarkRangeToBlock(block, fromInner, toInner, mark, forceOn) {
  if (block.type === "equation") return setMark(block, mark, forceOn);
  if (block.type === "image" || block.type === "table") {
    const captionStart = block.type === "image" ? 1 : 0;
    const captionRuns = getCaptionRuns(block);
    const captionLength = getRunsLength(captionRuns);
    const overlapA = Math.max(fromInner, captionStart);
    const overlapB = Math.min(toInner, captionStart + captionLength);
    let nextBlock = block;
    if (overlapB > overlapA) {
      nextBlock = updateCaptionRuns(block, applyMarkRangeToRuns(
        captionRuns,
        overlapA - captionStart,
        overlapB - captionStart,
        mark,
        forceOn
      ));
    }
    if (block.type === "image") return nextBlock;

    const nextTable = {
      ...nextBlock,
      rows: (block.rows || []).map((row) => ({
        ...row,
        cells: (row.cells || []).map((cell) => ({
          ...cell,
          content: cloneRuns(cell.content),
        })),
      })),
    };

    walkTableCells(nextTable, ({ rowIndex, cellIndex, cell, start, end }) => {
      const cellOverlapA = Math.max(fromInner, start);
      const cellOverlapB = Math.min(toInner, end);
      if (cellOverlapB <= cellOverlapA) return;
      nextTable.rows[rowIndex].cells[cellIndex] = {
        ...cell,
        content: applyMarkRangeToRuns(cell.content, cellOverlapA - start, cellOverlapB - start, mark, forceOn),
      };
    });
    return nextTable;
  }

  if (hasInlineContent(block)) {
    const newContent = applyMarkRangeToRuns(block.content, fromInner, toInner, mark, forceOn);
    return {
      ...block,
      content: newContent,
    };
  }

  if (!hasTableRows(block)) return block;

  const nextBlock = {
    ...block,
    rows: (block.rows || []).map((row) => ({
      ...row,
      cells: (row.cells || []).map((cell) => ({
        ...cell,
        content: cloneRuns(cell.content),
      })),
    })),
  };

  walkTableCells(nextBlock, ({ rowIndex, cellIndex, cell, start, end }) => {
    const overlapA = Math.max(fromInner, start);
    const overlapB = Math.min(toInner, end);
    if (overlapB <= overlapA) return;

    const relFrom = overlapA - start;
    const relTo = overlapB - start;
    nextBlock.rows[rowIndex].cells[cellIndex] = {
      ...cell,
      content: applyMarkRangeToRuns(cell.content, relFrom, relTo, mark, forceOn),
    };
  });

  return nextBlock;
}

function runHasMark(run, type) {
  const marks = run.marks || [];
  return marks.some((m) => m.type === type);
}

function rangeHasAllMarkInRuns(runs, fromInner, toInner, type) {
  if (toInner <= fromInner) return false;
  const spans = flattenRunsFromArray(runs);
  let foundOverlap = false;

  for (const sp of spans) {
    const run = runs[sp.runIndex];
    const a = sp.start;
    const c = sp.end;
    const overlapA = Math.max(fromInner, a);
    const overlapC = Math.min(toInner, c);
    if (overlapC <= overlapA) continue;
    foundOverlap = true;
    if (!runHasMark(run, type)) return false;
  }

  return foundOverlap;
}

function rangeHasAllMark(block, fromInner, toInner, type) {
  if (block.type === "equation") return runHasMark(block, type);
  if (block.type === "image" || block.type === "table") {
    const captionStart = block.type === "image" ? 1 : 0;
    const captionRuns = getCaptionRuns(block);
    const captionLength = getRunsLength(captionRuns);
    const overlapA = Math.max(fromInner, captionStart);
    const overlapB = Math.min(toInner, captionStart + captionLength);
    let foundOverlap = overlapB > overlapA;
    let allMarked = !foundOverlap || rangeHasAllMarkInRuns(
      captionRuns,
      overlapA - captionStart,
      overlapB - captionStart,
      type
    );
    if (block.type === "image" || !allMarked) return foundOverlap && allMarked;

    walkTableCells(block, ({ cell, start, end }) => {
      if (!allMarked) return;
      const cellOverlapA = Math.max(fromInner, start);
      const cellOverlapB = Math.min(toInner, end);
      if (cellOverlapB <= cellOverlapA) return;
      foundOverlap = true;
      if (!rangeHasAllMarkInRuns(cell.content || [], cellOverlapA - start, cellOverlapB - start, type)) {
        allMarked = false;
      }
    });
    return foundOverlap && allMarked;
  }

  if (hasInlineContent(block)) {
    return rangeHasAllMarkInRuns(block.content || [], fromInner, toInner, type);
  }

  if (!hasTableRows(block) || toInner <= fromInner) return false;

  let foundOverlap = false;
  let allMarked = true;

  walkTableCells(block, ({ cell, start, end }) => {
    if (!allMarked) return;
    const overlapA = Math.max(fromInner, start);
    const overlapB = Math.min(toInner, end);
    if (overlapB <= overlapA) return;
    foundOverlap = true;
    const relFrom = overlapA - start;
    const relTo = overlapB - start;
    if (!rangeHasAllMarkInRuns(cell.content || [], relFrom, relTo, type)) {
      allMarked = false;
    }
  });

  return foundOverlap && allMarked;
}

function forEachSelectedBlock(doc, selection, visitor) {
  const start = splitDocAtTextOffset(doc, selection.from, false);
  const end = splitDocAtTextOffset(doc, selection.to, true);

  for (let bi = start.blockIndex; bi <= end.blockIndex; bi++) {
    const block = doc.content[bi];
    if (!block) continue;

    const blockText = block.type === "table" ? docToPlainText({ type: "doc", content: [block] }) : "";
    const blockLen = hasInlineContent(block)
      ? getInlineLength(block)
      : block.type === "table"
        ? blockText.length
        : blockToIndexText(block).length;
    const fromInner = bi === start.blockIndex ? start.innerOffset : 0;
    const toInner = bi === end.blockIndex ? end.innerOffset : blockLen;

    visitor(block, bi, fromInner, toInner, blockLen);
  }
}

function mapSelectedBlocks(doc, selection, mapper) {
  forEachSelectedBlock(doc, selection, (block, bi, fromInner, toInner, blockLen) => {
    doc.content[bi] = mapper(block, bi, fromInner, toInner, blockLen);
  });
}

function rewriteRunsInRange(runs, fromInner, toInner, rewriteRun) {
  const sourceRuns = cloneRuns(runs);
  const spans = flattenRunsFromArray(sourceRuns);
  const nextRuns = [];

  for (const sp of spans) {
    const run = sourceRuns[sp.runIndex];
    const a = sp.start;
    const c = sp.end;

    if (toInner <= a || fromInner >= c) {
      nextRuns.push(run);
      continue;
    }

    if (isInlineEquation(run)) {
      nextRuns.push(rewriteRun({ ...run }, run));
      continue;
    }

    const leftCut = Math.max(fromInner, a) - a;
    const rightCut = c - Math.min(toInner, c);

    const text = String(run.text || "");
    const leftText = text.slice(0, leftCut);
    const midText = text.slice(leftCut, text.length - rightCut);
    const rightText = text.slice(text.length - rightCut);

    if (leftText) nextRuns.push({ text: leftText, marks: run.marks });
    nextRuns.push(rewriteRun({ text: midText, marks: run.marks || [] }, run));
    if (rightText) nextRuns.push({ text: rightText, marks: run.marks });
  }

  const merged = mergeAdjacentRuns(nextRuns);
  return merged.length ? merged : [{ text: "" }];
}

function rewriteBlockRunsInRange(block, fromInner, toInner, rewriteRun) {
  if (block.type === "image" || block.type === "table") {
    const captionStart = block.type === "image" ? 1 : 0;
    const captionRuns = getCaptionRuns(block);
    const captionLength = getRunsLength(captionRuns);
    const overlapA = Math.max(fromInner, captionStart);
    const overlapB = Math.min(toInner, captionStart + captionLength);
    let nextBlock = block;
    if (overlapB > overlapA) {
      nextBlock = updateCaptionRuns(block, rewriteRunsInRange(
        captionRuns,
        overlapA - captionStart,
        overlapB - captionStart,
        rewriteRun
      ));
    }
    if (block.type === "image") return nextBlock;

    const nextTable = {
      ...nextBlock,
      rows: (block.rows || []).map((row) => ({
        ...row,
        cells: (row.cells || []).map((cell) => ({
          ...cell,
          content: cloneRuns(cell.content),
        })),
      })),
    };
    walkTableCells(nextTable, ({ rowIndex, cellIndex, cell, start, end }) => {
      const cellOverlapA = Math.max(fromInner, start);
      const cellOverlapB = Math.min(toInner, end);
      if (cellOverlapB <= cellOverlapA) return;
      nextTable.rows[rowIndex].cells[cellIndex] = {
        ...cell,
        content: rewriteRunsInRange(cell.content, cellOverlapA - start, cellOverlapB - start, rewriteRun),
      };
    });
    return nextTable;
  }

  if (hasInlineContent(block)) {
    return {
      ...block,
      content: rewriteRunsInRange(block.content, fromInner, toInner, rewriteRun),
    };
  }

  if (!hasTableRows(block)) return block;

  const nextBlock = {
    ...block,
    rows: (block.rows || []).map((row) => ({
      ...row,
      cells: (row.cells || []).map((cell) => ({
        ...cell,
        content: cloneRuns(cell.content),
      })),
    })),
  };

  walkTableCells(nextBlock, ({ rowIndex, cellIndex, cell, start, end }) => {
    const overlapA = Math.max(fromInner, start);
    const overlapB = Math.min(toInner, end);
    if (overlapB <= overlapA) return;

    nextBlock.rows[rowIndex].cells[cellIndex] = {
      ...cell,
      content: rewriteRunsInRange(cell.content, overlapA - start, overlapB - start, rewriteRun),
    };
  });

  return nextBlock;
}

/** ---------- COMMANDS ---------- */

export function indentBlock(doc, selection, delta, defaultFirstLineIndentMm = 0) {
  const d = normalizeDoc(doc);
  const sel = ensureSelection(selection);
  const next = cloneDoc(d);

  const start = splitDocAtTextOffset(next, sel.from, false);
  const end = splitDocAtTextOffset(next, sel.to, true);

  for (let bi = start.blockIndex; bi <= end.blockIndex; bi++) {
    const b = next.content[bi];
    if (!b || b.type === "table") continue;
    if (b.type === "p") {
      const attrs = { ...b.attrs };
      const currentIndentMm = Number.isFinite(attrs.paragraphFirstLineIndentMm)
        ? attrs.paragraphFirstLineIndentMm
        : attrs.firstLineIndent === "none"
          ? 0
          : Number.isFinite(defaultFirstLineIndentMm)
            ? defaultFirstLineIndentMm
            : 0;
      delete attrs.articleIndentOverride;
      delete attrs.editorBlockIndent;
      delete attrs.firstLineIndent;
      b.indent = 0;
      b.attrs = {
        ...attrs,
        paragraphLayoutOverride: true,
        paragraphFirstLineIndentMm: Math.max(0, Math.min(MAX_FIRST_LINE_INDENT_MM, currentIndentMm + delta * FIRST_LINE_INDENT_STEP_MM)),
      };
      continue;
    }
    const cur = Number.isFinite(b.indent) ? b.indent : 0;
    b.indent = Math.max(0, Math.min(8, cur + delta));
    b.attrs = { ...b.attrs, articleIndentOverride: true };
  }

  return { doc: next, selection: sel };
}

export function toggleInlineMark(doc, selection, type) {
  const d = normalizeDoc(doc);
  const sel = ensureSelection(selection);
  const next = cloneDoc(d);

  let { from, to } = sel;

  // collapsed selection: toggle on next character (common editor behavior)
  if (from === to) {
    const len = docToPlainText(next).length;
    to = Math.min(from + 1, len);
    if (to === from) return { doc: next, selection: sel };
  }

  mapSelectedBlocks(next, { from, to }, (block, _bi, fromInner, toInner) => {
    const shouldRemove = rangeHasAllMark(block, fromInner, toInner, type);
    return applyMarkRangeToBlock(block, fromInner, toInner, { type }, !shouldRemove);
  });

  return { doc: next, selection: sel };
}


export function setFontSize(doc, selection, size) {
  const d = normalizeDoc(doc);
  const sel = ensureSelection(selection);
  const next = cloneDoc(d);

  const fontSize = String(size || "").trim().toLowerCase();
  if (!/^\d+(?:\.\d+)?px$/.test(fontSize)) {
    return { doc: next, selection: sel };
  }

  if (sel.from === sel.to) return { doc: next, selection: sel };

  mapSelectedBlocks(next, sel, (block, _bi, fromInner, toInner) => (
    applyMarkRangeToBlock(block, fromInner, toInner, { type: "fontSize", value: fontSize, articleOverride: true }, true)
  ));

  return { doc: next, selection: sel };
}

export function setFontFamily(doc, selection, family) {
  const d = normalizeDoc(doc);
  const sel = ensureSelection(selection);
  const next = cloneDoc(d);
  const fontFamily = String(family || "").trim();
  const shouldRemove = !fontFamily || fontFamily === "__profile__";
  if (!shouldRemove && (fontFamily.length > 120 || !/^[\w\s,"'-]+$/.test(fontFamily))) {
    return { doc: next, selection: sel };
  }
  if (sel.from === sel.to) return { doc: next, selection: sel };

  mapSelectedBlocks(next, sel, (block, _bi, fromInner, toInner) => (
    applyMarkRangeToBlock(block, fromInner, toInner, { type: "fontFamily", value: fontFamily, articleOverride: true }, !shouldRemove)
  ));
  return { doc: next, selection: sel };
}

export function setTextCase(doc, selection, textCase) {
  const d = normalizeDoc(doc);
  const sel = ensureSelection(selection);
  const next = cloneDoc(d);
  const value = String(textCase || "").trim();
  const allowed = new Set(["uppercase", "lowercase", "capitalize", "proper-case"]);
  const shouldRemove = !value || value === "__profile__";
  if (!shouldRemove && !allowed.has(value)) return { doc: next, selection: sel };
  if (sel.from === sel.to) return { doc: next, selection: sel };

  mapSelectedBlocks(next, sel, (block, _bi, fromInner, toInner) => (
    applyMarkRangeToBlock(block, fromInner, toInner, { type: "textCase", value, articleOverride: true }, !shouldRemove)
  ));
  return { doc: next, selection: sel };
}

export function setColor(doc, selection, hex) {
  const d = normalizeDoc(doc);
  const sel = ensureSelection(selection);
  const next = cloneDoc(d);

  const color = String(hex || "").trim();
  const shouldRemove = !color || color === "__none__";
  if (!shouldRemove && !/^#[0-9a-fA-F]{6}$/.test(color) && !/^#[0-9a-fA-F]{3}$/.test(color)) {
    return { doc: next, selection: sel };
  }

  if (sel.from === sel.to) return { doc: next, selection: sel };

  mapSelectedBlocks(next, sel, (block, _bi, fromInner, toInner) => (
    applyMarkRangeToBlock(block, fromInner, toInner, { type: "color", value: color, articleOverride: true }, !shouldRemove)
  ));

  return { doc: next, selection: sel };
}


export function setHighlight(doc, selection, hex) {
  const d = normalizeDoc(doc);
  const sel = ensureSelection(selection);
  const next = cloneDoc(d);

  const color = String(hex || "").trim();
  const shouldRemove = !color || color === "__none__";
  
  console.log("[setHighlight] color:", color, "shouldRemove:", shouldRemove);
  
  if (!shouldRemove && !/^#[0-9a-fA-F]{6}$/.test(color) && !/^#[0-9a-fA-F]{3}$/.test(color)) {
    console.log("[setHighlight] Color validation failed, returning early");
    return { doc: next, selection: sel };
  }

  if (sel.from === sel.to) {
    console.log("[setHighlight] Selection is collapsed, returning early");
    return { doc: next, selection: sel };
  }

  console.log("[setHighlight] Applying mark to blocks");
  mapSelectedBlocks(next, sel, (block, _bi, fromInner, toInner) => {
    console.log("[setHighlight] Block:", block.type, "fromInner:", fromInner, "toInner:", toInner);
    return applyMarkRangeToBlock(block, fromInner, toInner, { type: "background", value: color }, !shouldRemove);
  });

  return { doc: next, selection: sel };
}

export function setLink(doc, selection, href) {
  const d = normalizeDoc(doc);
  const sel = ensureSelection(selection);
  const next = cloneDoc(d);

  const cleanHref = String(href || "").trim();
  if (!cleanHref) return { doc: next, selection: sel };
  if (sel.from === sel.to) return { doc: next, selection: sel };
  const linkColor = "#2563eb";

  mapSelectedBlocks(next, sel, (block, _bi, fromInner, toInner) => {
    const withLink = applyMarkRangeToBlock(block, fromInner, toInner, { type: "a", href: cleanHref }, true);
    return applyMarkRangeToBlock(withLink, fromInner, toInner, { type: "color", value: linkColor }, true);
  });

  return { doc: next, selection: sel };
}

export function unsetLink(doc, selection) {
  const d = normalizeDoc(doc);
  const sel = ensureSelection(selection);
  const next = cloneDoc(d);
  const linkColor = "#2563eb";

  if (sel.from === sel.to) return { doc: next, selection: sel };

  mapSelectedBlocks(next, sel, (block, _bi, fromInner, toInner) => (
    rewriteBlockRunsInRange(block, fromInner, toInner, (midRun) => {
      const baseMarks = midRun.marks || [];
      const hadLink = baseMarks.some((m) => m.type === "a");
      const withoutLink = baseMarks.filter((m) => {
        if (m.type === "a") return false;
        if (hadLink && m.type === "color" && String(m.value || "").toLowerCase() === linkColor) return false;
        return true;
      });
      return { ...midRun, marks: normalizeMarks(withoutLink) };
    })
  ));

  return { doc: next, selection: sel };
}

export function setBlockType(doc, selection, type, level) {
  const d = normalizeDoc(doc);
  const sel = ensureSelection(selection);
  const next = cloneDoc(d);

  const start = splitDocAtTextOffset(next, sel.from, false);
  const end = splitDocAtTextOffset(next, sel.to, true);

  for (let bi = start.blockIndex; bi <= end.blockIndex; bi++) {
    const b = next.content[bi];
    if (!b || !hasInlineContent(b)) continue;

    const cleanedAttrs = b.attrs && typeof b.attrs === "object"
      ? { ...b.attrs }
      : undefined;
    if (cleanedAttrs && Object.prototype.hasOwnProperty.call(cleanedAttrs, "semanticRole")) {
      delete cleanedAttrs.semanticRole;
    }

    const base = {
      id: b.id,
      semanticRole: undefined,
      attrs: cleanedAttrs,
      align: b.align || "left",
      indent: Number.isFinite(b.indent) ? b.indent : 0,
      content: b.content,
    };

    if (type === "p") next.content[bi] = { type: "p", ...base };

    if (type === "h") {
      const lvl = [1, 2, 3].includes(level) ? level : 2;
      next.content[bi] = { type: "h", level: lvl, ...base };
    }

    if (type === "code") {
      next.content[bi] = {
        type: "code",
        id: b.id,
        attrs: cleanedAttrs,
        align: "left",
        indent: 0,
        content: b.content,
      };
    }
  }

  return { doc: next, selection: sel };
}

export function setSemanticRole(doc, selection, role) {
  const d = normalizeDoc(doc);
  const sel = ensureSelection(selection);
  const next = cloneDoc(d);
  const start = splitDocAtTextOffset(next, sel.from, false);
  const end = sel.from === sel.to ? start : splitDocAtTextOffset(next, sel.to, true);

  for (let bi = start.blockIndex; bi <= end.blockIndex; bi++) {
    const block = next.content[bi];
    if (!block || !Array.isArray(block.content)) continue;

    const attrs = block.attrs && typeof block.attrs === "object"
      ? { ...block.attrs }
      : undefined;
    if (attrs && Object.prototype.hasOwnProperty.call(attrs, "semanticRole")) {
      delete attrs.semanticRole;
    }

    const { level: _level, list: _list, ...rest } = block;
    next.content[bi] = {
      ...rest,
      type: "p",
      semanticRole: role || undefined,
      attrs,
    };
  }

  return { doc: next, selection: sel };
}

export function getSelectedReferenceBlocks(doc, selection) {
  const normalized = normalizeDoc(doc);
  const sel = ensureSelection(selection);
  const start = splitDocAtTextOffset(normalized, sel.from, false);
  const end = sel.from === sel.to ? start : splitDocAtTextOffset(normalized, sel.to, true);
  return normalized.content.slice(start.blockIndex, end.blockIndex + 1)
    .filter((block) => block.semanticRole === "references")
    .map((block) => ({
      nodeId: block.id,
      text: docToPlainText({ type: "doc", content: [block] }).trim(),
    }))
    .filter((item) => item.text);
}

export function setAlign(doc, selection, align) {
  const d = normalizeDoc(doc);
  const sel = ensureSelection(selection);
  const next = cloneDoc(d);

  const a = ["left", "center", "right", "justify"].includes(align) ? align : "left";

  const start = splitDocAtTextOffset(next, sel.from, false);
  const end = splitDocAtTextOffset(next, sel.to, true);

  for (let bi = start.blockIndex; bi <= end.blockIndex; bi++) {
    const block = next.content[bi];
    if (!block) continue;

    if (block.type === "table") {
      const fromInner = bi === start.blockIndex ? start.innerOffset : 0;
      const toInner = bi === end.blockIndex ? end.innerOffset : Number.MAX_SAFE_INTEGER;
      walkTableCells(block, ({ cell, start: cellStart, end: cellEnd }) => {
        const overlapA = Math.max(fromInner, cellStart);
        const overlapB = Math.min(toInner, cellEnd);
        // If caret is in cell (fromInner === toInner && fromInner >= cellStart && fromInner <= cellEnd) or range overlaps
        const isCaretInCell = fromInner === toInner && fromInner >= cellStart && fromInner <= cellEnd;
        if (overlapB > overlapA || isCaretInCell) {
          if (!cell.attrs) cell.attrs = {};
          cell.attrs.textAlign = a;
        }
      });
      continue;
    }

    block.align = a;
    block.attrs = { ...block.attrs, articleAlignmentOverride: true };
    if (block.type === "equation") block.attrs.equationAlignment = a;
    for (const node of block.content || []) {
      if (isInlineEquation(node) && node.display === "block") {
        node.attrs = { ...node.attrs, equationAlignment: a };
      }
    }
  }

  return { doc: next, selection: sel };
}

export function setParagraphLayout(doc, selection, attribute, value) {
  if (!PARAGRAPH_LAYOUT_ATTRIBUTES.has(attribute) || !Number.isFinite(value)) {
    throw new TypeError("Invalid paragraph layout setting.");
  }

  const d = normalizeDoc(doc);
  const sel = ensureSelection(selection);
  const next = cloneDoc(d);
  const start = splitDocAtTextOffset(next, sel.from, false);
  const end = splitDocAtTextOffset(next, sel.to, true);

  for (let index = start.blockIndex; index <= end.blockIndex; index += 1) {
    const block = next.content[index];
    if (!block || !["p", "h", "li"].includes(block.type)) continue;
    block.attrs = {
      ...block.attrs,
      paragraphLayoutOverride: true,
      [attribute]: value,
    };
  }

  return { doc: next, selection: sel };
}

export function toggleList(doc, selection, listType) {
  const d = normalizeDoc(doc);
  const sel = ensureSelection(selection);
  const next = cloneDoc(d);

  const start = splitDocAtTextOffset(next, sel.from, false);
  const end = splitDocAtTextOffset(next, sel.to, true);

  const lt = listType === "ol" ? "ol" : "ul";

  let allSame = true;
  for (let bi = start.blockIndex; bi <= end.blockIndex; bi++) {
    const b = next.content[bi];
    if (!b || !hasInlineContent(b) || !(b.type === "li" && (b.list || "ul") === lt)) {
      allSame = false;
      break;
    }
  }

  for (let bi = start.blockIndex; bi <= end.blockIndex; bi++) {
    const b = next.content[bi];
    if (!b || !hasInlineContent(b)) continue;

    if (allSame) {
      next.content[bi] = {
        ...(b.id ? { id: b.id } : {}),
        ...(b.semanticRole ? { semanticRole: b.semanticRole } : {}),
        type: "p",
        align: b.align || "left",
        indent: Number.isFinite(b.indent) ? b.indent : 0,
        content: b.content,
      };
    } else {
      next.content[bi] = {
        ...(b.id ? { id: b.id } : {}),
        ...(b.semanticRole ? { semanticRole: b.semanticRole } : {}),
        type: "li",
        list: lt,
        indent: 0,
        align: b.align || "left",
        content: b.content,
      };
    }
  }

  return { doc: next, selection: sel };
}

export function indentList(doc, selection, delta) {
  const d = normalizeDoc(doc);
  const sel = ensureSelection(selection);
  const next = cloneDoc(d);

  const start = splitDocAtTextOffset(next, sel.from);
  const end = splitDocAtTextOffset(next, sel.to);

  for (let bi = start.blockIndex; bi <= end.blockIndex; bi++) {
    const b = next.content[bi];
    if (b?.type !== "li") continue;
    const cur = Number.isFinite(b.indent) ? b.indent : 0;
    b.indent = Math.max(0, Math.min(8, cur + delta));
  }

  return { doc: next, selection: sel };
}

export function insertTable(doc, selection, rows = 2, cols = 2, options = {}) {
  const d = normalizeDoc(doc);
  const sel = ensureSelection(selection);
  const next = cloneDoc(d);

  let opts = {};
  if (typeof rows === "object" && rows !== null) {
    opts = rows;
  } else {
    opts = {
      rows: typeof rows === "number" && Number.isFinite(rows) ? Math.max(1, rows) : 2,
      columns: typeof cols === "number" && Number.isFinite(cols) ? Math.max(1, cols) : 2,
      ...options,
    };
  }

  const numRows = typeof opts.rows === "number" && Number.isFinite(opts.rows) ? Math.max(1, opts.rows) : 2;
  const numCols = typeof (opts.cols ?? opts.columns) === "number" && Number.isFinite(opts.cols ?? opts.columns)
    ? Math.max(1, opts.cols ?? opts.columns)
    : 2;

  const start = splitDocAtTextOffset(next, sel.from);
  const tableBlock = createTable({
    rows: numRows,
    columns: numCols,
    headerRow: !!opts.headerRow,
    headerTitles: Array.isArray(opts.headerTitles) ? opts.headerTitles : [],
    theme: opts.theme || "plain",
    headerColor: opts.headerColor || null,
    alignment: opts.tableAlign || opts.alignment || "left",
    textAlign: opts.textAlign || "left",
    verticalAlign: opts.verticalAlign || "top",
  });

  const insertIndex = Math.min(start.blockIndex + 1, next.content.length);
  next.content.splice(insertIndex, 0, tableBlock);

  return { doc: next, selection: sel };
}

function emptyParagraph() {
  return {
    type: "p",
    align: "left",
    indent: 0,
    content: [{ text: "" }],
  };
}

export function insertBlockAfterSelection(doc, selection, block) {
  const next = cloneDoc(normalizeDoc(doc));
  const sel = ensureSelection(selection);

  const position = splitDocAtTextOffset(next, sel.from);
  const insertAt = position.blockIndex + 1;

  next.content.splice(insertAt, 0, block);

  // Always keep an editable paragraph after an atomic block.
  const followingBlock = next.content[insertAt + 1];

  if (
    !followingBlock ||
    followingBlock.type === "image" ||
    followingBlock.type === "equation" ||
    followingBlock.type === "table"
  ) {
    next.content.splice(insertAt + 1, 0, emptyParagraph());
  }

  return {
    doc: normalizeDoc(next),
    selection: sel,
  };
}

function createAppendixNodeId() {
  return typeof crypto !== "undefined" && crypto.randomUUID
    ? crypto.randomUUID()
    : `appendix_${Date.now()}_${Math.random().toString(36).slice(2, 9)}`;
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

function isAppendixHeading(block) {
  if (block?.type !== "h" && block?.type !== "p") return false;
  const text = inlineContentToPlainText(block.content).trim();
  if (/^appendix\s+[a-z]\.\d+(?:\.\d+)*(?:\s|$)/i.test(text)) return false;
  return /^appendix(?:\s+[a-z]\b)?(?:\s*[:.\-–—]\s*.*|\s+.+)?$/i.test(text);
}

function setAppendixHeadingLabel(block, label) {
  const text = inlineContentToPlainText(block.content);
  const match = text.match(/^(\s*)appendix(?:\s+[a-z]\b)?/i);
  if (!match) return;

  let remainingPrefixLength = match[0].length;
  let insertedLabel = false;
  block.content = (block.content || []).flatMap((run) => {
    if (typeof run?.text !== "string") return [run];
    if (!insertedLabel) {
      const consumed = Math.min(remainingPrefixLength, run.text.length);
      remainingPrefixLength -= consumed;
      insertedLabel = true;
      return [{ ...run, text: `${match[1]}${label}${run.text.slice(consumed)}` }];
    }
    if (!remainingPrefixLength) return [run];
    const consumed = Math.min(remainingPrefixLength, run.text.length);
    remainingPrefixLength -= consumed;
    const rest = run.text.slice(consumed);
    return rest ? [{ ...run, text: rest }] : [];
  });
}

function labelAppendixBlocks(appendixBlocks) {
  appendixBlocks.forEach((block, index) => {
    const label = appendixBlocks.length === 1 ? "Appendix" : `Appendix ${appendixLetter(index)}`;
    setAppendixHeadingLabel(block, label);
  });
}

export function insertAppendix(doc) {
  const next = cloneDoc(normalizeDoc(doc));
  const referenceRoles = new Set([
    "references",
    "references-label",
    "reference-source",
    "reference-source-label",
    "formatted-reference-entry",
    "formatted-references-label",
  ]);
  let lastReferenceIndex = -1;
  const appendixBlocks = [];

  next.content.forEach((block, index) => {
    if (referenceRoles.has(block.semanticRole || "")) lastReferenceIndex = index;
    if (isAppendixHeading(block)) appendixBlocks.push(block);
  });

  const insertAt = appendixBlocks.length
    ? next.content.length
    : lastReferenceIndex >= 0
      ? lastReferenceIndex + 1
      : next.content.length;
  const heading = {
    type: "h",
    id: createAppendixNodeId(),
    level: 1,
    align: "left",
    indent: 0,
    content: [{ text: "Appendix" }],
  };
  next.content.splice(insertAt, 0,
    heading,
    {
      type: "p",
      id: createAppendixNodeId(),
      align: "left",
      indent: 0,
      content: [{ text: "" }],
    },
  );
  appendixBlocks.push(heading);
  labelAppendixBlocks(appendixBlocks);

  const cursor = docToTextIndexMap(next).starts[insertAt + 1];
  return {
    doc: normalizeDoc(next),
    selection: { from: cursor, to: cursor },
  };
}

export function insertAppendixSection(doc) {
  const next = cloneDoc(normalizeDoc(doc));
  const appendixBlocks = next.content.filter(isAppendixHeading);
  let insertAt = next.content.length;

  if (!appendixBlocks.length) {
    const heading = {
      type: "h",
      id: createAppendixNodeId(),
      level: 1,
      align: "left",
      indent: 0,
      content: [{ text: "Appendix" }],
    };
    next.content.splice(insertAt, 0, heading);
    appendixBlocks.push(heading);
    insertAt += 1;
  }

  next.content.splice(insertAt, 0,
    {
      type: "h",
      id: createAppendixNodeId(),
      level: 2,
      align: "left",
      indent: 0,
      content: [{ text: "" }],
    },
    emptyParagraph(),
  );
  labelAppendixBlocks(appendixBlocks);

  const cursor = docToTextIndexMap(next).starts[insertAt];
  return {
    doc: normalizeDoc(next),
    selection: { from: cursor, to: cursor },
  };
}

export function getAppendixDeletionTargets(doc, selection) {
  const normalized = normalizeDoc(doc);
  const selected = ensureSelection(selection);
  if (selected.from >= selected.to) return [];

  const content = normalized.content;
  const starts = docToTextIndexMap(normalized).starts;
  const referenceRoles = new Set([
    "references",
    "references-label",
    "reference-source",
    "reference-source-label",
    "formatted-reference-entry",
    "formatted-references-label",
  ]);
  const headingIndexes = content.flatMap((block, index) => isAppendixHeading(block) ? [index] : []);

  return headingIndexes.flatMap((startIndex, appendixIndex) => {
    const heading = content[startIndex];
    const headingLevel = heading.type === "h" ? Number(heading.level) || 1 : 1;
    let endIndex = content.length;
    for (let index = startIndex + 1; index < content.length; index += 1) {
      const block = content[index];
      if (
        isAppendixHeading(block)
        || (block.type === "h" && (Number(block.level) || 1) <= headingLevel)
        || referenceRoles.has(block.semanticRole || "")
      ) {
        endIndex = index;
        break;
      }
    }

    const headingStart = starts[startIndex];
    const headingEnd = headingStart + blockToIndexText(heading).length;
    const contentStart = starts[startIndex + 1] ?? headingEnd;
    const contentEndIndex = endIndex - 1;
    const contentEnd = starts[contentEndIndex] + blockToIndexText(content[contentEndIndex]).length;
    const headingSelected = selected.from <= headingStart && selected.to >= headingEnd;
    const contentSelected = endIndex > startIndex + 1
      && selected.from <= contentStart
      && selected.to >= contentEnd;
    if (!headingSelected && !contentSelected) return [];

    const label = headingIndexes.length === 1 ? "Appendix" : `Appendix ${appendixLetter(appendixIndex)}`;
    return [{ startIndex, endIndex, startOffset: headingStart, label }];
  });
}

export function removeAppendices(doc, selection) {
  const next = cloneDoc(normalizeDoc(doc));
  const targets = getAppendixDeletionTargets(next, selection);
  if (!targets.length) return null;

  const selectionStart = Math.min(...targets.map((target) => target.startOffset));
  targets
    .sort((left, right) => right.startIndex - left.startIndex)
    .forEach(({ startIndex, endIndex }) => next.content.splice(startIndex, endIndex - startIndex));
  labelAppendixBlocks(next.content.filter(isAppendixHeading));

  const updated = normalizeDoc(next);
  const cursor = Math.min(selectionStart, docToIndexedText(updated).length);
  return {
    doc: updated,
    selection: { from: cursor, to: cursor },
  };
}

export function insertImage(doc, selection, image) {
  const block = {
    type: "image",
    id: image.id || (typeof crypto !== "undefined" && crypto.randomUUID ? crypto.randomUUID() : `img_${Math.random().toString(36).slice(2, 9)}`),
    src: String(image.src || ""),
    alt: String(image.alt || ""),
    title: String(image.title || ""),
    caption: String(image.caption || ""),
    width: Math.max(780, Number(image.width) || 780),
    height: Number(image.height) || null,
    rotation: Number(image.rotation) || 0,
    align: image.align || "center",
    wrap: image.wrap || "break-text",
  };

  if (!block.src) {
    return {
      doc: normalizeDoc(doc),
      selection: ensureSelection(selection),
    };
  }

  return insertBlockAfterSelection(doc, selection, block);
}

function insertInlineNode(content, offset, newNode) {
  const source =
    Array.isArray(content) && content.length
      ? content
      : [{ text: "" }];

  const next = [];
  let currentOffset = 0;
  let inserted = false;

  for (const node of source) {
    const nodeLength = inlineNodeIndexLength(node);
    const nodeEnd = currentOffset + nodeLength;

    if (!inserted && isInlineEquation(node)) {
      if (offset <= currentOffset) {
        next.push(newNode);
        inserted = true;
      }

      next.push(node);

      if (!inserted && offset <= nodeEnd) {
        next.push(newNode);
        inserted = true;
      }

      currentOffset = nodeEnd;
      continue;
    }

    const text = String(node?.text || "");

    if (
      !inserted &&
      offset >= currentOffset &&
      offset <= nodeEnd
    ) {
      const localOffset = Math.max(
        0,
        Math.min(
          text.length,
          offset - currentOffset
        )
      );

      const left = text.slice(0, localOffset);
      const right = text.slice(localOffset);

      if (left) {
        next.push({
          text: left,
          marks: node.marks,
        });
      }

      next.push(newNode);

      if (right) {
        next.push({
          text: right,
          marks: node.marks,
        });
      }

      inserted = true;
    } else {
      next.push({ ...node });
    }

    currentOffset = nodeEnd;
  }

  if (!inserted) {
    next.push(newNode);
  }

  return mergeAdjacentRuns(next);
}

export function insertEquation(
  doc,
  selection,
  equation
) {
  const next = cloneDoc(normalizeDoc(doc));
  const sel = ensureSelection(selection);

  const position = splitDocAtTextOffset(
    next,
    sel.from
  );

  const block = next.content[position.blockIndex];

  const inlineEquation = {
    type: "equation",
    id:
      equation.id ||
      (typeof crypto !== "undefined" &&
      crypto.randomUUID
        ? crypto.randomUUID()
        : `eq_${Math.random()
            .toString(36)
            .slice(2, 9)}`),
    display: equation.display === "block" ? "block" : "inline",
    source: String(equation.source || ""),
    ast: equation.ast || {
      type: "row",
      children: [],
    },
  };

  if (
    block &&
    Array.isArray(block.content) &&
    block.type !== "code"
  ) {
    block.content = insertInlineNode(
      block.content,
      position.innerOffset,
      inlineEquation
    );

    const caretPosition = sel.from + 1;

    return {
      doc: normalizeDoc(next),
      selection: {
        from: caretPosition,
        to: caretPosition,
      },
    };
  }

  // When the caret is on a table/image block,
  // create a paragraph for the equation.
  const insertAt = Math.min(
    position.blockIndex + 1,
    next.content.length
  );

  next.content.splice(insertAt, 0, {
    type: "p",
    align: "left",
    indent: 0,
    content: [inlineEquation],
  });

  return {
    doc: normalizeDoc(next),
    selection: sel,
  };
}

export function updateAtomicBlock(
  doc,
  blockId,
  updates
) {
  const next = cloneDoc(normalizeDoc(doc));

  for (
    let blockIndex = 0;
    blockIndex < next.content.length;
    blockIndex++
  ) {
    const block = next.content[blockIndex];

    // Images and legacy top-level objects.
    if (block.id === blockId) {
      const updatedBlock = { ...block, ...updates };
      if (
        block.type === "image"
        && Object.prototype.hasOwnProperty.call(updates, "caption")
        && !Object.prototype.hasOwnProperty.call(updates, "captionContent")
      ) {
        delete updatedBlock.captionContent;
      }
      next.content[blockIndex] = {
        ...updatedBlock,
      };

      return {
        doc: normalizeDoc(next),
      };
    }

    // Inline equations.
    if (Array.isArray(block.content)) {
      const equationIndex =
        block.content.findIndex(
          (node) =>
            isInlineEquation(node) &&
            node.id === blockId
        );

      if (equationIndex >= 0) {
        block.content[equationIndex] = {
          ...block.content[equationIndex],
          ...updates,
          type: "equation",
          display: "inline",
        };

        return {
          doc: normalizeDoc(next),
        };
      }
    }
  }

  return { doc: next };
}

export function moveAtomicBlock(doc, blockId, targetBlockId, after = false) {
  const next = cloneDoc(normalizeDoc(doc));
  const sourceIndex = next.content.findIndex((block) =>
    block.id === blockId && ["image", "table"].includes(block.type)
  );
  if (sourceIndex < 0) return { doc: next };
  if (targetBlockId === blockId) return { doc: next };

  const [source] = next.content.splice(sourceIndex, 1);
  if (targetBlockId == null) {
    next.content.push(source);
    return { doc: normalizeDoc(next) };
  }

  const targetIndex = next.content.findIndex((block) => block.id === targetBlockId);
  if (targetIndex < 0) {
    next.content.splice(sourceIndex, 0, source);
    return { doc: normalizeDoc(next) };
  }

  next.content.splice(targetIndex + (after ? 1 : 0), 0, source);
  return { doc: normalizeDoc(next) };
}

export function moveAtomicBlockToTextOffset(doc, blockId, targetBlockId, offset) {
  const next = cloneDoc(normalizeDoc(doc));
  const sourceIndex = next.content.findIndex((block) =>
    block.id === blockId && ["image", "table"].includes(block.type)
  );
  if (sourceIndex < 0 || targetBlockId === blockId) return { doc: next };

  const [source] = next.content.splice(sourceIndex, 1);
  const targetIndex = next.content.findIndex((block) => block.id === targetBlockId);
  if (targetIndex < 0) {
    next.content.splice(sourceIndex, 0, source);
    return { doc: normalizeDoc(next) };
  }

  const target = next.content[targetIndex];
  if (!["p", "h"].includes(target.type)) {
    next.content.splice(sourceIndex, 0, source);
    return { doc: normalizeDoc(next) };
  }

  const content = Array.isArray(target.content) ? target.content : [];
  const contentLength = content.reduce((length, item) => length + inlineNodeIndexLength(item), 0);
  let remaining = Math.max(0, Math.min(contentLength, Number(offset) || 0));
  const beforeContent = [];
  const afterContent = [];

  for (const item of content) {
    const length = inlineNodeIndexLength(item);
    if (remaining >= length) {
      beforeContent.push(item);
      remaining -= length;
      continue;
    }
    if (remaining <= 0) {
      afterContent.push(item);
      continue;
    }

    const text = String(item.text || "");
    beforeContent.push({ ...item, text: text.slice(0, remaining) });
    afterContent.push({ ...item, text: text.slice(remaining) });
    remaining = 0;
  }

  const createSplitId = () => (
    typeof crypto !== "undefined" && crypto.randomUUID
      ? crypto.randomUUID()
      : `split_${Date.now()}_${Math.random().toString(36).slice(2, 9)}`
  );
  const replacement = [];
  if (beforeContent.length) {
    replacement.push({ ...target, content: beforeContent });
  }
  replacement.push(source);
  if (afterContent.length) {
    replacement.push({
      ...target,
      ...(!beforeContent.length && target.id ? { id: target.id } : { id: createSplitId() }),
      content: afterContent,
    });
  } else if (!beforeContent.length) {
    replacement.push({ ...target, content: [{ text: "" }] });
  }

  next.content.splice(targetIndex, 1, ...replacement);
  return { doc: normalizeDoc(next) };
}

export function removeAtomicBlock(
  doc,
  blockId
) {
  const next = cloneDoc(
    normalizeDoc(doc)
  );

  // Top-level images and old block equations.
  next.content =
    next.content.filter(
      (block) =>
        block.id !== blockId
    );

  // Inline equations inside paragraphs/headings/lists.
  for (const block of next.content) {
    if (!Array.isArray(block.content)) {
      continue;
    }

    block.content =
      block.content.filter(
        (node) =>
          !(
            isInlineEquation(node) &&
            node.id === blockId
          )
      );

    block.content =
      mergeAdjacentRuns(
        block.content
      );
  }

  if (!next.content.length) {
    next.content = [
      emptyParagraph(),
    ];
  }

  return {
    doc: normalizeDoc(next),
  };
}

function insertIntoRuns(runs, offset, text) {
  const source = Array.isArray(runs) && runs.length ? runs : [{ text: "" }];

  const next = [];
  let currentOffset = 0;
  let inserted = false;

  for (const run of source) {
    const runText = String(run.text || "");
    const runEnd = currentOffset + runText.length;

    if (!inserted && offset >= currentOffset && offset <= runEnd) {
      const localOffset = offset - currentOffset;

      const left = runText.slice(0, localOffset);
      const right = runText.slice(localOffset);

      if (left) {
        next.push({
          text: left,
          marks: run.marks,
        });
      }

      next.push({
        text,
        marks: run.marks,
      });

      if (right) {
        next.push({
          text: right,
          marks: run.marks,
        });
      }

      inserted = true;
    } else {
      next.push({ ...run });
    }

    currentOffset = runEnd;
  }

  if (!inserted) {
    next.push({ text });
  }

  return mergeAdjacentRuns(next);
}

export function insertText(doc, selection, text) {
  const next = cloneDoc(normalizeDoc(doc));
  const sel = ensureSelection(selection);

  if (!text) {
    return { doc: next, selection: sel };
  }

  const position = splitDocAtTextOffset(next, sel.from);
  const block = next.content[position.blockIndex];

  if (!block || !Array.isArray(block.content)) {
    return { doc: next, selection: sel };
  }

  block.content = insertIntoRuns(
    block.content,
    position.innerOffset,
    text
  );

  return {
    doc: normalizeDoc(next),
    selection: {
      from: sel.from + text.length,
      to: sel.from + text.length,
    },
  };
}

export function insertLayoutBreak(doc, selection, kind) {
  if (kind === "text") return insertText(doc, selection, "\n");
  if (kind !== "page" && kind !== "column") throw new Error(`Unsupported layout break: ${kind}`);

  const next = cloneDoc(normalizeDoc(doc));
  const sel = ensureSelection(selection);
  const position = splitDocAtTextOffset(next, sel.from);
  const block = next.content[position.blockIndex];
  if (!block || !Array.isArray(block.content)) throw new Error("Place the cursor in a text paragraph to insert a break.");

  block.attrs = { ...(block.attrs || {}), breakBefore: kind };
  return { doc: normalizeDoc(next), selection: sel };
}
