// components/pdp-rich-editor/RichEditor.js
"use client";
import "./RichEditor.css";
import React, { useEffect, useRef, useState } from "react";
import { defaultDoc, docToPlainText, docToIndexedText, inlineNodeIndexLength, splitDocAtTextOffset, cloneDoc, normalizeDoc } from "./core/core";
import { getSelectionOffsets, setSelectionOffsets, getRangeRectSafe } from "./utils/selection-dom";
import { getLinkRangeAtPos } from "./utils/helpers";
import { parseTabularText, generateTabularHTML } from "./table/tableClipboard";

import {
  indentBlock,
  toggleInlineMark,
  setBlockType,
  setSemanticRole,
  toggleList,
  setLink,
  unsetLink,
  setAlign,
  setColor,
  setHighlight,
  setFontSize,
  insertTable,
  insertImage,
  insertEquation,
  insertText,
  updateAtomicBlock,
  removeAtomicBlock,
} from "./core/commands";

import { docToEditableHTML, htmlToDoc, getTableHeaderPresentation } from "./core/conversion";
import {
  insertTableRow as txInsertTableRow,
  deleteTableRow as txDeleteTableRow,
  insertTableColumn as txInsertTableColumn,
  deleteTableColumn as txDeleteTableColumn,
  deleteTable as txDeleteTable,
  setTableTheme as txSetTableTheme,
  setTableHeaderColor as txSetTableHeaderColor,
  setTableCellAlignment as txSetTableCellAlignment,
  setTableRowAlignment as txSetTableRowAlignment,
  setTableColumnAlignment as txSetTableColumnAlignment,
  setEntireTableAlignment as txSetEntireTableAlignment,
  mergeTableCells as txMergeTableCells,
  splitTableCell as txSplitTableCell,
} from "./table/tableCommands";

import useRichEditorState from "./hooks/useRichEditorState";
import useRichEditorHistory from "./hooks/useRichEditorHistory";
import useRichEditorUI from "./hooks/useRichEditorUI";

import Toolbar from "./components/toolbar/Toolbar";
import LinkModal from "./components/modals/LinkModal";
import TablePopup from "./components/modals/TablePopup";
import ImageModal, { validateImage } from "./components/modals/ImageModal";
import ImageToolbar from "./components/modals/ImageToolbar";
import EquationModal from "./components/modals/EquationModal";
import SymbolPopup from "./components/modals/SymbolPopup";
import ColorPickerPopup from "./components/modals/ColorPickerPopup";
import Editor from "./components/Editor";
import EditorFooter from "./components/EditorFooter";
import { CellAlignGridIcon } from "./components/icons";
import { uploadCmsAsset } from "@/services/cms.service";

async function defaultUploadImage(file) {
  const result = await uploadCmsAsset(file);
  const resolvedUrl = result?.url || result?.rawUrl;
  if (!resolvedUrl) {
    throw new Error("Upload succeeded but no image URL was returned.");
  }
  return {
    src: resolvedUrl,
    url: resolvedUrl,
    width: 780,
  };
}

function countWords(doc) {
  const plainText = docToPlainText(doc);
  return plainText
    .trim()
    .split(/\s+/)
    .filter((word) => word.length > 0).length;
}

function rgbToHex(value, fallback = "#111827") {
  const s = String(value || "").trim();
  if (!s || s === "transparent" || /^rgba?\(\s*0\s*,\s*0\s*,\s*0\s*,\s*0\s*\)$/i.test(s)) return fallback;
  if (/^#[0-9a-f]{6}$/i.test(s)) return s.toLowerCase();
  if (/^#[0-9a-f]{3}$/i.test(s)) {
    return `#${s[1]}${s[1]}${s[2]}${s[2]}${s[3]}${s[3]}`.toLowerCase();
  }

  const match = s.match(/^rgba?\((\d+)\s*,\s*(\d+)\s*,\s*(\d+)/i);
  if (!match) return fallback;
  const toHex = (n) => Number(n).toString(16).padStart(2, "0");
  return `#${toHex(match[1])}${toHex(match[2])}${toHex(match[3])}`.toLowerCase();
}

function normalizePx(value, fallback = "16px") {
  const s = String(value || "").trim().toLowerCase();
  if (/^\d+(?:\.\d+)?px$/.test(s)) return `${Math.round(parseFloat(s))}px`;
  if (/^\d+(?:\.\d+)?$/.test(s)) return `${Math.round(parseFloat(s))}px`;
  return fallback;
}

function clamp(n, min, max) {
  return Math.max(min, Math.min(max, n));
}

function getPasteTableHTML(htmlData, plainText) {
  if (!htmlData) return "";

  const parser = new DOMParser();
  const parsedDoc = parser.parseFromString(htmlData, "text/html");
  const body = parsedDoc.body;
  const tables = Array.from(body.querySelectorAll("table"));

  if (tables.length !== 1) return "";

  const tableEl = tables[0];
  const rows = Array.from(tableEl.querySelectorAll("tr")).filter(
    (row) => row.closest("table") === tableEl
  );
  const cells = Array.from(tableEl.querySelectorAll("td,th")).filter(
    (cell) => cell.closest("table") === tableEl
  );
  const cellCount = cells.length;

  if (!rows.length || !cellCount) return "";
  if (isWordLayoutTable(tableEl, rows, cells)) return "";

  const bodyText = (body.textContent || "").replace(/\s+/g, " ").trim();
  const tableText = (tableEl.textContent || "").replace(/\s+/g, " ").trim();
  const tableContainsMostText =
    bodyText && tableText && tableText.length / Math.max(bodyText.length, 1) > 0.9;
  const nonTableElements = Array.from(body.children).filter(
    (element) => element !== tableEl && (element.textContent || "").trim()
  );
  const hasMultiColumnRow = rows.some((row) => directRowCells(row).length > 1);
  const plainMatrix = parseTabularText(plainText);
  const plainLooksTabular = plainMatrix.length > 0;

  if (tableContainsMostText && nonTableElements.length === 0 && ((hasMultiColumnRow && cellCount >= 2) || (plainLooksTabular && hasMultiColumnRow))) {
    return tableEl.outerHTML;
  }

  return "";
}

function cleanPastedText(value) {
  return String(value || "")
    .replace(/[\u00B6\u00A6\u007C\u2758\u2775\u23D0\u2502\u2503\u2506\u2507\u2588\u258C\u2590\uFFE8]/g, "")
    .replace(/[\u200B\u200C\u200D\u2060\uFEFF]/g, "");
}

function isEmptyPasteBlock(element) {
  const text = cleanPastedText(element.textContent || "")
    .replace(/\u00A0/g, " ")
    .replace(/\s+/g, "")
    .trim();
  const hasContent = element.querySelector("img, table, iframe, math, svg");

  return !hasContent && !text;
}

function keepPasteStyleProperty(property, value) {
  const prop = String(property || "").toLowerCase();
  const val = String(value || "").trim();

  if (!val || prop.startsWith("mso-")) return false;

  return [
    "color",
    "background-color",
    "font-family",
    "font-size",
    "font-weight",
    "font-style",
    "line-height",
    "text-decoration",
    "text-align",
    "margin",
    "margin-top",
    "margin-right",
    "margin-bottom",
    "margin-left",
  ].includes(prop);
}

function cleanPastedStyle(styleValue) {
  return String(styleValue || "")
    .split(";")
    .map((item) => item.trim())
    .filter(Boolean)
    .filter((item) => {
      const separator = item.indexOf(":");
      if (separator === -1) return false;

      return keepPasteStyleProperty(
        item.slice(0, separator),
        item.slice(separator + 1)
      );
    })
    .join(";");
}

function markPastedBlockRoles(parsedDoc) {
  parsedDoc.querySelectorAll("p, div, h1, h2, h3, h4, h5, h6").forEach((element) => {
    const tag = element.tagName?.toLowerCase() || "";
    const className = String(element.getAttribute("class") || "").toLowerCase();
    const styleText = String(element.getAttribute("style") || "").toLowerCase();
    const text = cleanPastedText(element.textContent || "").replace(/\s+/g, " ").trim();

    if (!text) return;

    if (/^h[1-6]$/.test(tag)) {
      element.setAttribute("data-paste-heading", tag.slice(1));
      return;
    }

    if (/\bmso(title|subtitle)\b/.test(className)) {
      element.setAttribute("data-paste-heading", "1");
      return;
    }

    const headingMatch = className.match(/\bmsoheading([1-6])\b/);
    if (headingMatch) {
      element.setAttribute("data-paste-heading", headingMatch[1]);
      return;
    }

    const styleHeadingMatch = styleText.match(/mso-style-name:\s*["']?heading\s*([1-6])/i);
    if (styleHeadingMatch) {
      element.setAttribute("data-paste-heading", styleHeadingMatch[1]);
    }
  });
}

function elementHasVisibleChildren(element) {
  return Array.from(element.childNodes || []).some((child) => {
    if (child.nodeType === Node.TEXT_NODE) {
      return cleanPastedText(child.nodeValue || "").trim() !== "";
    }

    return child.nodeType === Node.ELEMENT_NODE && !isEmptyPasteBlock(child);
  });
}

function cellContentAsPasteBlocks(parsedDoc, cell) {
  const fragment = parsedDoc.createDocumentFragment();
  const children = Array.from(cell.childNodes || []);
  const hasBlockChild = children.some(
    (child) =>
      child.nodeType === Node.ELEMENT_NODE &&
      /^(p|div|h[1-6]|ul|ol|pre|blockquote|figure)$/i.test(child.tagName || "")
  );

  if (hasBlockChild) {
    children.forEach((child) => fragment.appendChild(child.cloneNode(true)));
    return fragment;
  }

  const paragraph = parsedDoc.createElement("p");
  children.forEach((child) => paragraph.appendChild(child.cloneNode(true)));

  if (elementHasVisibleChildren(paragraph)) {
    fragment.appendChild(paragraph);
  }

  return fragment;
}

function directRowCells(row) {
  return Array.from(row.children || []).filter((child) => {
    const tag = child.tagName?.toLowerCase();
    return tag === "td" || tag === "th";
  });
}

function pasteCellText(cell) {
  return cleanPastedText(cell.textContent || "")
    .replace(/\u00A0/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function hasWordTableMarker(table) {
  const markerText = [
    table.getAttribute("class"),
    table.getAttribute("style"),
    table.getAttribute("border"),
    table.getAttribute("cellspacing"),
    table.getAttribute("cellpadding"),
  ]
    .filter(Boolean)
    .join(" ")
    .toLowerCase();

  return /\bmso|msonormaltable|mso-table|mso-yfti|mso-padding|mso-cellspacing/.test(markerText);
}

function isWordLayoutTable(table, rows, cells) {
  if (!cells.length) return false;

  const directCellRows = rows.map(directRowCells).filter((rowCells) => rowCells.length > 0);
  if (!directCellRows.length) return false;

  const maxColumns = Math.max(...directCellRows.map((rowCells) => rowCells.length));
  const hasHeaderCells = cells.some((cell) => cell.tagName?.toLowerCase() === "th");
  const nonEmptyCells = cells.filter((cell) => pasteCellText(cell)).length;
  const emptyRatio = 1 - nonEmptyCells / Math.max(cells.length, 1);
  const hasWordMarker = hasWordTableMarker(table);
  const hasNestedBlockContent = cells.some((cell) =>
    cell.querySelector("p, div, h1, h2, h3, h4, h5, h6, ul, ol, blockquote")
  );

  if (maxColumns <= 1) return true;

  return (
    hasWordMarker &&
    !hasHeaderCells &&
    hasNestedBlockContent &&
    maxColumns <= 3 &&
    (directCellRows.length >= 4 || emptyRatio >= 0.35)
  );
}

function unwrapWordLayoutTables(parsedDoc) {
  parsedDoc.querySelectorAll("table").forEach((table) => {
    const rows = Array.from(table.querySelectorAll("tr")).filter(
      (row) => row.closest("table") === table
    );
    const cells = Array.from(table.querySelectorAll("td,th")).filter(
      (cell) => cell.closest("table") === table
    );

    if (!isWordLayoutTable(table, rows, cells)) return;

    const replacement = parsedDoc.createDocumentFragment();
    cells.forEach((cell) => {
      replacement.appendChild(cellContentAsPasteBlocks(parsedDoc, cell));
    });

    if (replacement.childNodes.length) {
      table.replaceWith(replacement);
    }
  });
}

function cleanPastedHTML(html) {
  if (!html) return "";

  const parser = new DOMParser();
  const parsedDoc = parser.parseFromString(
    String(html)
      .replace(/<!--[\s\S]*?-->/g, "")
      .replace(/<o:p>\s*<\/o:p>/gi, "")
      .replace(/<\/?o:p[^>]*>/gi, ""),
    "text/html"
  );

  parsedDoc
    .querySelectorAll("script, style, meta, link, xml")
    .forEach((node) => node.remove());

  markPastedBlockRoles(parsedDoc);
  unwrapWordLayoutTables(parsedDoc);

  parsedDoc
    .querySelectorAll("*")
    .forEach((element) => {
      Array.from(element.attributes || []).forEach((attr) => {
        const name = attr.name.toLowerCase();

        if (name === "style") {
          const cleanedStyle = cleanPastedStyle(attr.value);
          if (cleanedStyle) {
            element.setAttribute("style", cleanedStyle);
          } else {
            element.removeAttribute("style");
          }
          return;
        }

        if (
          name === "href" ||
          name === "src" ||
          name === "rowspan" ||
          name === "colspan" ||
          name === "data-paste-heading"
        ) {
          return;
        }

        element.removeAttribute(attr.name);
      });
    });

  const walker = parsedDoc.createTreeWalker(parsedDoc.body, NodeFilter.SHOW_TEXT);
  const textNodes = [];

  while (walker.nextNode()) {
    textNodes.push(walker.currentNode);
  }

  textNodes.forEach((node) => {
    node.nodeValue = cleanPastedText(node.nodeValue);
  });

  parsedDoc
    .querySelectorAll("p, div, span, h1, h2, h3, h4, h5, h6")
    .forEach((element) => {
      if (isEmptyPasteBlock(element)) {
        element.remove();
      }
    });

  return parsedDoc.body.innerHTML;
}

/** ---------- MAIN COMPONENT ---------- */

export default function RichEditor({
  value,
  onChange,
  onHTMLChange,
  onUploadImage,
  placeholder = "Write…",
  disabled = false,
  showFooter = true,
  className,
  style,
}) {
  const emptyActiveMarks = {
    b: false,
    i: false,
    u: false,
    s: false,
    sub: false,
    sup: false,
    a: false,
  };
  const NONE_VALUE = "__none__";

  const editorState = useRichEditorState(value);
  const history = useRichEditorHistory();
  const ui = useRichEditorUI();

  const { rootRef, wrapRef, docRef, selectionRef, selectionSnapshotRef } = editorState;
  const { lastHistoryAtRef, pushHistory } = history;
  const { linkInputRef, tableRowsInputRef, tableColsInputRef } = ui;
  const { setLinkUI, setTableUI, setImageUI, setEquationUI, setSymbolUI } = ui;

  const [selectedBlockId, setSelectedBlockId] = useState(null);
  const [selectedBlockType, setSelectedBlockType] = useState(null);

  const equationInsertSelectionRef = useRef(null);
  const hoveredTableRef = useRef(null);
  const tableHoverCloseTimerRef = useRef(null);
  const [tableHoverUI, setTableHoverUI] = useState({
    open: false,
    rowIndex: 0,
    colIndex: 0,
    topX: 0,
    topY: 0,
    leftX: 0,
    leftY: 0,
    isHeader: false,
  });
  const [tableMenuOpen, setTableMenuOpen] = useState({ top: false, left: false });

  useEffect(() => {
    const el = rootRef.current;
    if (!el) return;
    el.innerHTML = docToEditableHTML(docRef.current);
  }, []);

  useEffect(() => {
    ui.setWordCount(countWords(editorState.doc));
  }, [editorState.doc]);

  useEffect(() => {
    if (ui.linkUI.open) {
      setTimeout(() => linkInputRef.current?.focus(), 0);
    }
  }, [ui.linkUI.open, linkInputRef]);

  useEffect(() => {
    if (ui.tableUI.open) {
      setTimeout(() => tableRowsInputRef.current?.focus(), 0);
    }
  }, [ui.tableUI.open, tableRowsInputRef]);

  useEffect(() => {
    const onDocMouseDown = (event) => {
      const wrap = wrapRef.current;
      if (!wrap?.contains(event.target)) {
        setLinkUI((prev) => ({ ...prev, open: false }));
        setTableUI((prev) => ({ ...prev, open: false }));
        setSymbolUI((prev) => ({ ...prev, open: false }));
        setTableMenuOpen({ top: false, left: false });
      } else if (!event.target?.closest?.(".re-table-plus-wrap") && !event.target?.closest?.(".re-table-action-menu")) {
        setTableMenuOpen({ top: false, left: false });
      }
    };

    document.addEventListener("mousedown", onDocMouseDown);
    return () => {
      document.removeEventListener("mousedown", onDocMouseDown);
      clearTimeout(tableHoverCloseTimerRef.current);
    };
  }, [setLinkUI, setTableUI, setSymbolUI, wrapRef]);

  const emitDoc = (nextDoc) => editorState.emitDoc(nextDoc, onChange, onHTMLChange);

  const insertPlainTextAtSelection = (text) => {
    const selection = window.getSelection();
    if (!selection || selection.rangeCount === 0) return false;
    const range = selection.getRangeAt(0);
    range.deleteContents();
    const node = document.createTextNode(String(text || ""));
    range.insertNode(node);
    range.setStartAfter(node);
    range.collapse(true);
    selection.removeAllRanges();
    selection.addRange(range);
    return true;
  };

  const uploadAndInsertImage = async (file, metadata = {}) => {
    if (!file) return;

    setImageUI((previous) => ({
      ...previous,
      uploading: true,
      error: "",
    }));

    try {
      validateImage(file);

      const uploader = typeof onUploadImage === "function" ? onUploadImage : defaultUploadImage;
      const uploaded = await uploader(file);
      const resolvedSrc = typeof uploaded === "string" ? uploaded : (uploaded?.src || uploaded?.url || uploaded?.rawUrl || "");

      if (!resolvedSrc) {
        throw new Error("Failed to get image URL after upload.");
      }

      applyTx((doc, selection) =>
        insertImage(doc, selection, {
          ...(typeof uploaded === "object" ? uploaded : {}),
          src: resolvedSrc,
          alt: metadata.alt || "",
          caption: metadata.caption || "",
          width: Math.max(780, metadata.width || uploaded?.width || 780),
          align: metadata.align || "center",
          wrap: metadata.wrap || "break-text",
        })
      );

      setImageUI({
        open: false,
        file: null,
        src: "",
        alt: "",
        caption: "",
        width: 780,
        align: "center",
        wrap: "break-text",
        uploading: false,
        error: "",
      });
    } catch (error) {
      setImageUI((previous) => ({
        ...previous,
        uploading: false,
        error: error.message || "Image upload failed",
      }));
    }
  };

  const getActiveCodeElement = () => {
    const selection = window.getSelection();
    if (!selection || selection.rangeCount === 0) return null;
    const node = selection.anchorNode?.nodeType === Node.ELEMENT_NODE
      ? selection.anchorNode
      : selection.anchorNode?.parentElement;
    return node?.closest?.("pre, code") || null;
  };

  const openEquationModal = () => {
    editorState.captureSelectionSnapshot();

    const savedSelection =
      selectionSnapshotRef.current ||
      selectionRef.current ||
      {
        from: 0,
        to: 0,
      };

    equationInsertSelectionRef.current = {
      from: Number.isFinite(
        savedSelection.from
      )
        ? savedSelection.from
        : 0,

      to: Number.isFinite(
        savedSelection.to
      )
        ? savedSelection.to
        : Number.isFinite(
            savedSelection.from
          )
          ? savedSelection.from
          : 0,
    };

    ui.setEquationUI((previous) => ({
      ...previous,
      open: true,
      editingId: null,
    }));
  };

  const selectEntireEditor = () => {
    const editorElement = rootRef.current;

    if (!editorElement) {
      return false;
    }

    const liveDocument = htmlToDoc(
      editorElement.innerHTML
    );

    const totalLength =
      docToIndexedText(
        liveDocument
      ).length;

    setSelectionOffsets(
      editorElement,
      0,
      totalLength
    );

    const selectedOffsets = {
      from: 0,
      to: totalLength,
    };

    const rect =
      getRangeRectSafe(
        editorElement
      );

    selectionRef.current =
      selectedOffsets;

    selectionSnapshotRef.current = {
      ...selectedOffsets,
      rect,
    };

    /*
     * Clear individually selected image/equation state.
     * Otherwise Backspace may delete only that one object.
     */
    editorElement
      .querySelectorAll(".is-selected")
      .forEach((element) =>
        element.classList.remove(
          "is-selected"
        )
      );

    setSelectedBlockId(null);
    setSelectedBlockType(null);

    return true;
  };

  const isEntireEditorSelected = () => {
    const editorElement = rootRef.current;
    const selection = window.getSelection();

    if (
      !editorElement ||
      !selection ||
      selection.rangeCount === 0 ||
      selection.isCollapsed
    ) {
      return false;
    }

    const liveDocument = htmlToDoc(editorElement.innerHTML);
    const totalLength = docToIndexedText(liveDocument).length;
    const selectedOffsets = getSelectionOffsets(editorElement);

    const isFullByOffsets =
      selectedOffsets.from === 0 &&
      selectedOffsets.to >= Math.max(0, totalLength - 5);

    const range = selection.getRangeAt(0);
    const firstChild = editorElement.firstChild;
    const lastChild = editorElement.lastChild;

    const isFullByDOM =
      Boolean(range) &&
      (range.startContainer === editorElement ||
        (firstChild && (firstChild.contains(range.startContainer) || range.startContainer === firstChild))) &&
      (range.endContainer === editorElement ||
        (lastChild && (lastChild.contains(range.endContainer) || range.endContainer === lastChild)));

    const containsAllNodes =
      Boolean(firstChild) &&
      Boolean(lastChild) &&
      selection.containsNode(firstChild, true) &&
      selection.containsNode(lastChild, true);

    return isFullByOffsets || isFullByDOM || containsAllNodes;
  };

  const clearEntireEditor = () => {
    applyTx(() => ({
      doc: defaultDoc(),
      selection: {
        from: 0,
        to: 0,
      },
    }));

    hoveredTableRef.current = null;
    setSelectedBlockId(null);
    setSelectedBlockType(null);

    setTableHoverUI((previousState) => ({
      ...previousState,
      open: false,
    }));

    setTableMenuOpen({
      top: false,
      left: false,
    });
  };

  const syncTableUIFromCell = (cell, table) => {
    const wrap = wrapRef.current;
    const root = rootRef.current;
    if (!wrap || !root || !cell || !table || !root.contains(table)) return;

    const rowEl = cell.parentElement;
    const rows = Array.from(table.rows || []);
    const rowIndex = Math.max(0, rows.indexOf(rowEl));
    const colIndex = Math.max(0, Array.from(rowEl?.children || []).indexOf(cell));
    const wrapRect = wrap.getBoundingClientRect();
    const cellRect = cell.getBoundingClientRect();
    const tableRect = table.getBoundingClientRect();

    hoveredTableRef.current = table;
    setTableHoverUI({
      open: true,
      rowIndex,
      colIndex,
      topX: clamp(cellRect.left - wrapRect.left + (cellRect.width / 2), 16, Math.max(16, wrapRect.width - 16)),
      topY: Math.max(12, tableRect.top - wrapRect.top),
      leftX: Math.max(12, tableRect.left - wrapRect.left),
      leftY: clamp(cellRect.top - wrapRect.top + (cellRect.height / 2), 16, Math.max(16, wrapRect.height - 16)),
      isHeader: rowIndex === 0 || cell.tagName?.toLowerCase() === "th",
    });
  };

  const getPopupPositionFromRect = (rect, preferred = "bottom") => {
    const wrap = wrapRef.current;
    if (!wrap) return { x: 16, y: 60 };

    const wrapRect = wrap.getBoundingClientRect();
    const toolbar = wrap.querySelector(".re-toolbar");
    const toolbarHeight = toolbar ? toolbar.offsetHeight : 48;
    const minTop = toolbarHeight + 12;
    const width = 340;

    if (!rect) {
      const linkBtn = wrap.querySelector('[title="Link"]');
      if (linkBtn) {
        const btnRect = linkBtn.getBoundingClientRect();
        const rawX = btnRect.left - wrapRect.left;
        const x = clamp(rawX, 12, Math.max(12, wrapRect.width - width - 12));
        return { x, y: minTop };
      }
      return {
        x: clamp(16, 12, Math.max(12, wrapRect.width - width - 12)),
        y: minTop,
      };
    }

    const rawX = rect.left - wrapRect.left + rect.width / 2 - width / 2;
    const x = clamp(rawX, 12, Math.max(12, wrapRect.width - width - 12));

    const belowY = Math.max(minTop, rect.bottom - wrapRect.top + 8);
    const aboveY = Math.max(minTop, rect.top - wrapRect.top - 140);
    const y = preferred === "top" ? aboveY : belowY;

    return { x, y };
  };

  const applyTx = (txFn, opts = {}) => {
    const el = rootRef.current;
    if (!el) return;

    const liveDoc = htmlToDoc(el.innerHTML);
    docRef.current = liveDoc;

    const sel = opts.selection || editorState.getBestSelection();
    selectionRef.current = sel;

    const prev = liveDoc;
    const result = txFn(prev, sel);
    const next = result?.doc ? result.doc : prev;
    const nextSel = result?.selection || sel;

    if (!opts.skipHistory) pushHistory(prev, sel);

    const html = docToEditableHTML(next);
    el.innerHTML = html;
    setSelectionOffsets(el, nextSel.from, nextSel.to);

    emitDoc(next);
    el.focus();
    refreshUIFromDOMSelection();
  };

  const undo = () => {
    history.undo(rootRef, docRef, selectionRef, emitDoc, onChange, onHTMLChange);
    refreshUIFromDOMSelection();
  };

  const redo = () => {
    history.redo(rootRef, docRef, selectionRef, emitDoc, onChange, onHTMLChange);
    refreshUIFromDOMSelection();
  };

  function getSelectionInlineMarks(doc, selection) {
    const blocks = Array.isArray(doc?.content) ? doc.content : [];
    let abs = 0;
    const from = Number.isFinite(selection?.from) ? selection.from : 0;
    const to = Number.isFinite(selection?.to) ? selection.to : from;
    const probeStart = Math.min(from, to);
    const probeEnd = Math.max(from, to);

    const checkRuns = (runs = []) => {
      let runAbs = abs;
      let matchedMarks = null;

      for (const run of runs) {
        const len = inlineNodeIndexLength(run);
        const runStart = runAbs;
        const runEnd = runAbs + len;
        runAbs = runEnd;

        const overlaps = probeStart === probeEnd
          ? (probeStart >= runStart && probeStart <= runEnd)
          : (probeStart < runEnd && probeEnd > runStart);

        if (overlaps) {
          const marks = Array.isArray(run?.marks) ? run.marks : [];
          if (matchedMarks === null) {
            matchedMarks = marks;
          } else {
            matchedMarks = matchedMarks.filter((m) =>
              marks.some((rm) => (m.type === "a" ? rm.type === "a" && rm.href === m.href : rm.type === m.type))
            );
          }
        }
      }

      abs = runAbs;
      return matchedMarks;
    };

    for (const b of blocks) {
      if (b.type === "table") {
        for (const r of b.rows || []) {
          for (const c of r.cells || []) {
            const cellMarks = checkRuns(c.content || []);
            if (cellMarks !== null) return cellMarks;
            abs += 1;
          }
          abs += 1;
        }
      } else {
        const blockMarks = checkRuns(b.content || []);
        if (blockMarks !== null) return blockMarks;
      }
      abs += 1;
    }

    return [];
  }

  function refreshUIFromDOMSelection() {
    const root = rootRef.current;
    if (!root) return;

    const sel = editorState.getBestSelection();
    selectionRef.current = sel;

    const curDoc = htmlToDoc(root.innerHTML);
    docRef.current = curDoc;

    const domSel = window.getSelection();
    let currentBlock = null;
    let anchorNode = domSel?.anchorNode;

    if (anchorNode) {
      const el = anchorNode.nodeType === Node.ELEMENT_NODE ? anchorNode : anchorNode.parentElement;
      const bEl = el?.closest("p, h1, h2, h3, pre, li, td, th, figure, [data-re-node]");
      if (bEl) {
        const semanticRole = bEl.getAttribute("data-semantic-role");
        const tag = bEl.tagName.toLowerCase();
        if (semanticRole) currentBlock = { type: `role:${semanticRole}` };
        else if (tag === "h1") currentBlock = { type: "h1" };
        else if (tag === "h2") currentBlock = { type: "h2" };
        else if (tag === "h3") currentBlock = { type: "h3" };
        else if (tag === "pre") currentBlock = { type: "code" };
        else if (tag === "li") {
          const listTag = bEl.parentElement?.tagName?.toLowerCase();
          currentBlock = { type: listTag === "ol" ? "ol" : "ul" };
        } else {
          currentBlock = { type: "p" };
        }

        const alignVal = bEl.style?.textAlign || "left";
        ui.setAlignState(alignVal);
      }
    }

    ui.setFormat(currentBlock?.type || "p");

    let computedColor = "#111827";
    let computedHighlight = NONE_VALUE;
    let computedFontSize = "16px";

    if (anchorNode) {
      const el = anchorNode.nodeType === Node.ELEMENT_NODE ? anchorNode : anchorNode.parentElement;
      if (el && root.contains(el)) {
        const cs = window.getComputedStyle(el);
        computedColor = rgbToHex(cs.color, "#111827");
        const bg = cs.backgroundColor;
        if (bg && bg !== "transparent" && !/^rgba?\(\s*0\s*,\s*0\s*,\s*0\s*,\s*0\s*\)$/i.test(bg)) {
          computedHighlight = rgbToHex(bg, NONE_VALUE);
        }
        computedFontSize = normalizePx(cs.fontSize, "16px");
      }
    }

    ui.setColorState(computedColor);
    ui.setHighlightState(computedHighlight);
    ui.setFontSizeState(computedFontSize);

    const activeMarks = getSelectionInlineMarks(curDoc, sel);
    ui.setActiveMarks({
      b: activeMarks.some((m) => m.type === "b"),
      i: activeMarks.some((m) => m.type === "i"),
      u: activeMarks.some((m) => m.type === "u"),
      s: activeMarks.some((m) => m.type === "s"),
      sub: activeMarks.some((m) => m.type === "sub"),
      sup: activeMarks.some((m) => m.type === "sup"),
      a: activeMarks.some((m) => m.type === "a"),
    });
  }

  const openLinkModal = () => {
    const root = rootRef.current;
    let liveSelection = null;
    let liveRange = null;

    if (root && editorState.isSelectionInside()) {
      const browserSelection = window.getSelection();
      if (browserSelection && browserSelection.rangeCount > 0) {
        const range = browserSelection.getRangeAt(0);
        if (!range.collapsed && root.contains(range.startContainer) && root.contains(range.endContainer)) {
          liveRange = range.cloneRange();
        }
      }

      liveSelection = getSelectionOffsets(root);
      if (liveSelection && liveSelection.from < liveSelection.to) {
        const text = docToIndexedText(htmlToDoc(root.innerHTML));
        if (liveSelection.to <= text.length) {
          const selectedText = text.slice(liveSelection.from, liveSelection.to);
          if (selectedText.length > 1 && selectedText.endsWith(" ") && !selectedText.trim().includes(" ")) {
            liveSelection = { from: liveSelection.from, to: liveSelection.to - 1 };
          }
        }
        selectionRef.current = liveSelection;
        selectionSnapshotRef.current = { ...liveSelection, rect: getRangeRectSafe(root) };
      }
    }

    if (!liveSelection || liveSelection.from >= liveSelection.to) {
      editorState.captureSelectionSnapshot();
    }

    const savedSelection =
      (liveSelection && liveSelection.from !== liveSelection.to
        ? liveSelection
        : null) ||
      (selectionSnapshotRef.current && selectionSnapshotRef.current.from !== selectionSnapshotRef.current.to
        ? selectionSnapshotRef.current
        : null) ||
      (editorState.lastNonEmptySelectionRef?.current &&
      editorState.lastNonEmptySelectionRef.current.from !== editorState.lastNonEmptySelectionRef.current.to
        ? editorState.lastNonEmptySelectionRef.current
        : null) ||
      selectionRef.current;

    let sel =
      savedSelection && Number.isFinite(savedSelection.from) && Number.isFinite(savedSelection.to)
        ? { from: savedSelection.from, to: savedSelection.to }
        : editorState.getBestSelection();

    const curDoc = htmlToDoc(root ? root.innerHTML : "");

    if (sel && sel.from === sel.to) {
      const linkRange = getLinkRangeAtPos(curDoc, sel.from);
      if (linkRange) {
        sel = { from: linkRange.from, to: linkRange.to };
      }
    }

    selectionRef.current = sel;
    const rect = savedSelection?.rect || getRangeRectSafe(root);
    const pos = getPopupPositionFromRect(rect, "bottom");

    const activeMarks = getSelectionInlineMarks(curDoc, sel);
    const linkMark = activeMarks.find((m) => m.type === "a");

    ui.setLinkUI({
      open: true,
      href: linkMark?.href || "",
      x: pos.x,
      y: pos.y,
      selection: sel,
      domRange: liveRange,
    });
  };

  const unwrapLinksInFragment = (fragment) => {
    Array.from(fragment.querySelectorAll?.("a") || []).forEach((anchor) => {
      const parent = anchor.parentNode;
      if (!parent) return;
      while (anchor.firstChild) {
        parent.insertBefore(anchor.firstChild, anchor);
      }
      parent.removeChild(anchor);
    });
  };

  const applyLinkToDomRange = (range, href) => {
    const root = rootRef.current;
    if (!root || !range || range.collapsed) return false;
    if (!root.contains(range.startContainer) || !root.contains(range.endContainer)) return false;

    const cleanHref = String(href || "").trim();
    if (!cleanHref) return false;

    const anchor = document.createElement("a");
    anchor.href = cleanHref;
    anchor.target = "_blank";
    anchor.rel = "noopener noreferrer";
    anchor.style.color = "#2563eb";

    const fragment = range.extractContents();
    unwrapLinksInFragment(fragment);
    anchor.appendChild(fragment);
    range.insertNode(anchor);

    const selection = window.getSelection();
    if (selection) {
      const nextRange = document.createRange();
      nextRange.selectNodeContents(anchor);
      selection.removeAllRanges();
      selection.addRange(nextRange);
    }

    handleScheduleSyncFromDOM();
    return true;
  };

  const applyLinkFromModal = (url) => {
    const targetSel = ui.linkUI.selection || editorState.getBestSelection();
    const nextUrl =
      typeof url === "string"
        ? url
        : typeof ui.linkUI.href === "string"
        ? ui.linkUI.href
        : "";
    if (nextUrl) {
      if (applyLinkToDomRange(ui.linkUI.domRange, nextUrl)) {
        ui.setLinkUI({ open: false, href: "", x: 0, y: 0, selection: null, domRange: null });
        return;
      }

      if (targetSel && targetSel.from === targetSel.to) {
        applyTx(
          (d) => {
            const inserted = insertText(d, targetSel, nextUrl);
            const linkSel = { from: targetSel.from, to: targetSel.from + nextUrl.length };
            return setLink(inserted.doc, linkSel, nextUrl);
          },
          { selection: { from: targetSel.from, to: targetSel.from + nextUrl.length } }
        );
      } else {
        applyTx((d) => setLink(d, targetSel, nextUrl), { selection: targetSel });
      }
    } else {
      applyTx((d) => unsetLink(d, targetSel), { selection: targetSel });
    }
    ui.setLinkUI({ open: false, href: "", x: 0, y: 0, selection: null, domRange: null });
    setTimeout(() => {
      const el = rootRef.current;
      if (el) {
        el.focus();
        if (targetSel) {
          const toPos = targetSel.from === targetSel.to && nextUrl ? targetSel.from + nextUrl.length : targetSel.to;
          setSelectionOffsets(el, targetSel.from, toPos);
        }
      }
    }, 0);
  };

  const removeLinkFromModal = () => {
    const targetSel = ui.linkUI.selection || editorState.getBestSelection();
    applyTx((d) => unsetLink(d, targetSel), { selection: targetSel });
    ui.setLinkUI({ open: false, href: "", x: 0, y: 0, selection: null });
    setTimeout(() => {
      const el = rootRef.current;
      if (el) {
        el.focus();
        if (targetSel) {
          setSelectionOffsets(el, targetSel.from, targetSel.to);
        }
      }
    }, 0);
  };

  const openTablePopup = () => {
    const sel = editorState.getBestSelection();
    selectionRef.current = sel;
    const rect = getRangeRectSafe(rootRef.current);
    const pos = getPopupPositionFromRect(rect, "bottom");

    ui.setTableUI({
      open: true,
      rows: 2,
      cols: 2,
      x: pos.x,
      y: pos.y,
    });
  };

  const insertTableWithDimensions = (r, c, options = {}) => {
    const rows = typeof r === "number" && Number.isFinite(r) ? Math.max(1, r) : (ui.tableUI.rows || 2);
    const cols = typeof c === "number" && Number.isFinite(c) ? Math.max(1, c) : (ui.tableUI.cols || 2);
    applyTx((d, s) => insertTable(d, s, rows, cols, options));
    ui.setTableUI({ open: false, rows: 2, cols: 2, x: 0, y: 0 });
  };

  const updateTableHoverUIFromTarget = (target) => {
    const root = rootRef.current;
    if (!root || !target) return;

    const cell = target.closest?.("td, th");
    const table = cell?.closest?.("table");

    if (cell && table && root.contains(table)) {
      clearTimeout(tableHoverCloseTimerRef.current);
      syncTableUIFromCell(cell, table);
    }
  };

  const scheduleTableHoverClose = () => {
    tableHoverCloseTimerRef.current = setTimeout(() => {
      if (!tableMenuOpen.top && !tableMenuOpen.left) {
        setTableHoverUI((prev) => ({ ...prev, open: false }));
        hoveredTableRef.current = null;
      }
    }, 150);
  };

  const addTableRow = (position = "below") => {
    const tableId = hoveredTableRef.current?.getAttribute("data-table-id") || null;
    applyTx((doc) => txInsertTableRow(doc, { tableId, rowIndex: tableHoverUI.rowIndex, position }));
    setTableMenuOpen({ top: false, left: false });
  };

  const removeTableRow = () => {
    const tableId = hoveredTableRef.current?.getAttribute("data-table-id") || null;
    applyTx((doc) => txDeleteTableRow(doc, { tableId, rowIndex: tableHoverUI.rowIndex }));
    setTableMenuOpen({ top: false, left: false });
  };

  const addTableColumn = (position = "right") => {
    const tableId = hoveredTableRef.current?.getAttribute("data-table-id") || null;
    applyTx((doc) => txInsertTableColumn(doc, { tableId, colIndex: tableHoverUI.colIndex, position }));
    setTableMenuOpen({ top: false, left: false });
  };

  const removeTableColumn = () => {
    const tableId = hoveredTableRef.current?.getAttribute("data-table-id") || null;
    applyTx((doc) => txDeleteTableColumn(doc, { tableId, colIndex: tableHoverUI.colIndex }));
    setTableMenuOpen({ top: false, left: false });
  };

  const removeEntireTable = () => {
    const tableId = hoveredTableRef.current?.getAttribute("data-table-id") || null;
    applyTx((doc) => txDeleteTable(doc, { tableId }));
    hoveredTableRef.current = null;
    setTableHoverUI((prev) => ({ ...prev, open: false }));
    setTableMenuOpen({ top: false, left: false });
  };

  const setHoveredTableTheme = (theme) => {
    const tableId = hoveredTableRef.current?.getAttribute("data-table-id") || null;
    applyTx((doc) => txSetTableTheme(doc, { tableId, theme }));
    setTableMenuOpen({ top: false, left: false });
  };

  const setHoveredTableHeaderColor = (color) => {
    const tableId = hoveredTableRef.current?.getAttribute("data-table-id") || null;
    applyTx((doc) => txSetTableHeaderColor(doc, { tableId, color }));
    setTableMenuOpen({ top: false, left: false });
  };

  const setHoveredColumnAlignment = (textAlign, verticalAlign) => {
    const tableId = hoveredTableRef.current?.getAttribute("data-table-id") || null;
    applyTx((doc) => txSetTableColumnAlignment(doc, { tableId, colIndex: tableHoverUI.colIndex, textAlign, verticalAlign }));
    setTableMenuOpen({ top: false, left: false });
  };

  const setHoveredRowAlignment = (textAlign, verticalAlign) => {
    const tableId = hoveredTableRef.current?.getAttribute("data-table-id") || null;
    applyTx((doc) => txSetTableRowAlignment(doc, { tableId, rowIndex: tableHoverUI.rowIndex, textAlign, verticalAlign }));
    setTableMenuOpen({ top: false, left: false });
  };

  const setHoveredTablePositionAlignment = (tableAlign) => {
    const tableId = hoveredTableRef.current?.getAttribute("data-table-id") || null;
    applyTx((doc) => txSetEntireTableAlignment(doc, { tableId, tableAlign }));
    setTableMenuOpen({ top: false, left: false });
  };

  const setHoveredTableAllCellsAlignment = (textAlign, verticalAlign) => {
    const tableId = hoveredTableRef.current?.getAttribute("data-table-id") || null;
    applyTx((doc) => txSetEntireTableAlignment(doc, { tableId, textAlign, verticalAlign }));
    setTableMenuOpen({ top: false, left: false });
  };

  const handleDoubleClick = (event) => {
    const eqEl = event.target?.closest?.('[data-re-node="equation"]');
    if (eqEl) {
      const id = eqEl.getAttribute("data-id");
      const rawAst = eqEl.getAttribute("data-equation");
      const source = eqEl.getAttribute("data-source") || "";
      let ast = { type: "row", children: [] };
      if (rawAst) {
        try {
          ast = JSON.parse(decodeURIComponent(rawAst));
        } catch {}
      }
      ui.setEquationUI({
        open: true,
        editingId: id,
        source,
        ast,
      });
      return;
    }

    const imgEl = event.target?.closest?.('[data-re-node="image"]');
    if (imgEl) {
      const id = imgEl.getAttribute("data-id");
      const src = imgEl.getAttribute("data-src") || "";
      const alt = imgEl.getAttribute("data-alt") || "";
      const caption = imgEl.getAttribute("data-caption") || "";
      const width = Math.max(780, Number(imgEl.getAttribute("data-width")) || 780);
      const align = imgEl.getAttribute("data-align") || "center";
      const wrap = imgEl.getAttribute("data-wrap") || "break-text";

      ui.setImageUI({
        open: true,
        file: null,
        src,
        alt,
        caption,
        width,
        align,
        wrap,
        uploading: false,
        error: "",
      });
    }
  };

  const handleClick = (event) => {
    const nodeEl = event.target?.closest?.('[data-re-node="image"], [data-re-node="equation"]');
    const root = rootRef.current;
    if (!root) return;

    root.querySelectorAll(".is-selected").forEach((el) => el.classList.remove("is-selected"));

    if (nodeEl) {
      nodeEl.classList.add("is-selected");
      const id = nodeEl.getAttribute("data-id");
      const nodeType = nodeEl.getAttribute("data-re-node");
      setSelectedBlockId(id);
      setSelectedBlockType(nodeType);
    } else {
      setSelectedBlockId(null);
      setSelectedBlockType(null);
    }
  };

  const onKeyDown = (e) => {
    if (disabled) return;

    const isMac = typeof navigator !== "undefined" && /Mac|iPhone|iPad/.test(navigator.platform);
    const mod = isMac ? e.metaKey : e.ctrlKey;

    if (mod && e.key.toLowerCase() === "a") {
      e.preventDefault();
      selectEntireEditor();
      refreshUIFromDOMSelection();
      return;
    }

    if (mod && e.key.toLowerCase() === "z" && !e.shiftKey) {
      e.preventDefault();
      undo();
      return;
    }
    if ((mod && e.key.toLowerCase() === "y") || (mod && e.key.toLowerCase() === "z" && e.shiftKey)) {
      e.preventDefault();
      redo();
      return;
    }

    if (
      e.key === "Backspace" ||
      e.key === "Delete"
    ) {
      if (isEntireEditorSelected()) {
        e.preventDefault();
        clearEntireEditor();
        return;
      }

      if (selectedBlockId) {
        e.preventDefault();

        applyTx((doc) =>
          removeAtomicBlock(
            doc,
            selectedBlockId
          )
        );

        setSelectedBlockId(null);
        setSelectedBlockType(null);

        return;
      }
    }

    if (e.key === "Tab") {
      const selection = window.getSelection();
      const currentCell = selection?.anchorNode?.nodeType === Node.ELEMENT_NODE
        ? selection.anchorNode.closest("td,th")
        : selection?.anchorNode?.parentElement?.closest("td,th");
      const currentTable = currentCell?.closest("table");

      if (currentCell && currentTable && rootRef.current?.contains(currentTable)) {
        e.preventDefault();
        const allCells = Array.from(currentTable.querySelectorAll("td, th"));
        const currentIndex = allCells.indexOf(currentCell);

        if (e.shiftKey) {
          if (currentIndex > 0) {
            const prevCell = allCells[currentIndex - 1];
            prevCell.focus();
            const range = document.createRange();
            range.selectNodeContents(prevCell);
            selection.removeAllRanges();
            selection.addRange(range);
            refreshUIFromDOMSelection();
          }
        } else {
          if (currentIndex < allCells.length - 1) {
            const nextCell = allCells[currentIndex + 1];
            nextCell.focus();
            const range = document.createRange();
            range.selectNodeContents(nextCell);
            selection.removeAllRanges();
            selection.addRange(range);
            refreshUIFromDOMSelection();
          } else {
            addTableRow("below");
            setTimeout(() => {
              const updatedCells = Array.from(currentTable.querySelectorAll("td, th"));
              const newCell = updatedCells[allCells.length];
              if (newCell) {
                newCell.focus();
                const range = document.createRange();
                range.selectNodeContents(newCell);
                selection.removeAllRanges();
                selection.addRange(range);
                refreshUIFromDOMSelection();
              }
            }, 10);
          }
        }
        return;
      }

      const codeEl = getActiveCodeElement();
      if (codeEl) {
        e.preventDefault();
        insertPlainTextAtSelection("\t");
        setTimeout(handleScheduleSyncFromDOM, 0);
        return;
      }

      e.preventDefault();
      applyTx((d, s) => indentBlock(d, s, e.shiftKey ? -1 : 1));
    }
  };

  const handleFormatChange = (v) => {
    ui.setFormat(v);
    if (v === "p") applyTx((d, s) => setBlockType(d, s, "p"));
    else if (v === "h1") applyTx((d, s) => setBlockType(d, s, "h", 1));
    else if (v === "h2") applyTx((d, s) => setBlockType(d, s, "h", 2));
    else if (v === "h3") applyTx((d, s) => setBlockType(d, s, "h", 3));
    else if (v === "code") applyTx((d, s) => setBlockType(d, s, "code"));
    else if (v.startsWith("role:")) applyTx((d, s) => setSemanticRole(d, s, v.slice(5)));
    else if (v === "ul") applyTx((d, s) => toggleList(d, s, "ul"));
    else if (v === "ol") applyTx((d, s) => toggleList(d, s, "ol"));
  };

  const handleAlignChange = (v) => {
    ui.setAlignState(v);
    applyTx((d, s) => setAlign(d, s, v));
  };

  const captureCurrentSelection = () => {
    const el = rootRef.current;
    if (!el) return;
    if (!editorState.isSelectionInside()) return;

    editorState.captureSelectionSnapshot();

    const sel = getSelectionOffsets(el);

    if (sel && sel.from < sel.to) {
      selectionRef.current = { ...sel };
      selectionSnapshotRef.current = { ...sel, rect: getRangeRectSafe(el) };
    }
  };

  const handleColorChange = (v) => {
    ui.setColorState(v);
    applyTx((d, s) => setColor(d, s, v));
  };

  const handleHighlightChange = (v) => {
    ui.setHighlightState(v);
    applyTx((d, s) => setHighlight(d, s, v));
  };

  const handleFontSizeChange = (v) => {
    ui.setFontSizeState(v);
    applyTx((d, s) => setFontSize(d, s, v));
  };

  const handleScheduleSyncFromDOM = () => {
    const el = rootRef.current;
    if (!el) return;

    const textContent = (el.textContent || "").replace(/[\u200B\u00A0]/g, "").trim();
    const hasMediaOrTable = !!el.querySelector("table, img, iframe, pre, h1, h2, h3, ul, ol, figure, [data-re-node]");

    let next = htmlToDoc(el.innerHTML);
    if (!textContent && !hasMediaOrTable) {
      next = defaultDoc();
    }

    const prev = docRef.current || defaultDoc();
    const prevJson = JSON.stringify(prev);
    const nextJson = JSON.stringify(next);

    if (prevJson === nextJson) {
      refreshUIFromDOMSelection();
      return;
    }

    const now = Date.now();
    if (now - lastHistoryAtRef.current > 1000) {
      pushHistory(prev, selectionRef.current);
      lastHistoryAtRef.current = now;
    }

    emitDoc(next);
    ui.setWordCount(countWords(next));
    refreshUIFromDOMSelection();
  };

  const handleBlur = () => {
    handleScheduleSyncFromDOM();
    ui.setWordCount(editorState.calculateWordCount());
  };

  const selectedBlock = docRef.current?.content?.find((b) => b.id === selectedBlockId);

  return (
    <div
      ref={wrapRef}
      className={["re-wrap", className].filter(Boolean).join(" ")}
      style={style}
      onMouseMove={(event) => updateTableHoverUIFromTarget(event.target)}
      onMouseLeave={scheduleTableHoverClose}
      onClick={(e) => {
        handleClick(e);

        const a = e.target?.closest?.("a");
        if (!a) return;

        const wantsOpen = e.ctrlKey || e.metaKey;
        e.preventDefault();
        e.stopPropagation();
        if (!wantsOpen) return;
        const href = a.getAttribute("href") || "";
        if (href) window.open(href, "_blank", "noopener,noreferrer");
      }}
      onDoubleClick={handleDoubleClick}
    >
      <Toolbar
        disabled={disabled}
        format={ui.format}
        align={ui.align}
        color={ui.color}
        highlight={ui.highlight}
        fontSize={ui.fontSize}
        activeMarks={ui.activeMarks}
        onCaptureSelection={captureCurrentSelection}
        onUndo={undo}
        onRedo={redo}
        onToggleMark={(mark) => applyTx((d, s) => toggleInlineMark(d, s, mark))}
        onSetBlockType={(type, level) => applyTx((d, s) => setBlockType(d, s, type, level))}
        onToggleList={(type) => applyTx((d, s) => toggleList(d, s, type))}
        onSetAlign={(alignment) => applyTx((d, s) => setAlign(d, s, alignment))}
        onIndent={(amount) => applyTx((d, s) => indentBlock(d, s, amount))}
        onInsertTable={openTablePopup}
        onInsertImage={() => ui.setImageUI((prev) => ({ ...prev, open: true }))}
        onInsertEquation={openEquationModal}
        onInsertSymbol={() => ui.setSymbolUI((prev) => ({ ...prev, open: true }))}
        onSetColor={(col) => applyTx((d, s) => setColor(d, s, col))}
        onSetHighlight={(col) => applyTx((d, s) => setHighlight(d, s, col))}
        onSetFontSize={(size) => applyTx((d, s) => setFontSize(d, s, size))}
        onOpenLink={openLinkModal}
        onFormatChange={handleFormatChange}
        onAlignChange={handleAlignChange}
        onColorChange={handleColorChange}
        onHighlightChange={handleHighlightChange}
        onFontSizeChange={handleFontSizeChange}
      />

      {selectedBlockType === "image" && selectedBlock ? (
        <ImageToolbar
          block={selectedBlock}
          onUpdate={(updates) => applyTx((d) => updateAtomicBlock(d, selectedBlockId, updates))}
          onDelete={() => {
            applyTx((d) => removeAtomicBlock(d, selectedBlockId));
            setSelectedBlockId(null);
            setSelectedBlockType(null);
          }}
          onClose={() => setSelectedBlockId(null)}
        />
      ) : null}

      <Editor
        rootRef={rootRef}
        placeholder={placeholder}
        disabled={disabled}
        onInput={handleScheduleSyncFromDOM}
        onBlur={handleBlur}
        onKeyDown={onKeyDown}
        onKeyUp={(event) => {
          refreshUIFromDOMSelection();
          const activeCell = event?.target?.closest?.("td,th");
          const activeTable = activeCell?.closest?.("table");
          if (activeCell && activeTable) syncTableUIFromCell(activeCell, activeTable);
        }}
        onMouseUp={(event) => {
          refreshUIFromDOMSelection();
          updateTableHoverUIFromTarget(event.target);
        }}
        onPaste={(event) => {
          if (disabled) return;

          const clipboardData = event.clipboardData;
          if (!clipboardData) return;

          const rawHtmlData = clipboardData.getData("text/html") || "";
          const htmlData = cleanPastedHTML(rawHtmlData);
          const plainText = cleanPastedText(clipboardData.getData("text/plain") || "");

          // 1. Only treat paste as a table when the main clipboard content is a real table.
          const htmlTable = getPasteTableHTML(htmlData, plainText);
          const tsvMatrix = !htmlTable ? parseTabularText(plainText) : [];
          const isTSVTable = tsvMatrix.length > 0;

          if (htmlTable || isTSVTable) {
            event.preventDefault();
            event.stopPropagation();

            let tableHTML = "";
            if (htmlTable) {
              tableHTML = htmlTable;
            } else if (isTSVTable) {
              tableHTML = generateTabularHTML(tsvMatrix);
            }

            if (tableHTML) {
              // Parse the table HTML into structured doc table block using htmlToDoc
              const parsedDocFromTable = htmlToDoc(tableHTML);
              const tableBlock = parsedDocFromTable.content.find((b) => b.type === "table");

              if (tableBlock) {
                applyTx((curDoc, curSel) => {
                  const d = normalizeDoc(curDoc);
                  const sel = curSel || { from: 0, to: 0 };
                  const next = cloneDoc(d);
                  const start = splitDocAtTextOffset(next, sel.from);
                  const insertIndex = Math.min(start.blockIndex + 1, next.content.length);
                  next.content.splice(insertIndex, 0, tableBlock);
                  return { doc: next, selection: sel };
                });
                return;
              }
            }
          }

          // 2. Only if NOT a table, check for standalone image files
          const imageFile = Array.from(clipboardData.files || []).find((file) =>
            file.type.startsWith("image/")
          );
          if (imageFile) {
            event.preventDefault();
            uploadAndInsertImage(imageFile);
            return;
          }

          // 3. Code block pasting
          const codeEl = event.target?.closest?.("pre,code") || getActiveCodeElement();
          if (codeEl) {
            event.preventDefault();
            insertPlainTextAtSelection(plainText.replace(/\r\n?/g, "\n"));
            return;
          }

          if (htmlData && htmlData !== rawHtmlData) {
            event.preventDefault();
            document.execCommand("insertHTML", false, htmlData);
            setTimeout(handleScheduleSyncFromDOM, 0);
            return;
          }

          if (!htmlData && plainText && plainText !== clipboardData.getData("text/plain")) {
            event.preventDefault();
            insertPlainTextAtSelection(plainText.replace(/\r\n?/g, "\n"));
            return;
          }
          setTimeout(handleScheduleSyncFromDOM, 0);
        }}
        onDragOver={(e) => {
          if (e.dataTransfer?.types?.includes("Files")) {
            e.preventDefault();
          }
        }}
        onDrop={(e) => {
          const imageFile = Array.from(e.dataTransfer?.files || []).find((file) =>
            file.type.startsWith("image/")
          );
          if (imageFile) {
            e.preventDefault();
            uploadAndInsertImage(imageFile);
          }
        }}
      />

      {tableHoverUI.open ? (
        <>
          <div
            className="re-table-plus-wrap re-table-plus-wrap--top"
            style={{ left: tableHoverUI.topX, top: tableHoverUI.topY }}
            onMouseEnter={() => clearTimeout(tableHoverCloseTimerRef.current)}
            onMouseLeave={scheduleTableHoverClose}
            onMouseDown={(event) => event.preventDefault()}
          >
            <button
              type="button"
              className={["re-table-plus-trigger", tableMenuOpen.top ? "is-open" : ""].filter(Boolean).join(" ")}
              title="Column options"
              aria-label="Column options"
              onClick={() => {
                setTableMenuOpen((prev) => ({ top: !prev.top, left: false }));
              }}
            >
              +
            </button>
            {tableMenuOpen.top ? (
              <div className="re-table-action-menu re-table-action-menu--top">
                <button type="button" className="re-table-action-menu__item" onClick={() => addTableColumn("left")}><span className="re-table-action-menu__icon">↤</span><span>Add column left</span></button>
                <button type="button" className="re-table-action-menu__item" onClick={() => addTableColumn("right")}><span className="re-table-action-menu__icon">↦</span><span>Add column right</span></button>
                <button type="button" className="re-table-action-menu__item" onClick={removeTableColumn}><span className="re-table-action-menu__icon">🗑</span><span>Remove column</span></button>
                <button type="button" className="re-table-action-menu__item re-table-action-menu__item--danger" onClick={removeEntireTable}><span className="re-table-action-menu__icon">❌</span><span>Delete table</span></button>
                <button type="button" className="re-table-action-menu__item" onClick={() => setHoveredTableTheme("blue")}><span className="re-table-action-menu__icon">🔷</span><span>Blue table theme</span></button>
                <button type="button" className="re-table-action-menu__item" onClick={() => setHoveredTableTheme("plain")}><span className="re-table-action-menu__icon">⬜</span><span>Plain table theme</span></button>
                
                {/* Word-like Column Cell Alignment */}
                <div className="re-table-action-menu__section">
                  <div className="re-table-action-menu__section-title"><span className="re-table-action-menu__icon">📐</span><span>Column Alignment</span></div>
                  <div className="re-word-align-grid">
                    {[
                      { h: "left", v: "top", label: "Top Left" },
                      { h: "center", v: "top", label: "Top Center" },
                      { h: "right", v: "top", label: "Top Right" },
                      { h: "left", v: "middle", label: "Center Left" },
                      { h: "center", v: "middle", label: "Center" },
                      { h: "right", v: "middle", label: "Center Right" },
                      { h: "left", v: "bottom", label: "Bottom Left" },
                      { h: "center", v: "bottom", label: "Bottom Center" },
                      { h: "right", v: "bottom", label: "Bottom Right" },
                    ].map((opt) => (
                      <button
                        key={`${opt.h}-${opt.v}`}
                        type="button"
                        title={`Align Column ${opt.label}`}
                        className="re-word-align-btn"
                        onClick={() => setHoveredColumnAlignment(opt.h, opt.v)}
                      >
                        <CellAlignGridIcon alignH={opt.h} alignV={opt.v} />
                        <span className="re-word-align-btn__label">{opt.label}</span>
                      </button>
                    ))}
                  </div>
                </div>

                {/* Table Placement Alignment */}
                <div className="re-table-action-menu__section">
                  <div className="re-table-action-menu__section-title"><span className="re-table-action-menu__icon">📊</span><span>Table Position</span></div>
                  <button type="button" className="re-table-action-menu__item" onClick={() => setHoveredTablePositionAlignment("left")}><span className="re-table-action-menu__icon">⬅️</span><span>Align Table Left</span></button>
                  <button type="button" className="re-table-action-menu__item" onClick={() => setHoveredTablePositionAlignment("center")}><span className="re-table-action-menu__icon">↔️</span><span>Center Table</span></button>
                  <button type="button" className="re-table-action-menu__item" onClick={() => setHoveredTablePositionAlignment("right")}><span className="re-table-action-menu__icon">➡️</span><span>Align Table Right</span></button>
                </div>

                <div className="re-table-action-menu__section" style={{ position: "relative" }}>
                  <div className="re-table-action-menu__section-title"><span className="re-table-action-menu__icon">🎨</span><span>Header & Border 256 RGB Colors</span></div>
                  <button
                    type="button"
                    className="re-table-action-menu__item"
                    onClick={() => {
                      setTableMenuOpen((prev) => ({ ...prev, headerColorPicker: !prev.headerColorPicker }));
                    }}
                  >
                    <span className="re-table-action-menu__icon">🎨</span>
                    <span>Header Color (256 RGB)</span>
                  </button>
                  {tableMenuOpen.headerColorPicker && (
                    <ColorPickerPopup
                      value="#dbeafe"
                      allowNone={true}
                      title="Header Color (256 / RGB)"
                      onChange={(color) => setHoveredTableHeaderColor(color)}
                      onClose={() => setTableMenuOpen((prev) => ({ ...prev, headerColorPicker: false }))}
                      position={{ top: "100%", left: 0 }}
                    />
                  )}
                </div>
              </div>
            ) : null}
          </div>

          <div
            className="re-table-plus-wrap re-table-plus-wrap--left"
            style={{ left: tableHoverUI.leftX, top: tableHoverUI.leftY }}
            onMouseEnter={() => clearTimeout(tableHoverCloseTimerRef.current)}
            onMouseLeave={scheduleTableHoverClose}
            onMouseDown={(event) => event.preventDefault()}
          >
            <button
              type="button"
              className={["re-table-plus-trigger", tableMenuOpen.left ? "is-open" : ""].filter(Boolean).join(" ")}
              title="Row options"
              aria-label="Row options"
              onClick={() => {
                setTableMenuOpen((prev) => ({ top: false, left: !prev.left }));
              }}
            >
              +
            </button>
            {tableMenuOpen.left ? (
              <div className="re-table-action-menu re-table-action-menu--left">
                <button type="button" className="re-table-action-menu__item" onClick={() => addTableRow("above")}><span className="re-table-action-menu__icon">↑</span><span>Add row above</span></button>
                <button type="button" className="re-table-action-menu__item" onClick={() => addTableRow("below")}><span className="re-table-action-menu__icon">↓</span><span>Add row below</span></button>
                <button type="button" className="re-table-action-menu__item" onClick={removeTableRow}><span className="re-table-action-menu__icon">🗑</span><span>Remove row</span></button>
                <button type="button" className="re-table-action-menu__item re-table-action-menu__item--danger" onClick={removeEntireTable}><span className="re-table-action-menu__icon">❌</span><span>Delete table</span></button>
                
                {/* Word-like Row Cell Alignment */}
                <div className="re-table-action-menu__section">
                  <div className="re-table-action-menu__section-title"><span className="re-table-action-menu__icon">📐</span><span>Row Alignment</span></div>
                  <div className="re-word-align-grid">
                    {[
                      { h: "left", v: "top", label: "Top Left" },
                      { h: "center", v: "top", label: "Top Center" },
                      { h: "right", v: "top", label: "Top Right" },
                      { h: "left", v: "middle", label: "Center Left" },
                      { h: "center", v: "middle", label: "Center" },
                      { h: "right", v: "middle", label: "Center Right" },
                      { h: "left", v: "bottom", label: "Bottom Left" },
                      { h: "center", v: "bottom", label: "Bottom Center" },
                      { h: "right", v: "bottom", label: "Bottom Right" },
                    ].map((opt) => (
                      <button
                        key={`${opt.h}-${opt.v}`}
                        type="button"
                        title={`Align Row ${opt.label}`}
                        className="re-word-align-btn"
                        onClick={() => setHoveredRowAlignment(opt.h, opt.v)}
                      >
                        <CellAlignGridIcon alignH={opt.h} alignV={opt.v} />
                        <span className="re-word-align-btn__label">{opt.label}</span>
                      </button>
                    ))}
                  </div>
                </div>
              </div>
            ) : null}
          </div>
        </>
      ) : null}

      {showFooter ? <EditorFooter wordCount={ui.wordCount} /> : null}

      <SymbolPopup
        open={ui.symbolUI.open}
        onClose={() => ui.setSymbolUI((prev) => ({ ...prev, open: false }))}
        onSelectSymbol={(sym) => applyTx((d, s) => insertText(d, s, sym))}
      />

      <ImageModal
        open={ui.imageUI.open}
        onClose={() => ui.setImageUI((prev) => ({ ...prev, open: false }))}
        onSubmit={(imgData) => applyTx((d, s) => insertImage(d, s, imgData))}
        onUploadImage={onUploadImage || defaultUploadImage}
      />

      <EquationModal
        open={ui.equationUI.open}
        initialEquation={
          ui.equationUI.editingId
            ? {
                id: ui.equationUI.editingId,
                source: ui.equationUI.source,
                ast: ui.equationUI.ast,
                display: "inline",
              }
            : null
        }
        onClose={() => {
          equationInsertSelectionRef.current = null;

          ui.setEquationUI((previous) => ({
            ...previous,
            open: false,
          }));
        }}
        onSubmit={(eqData) => {
          if (ui.equationUI.editingId) {
            applyTx((doc) =>
              updateAtomicBlock(
                doc,
                ui.equationUI.editingId,
                eqData
              )
            );
          } else {
            const savedSelection =
              equationInsertSelectionRef.current;

            applyTx((doc, currentSelection) =>
              insertEquation(
                doc,
                savedSelection ||
                  currentSelection,
                eqData
              )
            );
          }

          equationInsertSelectionRef.current =
            null;
        }}
      />

      <LinkModal
        linkUI={ui.linkUI}
        linkInputRef={linkInputRef}
        onHrefChange={(href) => ui.setLinkUI((x) => ({ ...x, href }))}
        onApply={applyLinkFromModal}
        onRemove={removeLinkFromModal}
        onClose={() => {
          const targetSel = ui.linkUI.selection;
          ui.setLinkUI({ open: false, href: "", x: 0, y: 0, selection: null });
          setTimeout(() => {
            const el = rootRef.current;
            if (el) {
              el.focus();
              if (targetSel) {
                setSelectionOffsets(el, targetSel.from, targetSel.to);
              }
            }
          }, 0);
        }}
      />

      <TablePopup
        tableUI={ui.tableUI}
        tableRowsInputRef={tableRowsInputRef}
        tableColsInputRef={tableColsInputRef}
        onRowsChange={(rows) => ui.setTableUI((x) => ({ ...x, rows }))}
        onColsChange={(cols) => ui.setTableUI((x) => ({ ...x, cols }))}
        onInsert={insertTableWithDimensions}
        onClose={() => ui.setTableUI({ open: false, rows: 2, cols: 2, x: 0, y: 0 })}
      />
    </div>
  );
}
