// components/pdp-rich-editor/RichEditor.js
"use client";
import "./RichEditor.css";
import React, { useCallback, useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { defaultDoc, docToPlainText, docToIndexedText, docToTextIndexMap, inlineNodeIndexLength, splitDocAtTextOffset, cloneDoc, normalizeDoc } from "./core/core";
import {
  captureScrollPositions,
  getSelectionOffsets,
  getAbsoluteOffsetAtPoint,
  setSelectionOffsets,
  getRangeRectSafe,
  restoreScrollPositions,
} from "./utils/selection-dom";
import { parseTabularText, generateTabularHTML } from "./table/tableClipboard";

import {
  indentBlock,
  toggleInlineMark,
  setBlockType,
  setSemanticRole,
  getSelectedReferenceBlocks,
  toggleList,
  setLink,
  unsetLink,
  setAlign,
  setParagraphLayout,
  setColor,
  setHighlight,
  setFontSize,
  setFontFamily,
  setTextCase,
  insertTable,
  insertImage,
  insertEquation,
  insertText,
  insertAppendix,
  insertAppendixSection,
  insertLayoutBreak,
  updateAtomicBlock,
  moveAtomicBlock,
  moveAtomicBlockToTextOffset,
  removeAtomicBlock,
  getAppendixDeletionTargets,
  removeAppendices,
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
  setTableHeaderRows as txSetTableHeaderRows,
  mergeTableCells as txMergeTableCells,
  splitTableCell as txSplitTableCell,
} from "./table/tableCommands";

import useRichEditorState from "./hooks/useRichEditorState";
import useRichEditorHistory from "./hooks/useRichEditorHistory";
import useRichEditorUI from "./hooks/useRichEditorUI";
import useEditorPagination from "./hooks/useEditorPagination";
import { pageDimensions, removeEditorPageBreaks } from "./core/page-layout";

import Toolbar from "./components/toolbar/Toolbar";
import LinkModal from "./components/modals/LinkModal";
import TablePopup from "./components/modals/TablePopup";
import ImageModal, { validateImage } from "./components/modals/ImageModal";
import ImageToolbar from "./components/modals/ImageToolbar";
import EquationModal from "./components/modals/EquationModal";
import { equationAstForDisplay } from "./math/renderMathML";
import SymbolPopup from "./components/modals/SymbolPopup";
import ColorPickerPopup from "./components/modals/ColorPickerPopup";
import Editor from "./components/Editor";
import EditorFooter from "./components/EditorFooter";
import { CellAlignGridIcon } from "./components/icons";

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

/** ---------- MAIN COMPONENT ---------- */

export default function RichEditor({
  value,
  onChange,
  articleDisplayId,
  transformHtml = (html) => html,
  onHTMLChange = undefined,
  onUploadImage,
  onImportWord,
  onEditTableCaption,
  placeholder = "Write…",
  disabled = false,
  showFooter = true,
  className,
  style,
  pageLayout,
  paginated = true,
  onPageLayoutChange,
  layoutVersion,
  onReferencesIdentified,
  imageEditRequest = /** @type {{ nodeId: string, requestId: number } | null} */ (null),
  visualActionZoom = 1,
  onZoomChange = /** @type {((zoom: number) => void) | undefined} */ (undefined),
  navigationOpen = false,
  onToggleNavigation = () => {},
  showNavigationToggle = false,
  ribbonTarget = /** @type {HTMLElement | null} */ (null),
  ribbonTab = /** @type {string | undefined} */ (undefined),
  navigationContent = /** @type {import("react").ReactNode} */ (null),
  overlayContent = /** @type {import("react").ReactNode} */ (null),
  footerContent = /** @type {import("react").ReactNode} */ (null),
  paragraphTargetMarkers = /** @type {Array<{ nodeId: string, label: string }> | null} */ (null),
  lineTargetMarkers = /** @type {Array<{ number: number, nodeId: string, clientTop: number }> | null} */ (null),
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
  const serializeDocument = (doc) => transformHtml(docToEditableHTML(doc));
  const ui = useRichEditorUI();

  const { rootRef, wrapRef, docRef, selectionRef, selectionSnapshotRef } = editorState;
  const transformHtmlRef = useRef(transformHtml);
  const inputSyncTimer = useRef(null);
  const pendingInputSync = useRef(null);
  useEffect(() => () => clearTimeout(inputSyncTimer.current), []);
  const paginatedLayout = paginated ? pageLayout : undefined;
  const { pageCount, error: paginationError } = useEditorPagination(rootRef, paginatedLayout, layoutVersion);
  const dimensions = pageLayout ? pageDimensions(pageLayout) : null;
  const prepareNativeInput = () => {
    const root = rootRef.current;
    if (!pageLayout || !root?.querySelector("[data-re-page-break]")) return;
    const selection = getSelectionOffsets(root);
    removeEditorPageBreaks(root);
    setSelectionOffsets(root, selection.from, selection.to);
  };
  const { lastHistoryAtRef, pushHistory } = history;
  const { linkInputRef, tableRowsInputRef, tableColsInputRef } = ui;
  const { setLinkUI, setTableUI, setImageUI, setEquationUI, setSymbolUI } = ui;

  const [selectedBlockId, setSelectedBlockId] = useState(null);
  const [selectedBlockType, setSelectedBlockType] = useState(null);
  const [layoutLineMarkers, setLayoutLineMarkers] = useState([]);
  const [figureActions, setFigureActions] = useState(null);
  const activeInlineEditRef = useRef(null);
  const [moveModeId, setMoveModeId] = useState(null);
  const [moveMode, setMoveMode] = useState(null);
  const figurePointerDragRef = useRef(null);
  const suppressFigureClickRef = useRef(false);
  const [figureDropIndicator, setFigureDropIndicator] = useState(null);
  const [figureTargetPromptOpen, setFigureTargetPromptOpen] = useState(false);

  useEffect(() => {
    const root = rootRef.current;
    const mode = pageLayout?.lineNumbers || "none";
    if (!root || mode === "none") {
      setLayoutLineMarkers([]);
      return undefined;
    }

    let animationFrame = 0;
    const scheduleLayout = () => {
      cancelAnimationFrame(animationFrame);
      animationFrame = requestAnimationFrame(() => {
        const rootRect = root.getBoundingClientRect();
        const frame = root.closest(".re-paper-frame") || root.parentElement;
        const frameRect = frame?.getBoundingClientRect();
        if (!frameRect) return;

        const editorStyle = getComputedStyle(root);
        const columnCount = Math.max(1, pageLayout.columns || 1);
        const columnGap = Number.parseFloat(editorStyle.columnGap) || 0;
        const contentLeft = Number.parseFloat(editorStyle.paddingLeft) || 0;
        const contentWidth = root.clientWidth
          - contentLeft
          - (Number.parseFloat(editorStyle.paddingRight) || 0)
          - columnGap * (columnCount - 1);
        const columnWidth = contentWidth / columnCount;
        const lines = new Map();
        const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
        let textNode = walker.nextNode();
        while (textNode) {
          const parent = textNode.parentElement;
          if (parent && !parent.closest('[contenteditable="false"], [data-re-page-break]')) {
            const range = document.createRange();
            range.selectNodeContents(textNode);
            for (const rect of range.getClientRects()) {
              if (rect.width <= 0 || rect.height <= 0) continue;
              const column = columnWidth > 0
                ? Math.min(columnCount - 1, Math.max(0, Math.floor((rect.left - rootRect.left - contentLeft) / (columnWidth + columnGap))))
                : 0;
              const top = Math.round(rect.top * 2) / 2;
              const key = `${top}:${column}`;
              const line = lines.get(key) || { top: rect.top, column, startsSection: false };
              if (parent.closest("h1, h2, h3")) line.startsSection = true;
              lines.set(key, line);
            }
          }
          textNode = walker.nextNode();
        }

        const stage = root.closest(".re-paper-stage");
        const scale = Number.parseFloat(stage ? getComputedStyle(stage).zoom : "1") || 1;
        const pageHeight = dimensions?.heightMm * 96 / 25.4;
        const pageStride = (pageHeight + 24) * scale;
        let lineNumber = 0;
        let currentPage = -1;
        const orderedLines = Array.from(lines.values()).sort((left, right) => {
          const leftPage = Number.isFinite(pageHeight) ? Math.floor(Math.max(0, left.top - rootRect.top) / pageStride) : 0;
          const rightPage = Number.isFinite(pageHeight) ? Math.floor(Math.max(0, right.top - rootRect.top) / pageStride) : 0;
          return leftPage - rightPage || left.column - right.column || left.top - right.top;
        });
        const markers = orderedLines.map((line) => {
          const pageIndex = Number.isFinite(pageHeight) ? Math.floor(Math.max(0, line.top - rootRect.top) / pageStride) : 0;
          if (mode === "restart-page" && pageIndex !== currentPage) {
            currentPage = pageIndex;
            lineNumber = 0;
          }
          if (mode === "restart-section" && line.startsSection) {
            currentSection += 1;
            lineNumber = 0;
          }
          lineNumber += 1;
          return {
            number: lineNumber,
            top: (line.top - frameRect.top) / scale,
            left: (rootRect.left - frameRect.left + contentLeft + line.column * (columnWidth + columnGap) - 26) / scale,
          };
        });
        setLayoutLineMarkers((current) => current.length === markers.length
          && current.every((marker, index) => marker.number === markers[index].number
            && Math.abs(marker.top - markers[index].top) < 0.5
            && Math.abs(marker.left - markers[index].left) < 0.5)
          ? current
          : markers);
      });
    };

    scheduleLayout();
    const mutationObserver = new MutationObserver(scheduleLayout);
    mutationObserver.observe(root, { childList: true, characterData: true, subtree: true });
    const resizeObserver = new ResizeObserver(scheduleLayout);
    resizeObserver.observe(root);
    window.addEventListener("resize", scheduleLayout);
    return () => {
      cancelAnimationFrame(animationFrame);
      mutationObserver.disconnect();
      resizeObserver.disconnect();
      window.removeEventListener("resize", scheduleLayout);
    };
  }, [pageLayout?.lineNumbers, pageLayout?.heightMm, pageLayout?.orientation, dimensions?.heightMm, layoutVersion]);

  useEffect(() => {
    if (!figureActions && figureTargetPromptOpen) setFigureTargetPromptOpen(false);
  }, [figureActions, figureTargetPromptOpen]);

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
    headerRows: 1,
    rowCount: 0,
    colCount: 0,
    rowSpan: 1,
    colSpan: 1,
  });
  const [tableMenuOpen, setTableMenuOpen] = useState({ top: false, left: false });
  const [tableEditModeId, setTableEditModeId] = useState(null);

  useEffect(() => {
    const el = rootRef.current;
    if (!el) return;
    el.innerHTML = serializeDocument(docRef.current);
  }, []);

  useEffect(() => {
    if (transformHtmlRef.current === transformHtml) return;
    transformHtmlRef.current = transformHtml;
    const el = rootRef.current;
    if (!el) return;
    const selection = getSelectionOffsets(el);
    const scrollPositions = captureScrollPositions(el);
    el.innerHTML = serializeDocument(docRef.current);
    setSelectionOffsets(el, selection.from, selection.to);
    restoreScrollPositions(el, scrollPositions);
  }, [transformHtml]);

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
      const target = event.target instanceof Element ? event.target : null;
      const clickedVisual = target?.closest?.('[data-re-node="image"], table[data-table-id]');
      const clickedVisualId = clickedVisual?.getAttribute("data-id") || clickedVisual?.getAttribute("data-table-id");
      if (moveModeId && !target?.closest?.(".re-figure-actions") && clickedVisualId !== moveModeId) {
        rootRef.current?.querySelectorAll('[data-re-node="image"], table[data-table-id]').forEach((visual) => {
          visual.draggable = false;
          visual.querySelectorAll("img").forEach((image) => {
            image.draggable = false;
          });
          visual.classList.remove("is-move-mode", "is-dragging");
        });
        setMoveModeId(null);
        setMoveMode(null);
        setFigureDropIndicator(null);
        setFigureActions(null);
      }
      if (!wrap?.contains(event.target) && !ribbonTarget?.contains(event.target)) {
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
  }, [setLinkUI, setTableUI, setSymbolUI, wrapRef, moveModeId, ribbonTarget]);

  const emitDoc = (nextDoc, changeKind) => editorState.emitDoc(nextDoc, onChange, onHTMLChange, changeKind);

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

      let uploaded = null;
      if (typeof onUploadImage === "function") {
        uploaded = await onUploadImage(file);
      } else {
        const objectUrl = URL.createObjectURL(file);
        uploaded = { src: objectUrl, width: 780 };
      }

      applyTx((doc, selection) =>
        insertImage(doc, selection, {
          ...uploaded,
          alt: metadata.alt || "",
          caption: metadata.caption || "",
          width: Math.max(780, metadata.width || uploaded.width || 780),
          align: metadata.align || "center",
          wrap: metadata.wrap || "break-text",
        }),
        { changeKind: "visual" }
      );

      setImageUI({
        open: false,
        editingId: null,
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
      display: "inline",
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
    setTableEditModeId(null);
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
    const rowIndex = Number.isInteger(Number(cell.dataset.rowIndex))
      ? Number(cell.dataset.rowIndex)
      : Math.max(0, rows.indexOf(rowEl));
    const colIndex = Number.isInteger(Number(cell.dataset.columnIndex))
      ? Number(cell.dataset.columnIndex)
      : Math.max(0, Array.from(rowEl?.children || []).indexOf(cell));
    const declaredHeaderRows = table.getAttribute("data-header-rows");
    const headerRows = declaredHeaderRows !== null && Number.isInteger(Number(declaredHeaderRows))
      ? Math.max(0, Math.min(rows.length, Number(declaredHeaderRows)))
      : (Array.from(table.querySelectorAll("thead tr")).length || (table.querySelector("th") ? 1 : 0));
    const colCount = Math.max(0, ...Array.from(table.querySelectorAll("td, th")).map((item) =>
      Number(item.dataset.columnIndex || 0) + Math.max(1, Number(item.getAttribute("colspan")) || 1),
    ));
    if (
      hoveredTableRef.current === table
      && tableHoverUI.open
      && tableHoverUI.rowIndex === rowIndex
      && tableHoverUI.colIndex === colIndex
    ) {
      return;
    }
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
      isHeader: rowIndex < headerRows,
      headerRows,
      rowCount: rows.length,
      colCount,
      rowSpan: Math.max(1, Number(cell.getAttribute("rowspan")) || 1),
      colSpan: Math.max(1, Number(cell.getAttribute("colspan")) || 1),
    });
  };

  const getPopupPositionFromRect = (rect, preferred = "bottom") => {
    const wrap = wrapRef.current;
    if (!wrap || !rect) return { x: 16, y: 16 };

    const wrapRect = wrap.getBoundingClientRect();
    const width = 340;
    const rawX = rect.left - wrapRect.left + rect.width / 2 - width / 2;
    const x = clamp(rawX, 8, Math.max(8, wrapRect.width - width - 8));

    const belowY = rect.bottom - wrapRect.top + 10;
    const aboveY = rect.top - wrapRect.top - 126;
    let y = preferred === "top" ? Math.max(8, aboveY) : belowY;
    if (ribbonTarget) {
      const surfaceRect = wrap.closest(".editor-surface")?.getBoundingClientRect();
      const visibleTop = Math.max(0, surfaceRect?.top ?? 0);
      const visibleBottom = Math.min(window.innerHeight, surfaceRect?.bottom ?? window.innerHeight);
      const minY = visibleTop - wrapRect.top + 8;
      y = clamp(y, minY, Math.max(minY, visibleBottom - wrapRect.top - 200));
    }

    return { x, y };
  };

  const applyTx = (txFn, opts = {}) => {
    const el = rootRef.current;
    if (!el) return;

    const scrollPositions = captureScrollPositions(el);
    const liveDoc = htmlToDoc(el.innerHTML);
    docRef.current = liveDoc;

    const sel = editorState.getBestSelection();
    selectionRef.current = sel;

    const prev = liveDoc;
    const result = txFn(prev, sel);
    const next = result?.doc ? result.doc : prev;
    const nextSel = result?.selection || sel;

    if (!opts.skipHistory) pushHistory(prev, sel);

    const html = serializeDocument(next);
    el.innerHTML = html;
    if (selectedBlockType === "equation" && selectedBlockId) {
      Array.from(el.querySelectorAll('[data-re-node="equation"]'))
        .find(node => node.getAttribute("data-id") === selectedBlockId)?.classList.add("is-selected");
    }
    const activeEdit = activeInlineEditRef.current;
    if (activeEdit) {
      const activeElement = findInlineEditElement(el, activeEdit);
      if (activeElement) {
        activeElement.setAttribute("contenteditable", "true");
        activeElement.setAttribute("data-inline-editing", "true");
        activeInlineEditRef.current = { ...activeEdit, element: activeElement };
      } else {
        activeInlineEditRef.current = null;
      }
    }
    el.focus({ preventScroll: true });
    setSelectionOffsets(el, nextSel.from, nextSel.to);
    selectionRef.current = nextSel;
    selectionSnapshotRef.current = { ...nextSel, rect: getRangeRectSafe(el) };

    emitDoc(next, opts.changeKind);
    refreshUIFromDOMSelection();
    restoreScrollPositions(scrollPositions);
    return { doc: next, selection: nextSel };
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
        const captionRuns = Array.isArray(b.attrs?.captionContent)
          ? b.attrs.captionContent
          : [{ text: String(b.attrs?.caption || "") }];
        const captionMarks = checkRuns(captionRuns);
        if (captionMarks !== null) return captionMarks;
        abs += 1;
        const rows = b.rows || [];
        for (let rowIndex = 0; rowIndex < rows.length; rowIndex += 1) {
          const cells = rows[rowIndex].cells || [];
          for (let cellIndex = 0; cellIndex < cells.length; cellIndex += 1) {
            const c = cells[cellIndex];
            const cellMarks = checkRuns(c.content || []);
            if (cellMarks !== null) return cellMarks;
            if (cellIndex < cells.length - 1) abs += 1;
          }
          if (rowIndex < rows.length - 1) abs += 1;
        }
      } else if (b.type === "image") {
        abs += 1;
        const captionRuns = Array.isArray(b.captionContent)
          ? b.captionContent
          : [{ text: String(b.caption || "") }];
        const captionMarks = checkRuns(captionRuns);
        if (captionMarks !== null) return captionMarks;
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
    let anchorNode = root.querySelector('.is-selected[data-re-node="equation"]') || domSel?.anchorNode;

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

        const alignVal = window.getComputedStyle(bEl).textAlign || "left";
        ui.setAlignState(alignVal);
        const computedBlockStyle = window.getComputedStyle(bEl);
        const readParagraphValue = (dataAttribute, cssProperty, pixelsToValue, fallback) => {
          const dataValue = bEl.getAttribute(dataAttribute);
          if (dataValue !== null && Number.isFinite(Number(dataValue))) return Number(dataValue);
          const cssValue = Number.parseFloat(computedBlockStyle[cssProperty]);
          return Number.isFinite(cssValue) ? cssValue * pixelsToValue : fallback;
        };
        ui.setParagraphLayout({
          paragraphIndentLeftMm: readParagraphValue("data-paragraph-indent-left-mm", "marginLeft", 25.4 / 96, 0),
          paragraphIndentRightMm: readParagraphValue("data-paragraph-indent-right-mm", "marginRight", 25.4 / 96, 0),
          paragraphFirstLineIndentMm: readParagraphValue("data-paragraph-first-line-indent-mm", "textIndent", 25.4 / 96, 0),
          paragraphSpacingBeforePt: readParagraphValue("data-paragraph-spacing-before-pt", "marginTop", 0.75, 0),
          paragraphSpacingAfterPt: readParagraphValue("data-paragraph-spacing-after-pt", "marginBottom", 0.75, 8),
        });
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
    const activeFontFamily = activeMarks.find((mark) => mark.type === "fontFamily");
    ui.setFontFamilyState(activeFontFamily?.value || "__profile__");
    const activeTextCase = activeMarks.find((mark) => mark.type === "textCase");
    ui.setTextCaseState(activeTextCase?.value || "__profile__");
    const activeLinkMark = activeMarks.find((m) => m.type === "a");
    const isCitationLink = activeLinkMark?.href?.startsWith("pdp-citation:") === true;
    ui.setActiveMarks({
      b: activeMarks.some((m) => m.type === "b"),
      i: activeMarks.some((m) => m.type === "i"),
      u: activeMarks.some((m) => m.type === "u"),
      s: activeMarks.some((m) => m.type === "s"),
      sub: activeMarks.some((m) => m.type === "sub"),
      sup: activeMarks.some((m) => m.type === "sup"),
      a: Boolean(activeLinkMark && !isCitationLink),
    });

    if (activeLinkMark?.href && !isCitationLink) {
      const rect = getRangeRectSafe(root);
      const pos = getPopupPositionFromRect(rect, "bottom");
      ui.setLinkUI({
        open: true,
        href: activeLinkMark.href,
        x: pos.x,
        y: pos.y,
        selection: sel,
      });
    } else {
      ui.setLinkUI((prev) => (prev.open ? { ...prev, open: false } : prev));
    }
  }

  const openLinkModal = () => {
    const sel = editorState.getBestSelection();
    selectionRef.current = sel;
    const rect = getRangeRectSafe(rootRef.current);
    const pos = getPopupPositionFromRect(rect, "bottom");

    const curDoc = htmlToDoc(rootRef.current.innerHTML);
    const activeMarks = getSelectionInlineMarks(curDoc, sel);
    const linkMark = activeMarks.find((m) => m.type === "a");

    ui.setLinkUI({
      open: true,
      href: linkMark?.href || "",
      x: pos.x,
      y: pos.y,
      selection: sel,
    });
  };

  const applyLinkFromModal = (url) => {
    const targetSel = ui.linkUI.selection || editorState.getBestSelection();
    if (url) {
      applyTx((d) => setLink(d, targetSel, url));
    } else {
      applyTx((d) => unsetLink(d, targetSel));
    }
    ui.setLinkUI({ open: false, href: "", x: 0, y: 0, selection: null });
  };

  const removeLinkFromModal = () => {
    const targetSel = ui.linkUI.selection || editorState.getBestSelection();
    applyTx((d) => unsetLink(d, targetSel));
    ui.setLinkUI({ open: false, href: "", x: 0, y: 0, selection: null });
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
    applyTx((d, s) => insertTable(d, s, rows, cols, options), { changeKind: "visual" });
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
      if (hoveredTableRef.current?.getAttribute("data-table-id") === tableEditModeId) return;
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

  const setHoveredTableHeaderRows = (value) => {
    const tableId = hoveredTableRef.current?.getAttribute("data-table-id") || null;
    const headerRows = Math.max(0, Math.min(tableHoverUI.rowCount, Number(value) || 0));
    applyTx((doc) => txSetTableHeaderRows(doc, { tableId, headerRows }));
    setTableHoverUI((current) => ({ ...current, headerRows, isHeader: current.rowIndex < headerRows }));
  };

  const mergeHoveredCell = (direction) => {
    const tableId = hoveredTableRef.current?.getAttribute("data-table-id") || null;
    const endRow = direction === "below"
      ? tableHoverUI.rowIndex + tableHoverUI.rowSpan
      : tableHoverUI.rowIndex + tableHoverUI.rowSpan - 1;
    const endCol = direction === "right"
      ? tableHoverUI.colIndex + tableHoverUI.colSpan
      : tableHoverUI.colIndex + tableHoverUI.colSpan - 1;
    applyTx((doc) => txMergeTableCells(doc, {
      tableId,
      startRow: tableHoverUI.rowIndex,
      endRow,
      startCol: tableHoverUI.colIndex,
      endCol,
    }));
    setTableMenuOpen({ top: false, left: false });
  };

  const splitHoveredCell = () => {
    const tableId = hoveredTableRef.current?.getAttribute("data-table-id") || null;
    applyTx((doc) => txSplitTableCell(doc, {
      tableId,
      rowIndex: tableHoverUI.rowIndex,
      colIndex: tableHoverUI.colIndex,
    }));
    setTableMenuOpen({ top: false, left: false });
  };

  const removeEntireTable = () => {
    const tableId = hoveredTableRef.current?.getAttribute("data-table-id") || null;
    applyTx((doc) => txDeleteTable(doc, { tableId }));
    hoveredTableRef.current = null;
    setTableEditModeId(null);
    setTableHoverUI((prev) => ({ ...prev, open: false }));
    setTableMenuOpen({ top: false, left: false });
  };

  const toggleTableEditMode = (tableId) => {
    if (tableEditModeId === tableId) {
      setTableEditModeId(null);
      hoveredTableRef.current = null;
      setTableHoverUI((prev) => ({ ...prev, open: false }));
      setTableMenuOpen({ top: false, left: false });
      return;
    }

    const table = Array.from(rootRef.current?.querySelectorAll("table[data-table-id]") || [])
      .find((element) => element.getAttribute("data-table-id") === tableId);
    if (!table) {
      console.warn("Unable to find the requested table in the editor.", tableId);
      return;
    }

    const cell = table.querySelector("td, th");
    if (!cell) {
      console.warn("Unable to activate table editing because the table has no cells.", tableId);
      return;
    }

    clearTimeout(tableHoverCloseTimerRef.current);
    setTableEditModeId(tableId);
    syncTableUIFromCell(cell, table);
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

  const openImageEditor = useCallback((imgEl) => {
    const id = imgEl.getAttribute("data-id");
    if (!id) return;
    setImageUI({
      open: true,
      editingId: id,
      file: null,
      src: imgEl.getAttribute("data-src") || "",
      alt: imgEl.getAttribute("data-alt") || "",
      caption: imgEl.getAttribute("data-caption") || "",
      width: Number(imgEl.getAttribute("data-width")) || 780,
      align: imgEl.getAttribute("data-align") || "center",
      wrap: imgEl.getAttribute("data-wrap") || "break-text",
      uploading: false,
      error: "",
    });
  }, [setImageUI]);

  useEffect(() => {
    if (!imageEditRequest) return;
    const images = Array.from(rootRef.current?.querySelectorAll('[data-re-node="image"]') || []);
    const image = images.find((element) => element.getAttribute("data-id") === imageEditRequest.nodeId);
    if (!image) {
      console.warn("Unable to find the requested figure in the editor.", imageEditRequest.nodeId);
      return;
    }
    openImageEditor(image);
  }, [imageEditRequest?.nodeId, imageEditRequest?.requestId, openImageEditor]);

  const findInlineEditElement = (root, edit) => {
    if (!root || !edit) return null;
    if (edit.kind === "metadata") {
      return Array.from(root.querySelectorAll("[data-semantic-role][data-node-id]"))
        .find((element) => element.getAttribute("data-node-id") === edit.id) || null;
    }
    if (edit.kind === "image-caption") {
      const figure = Array.from(root.querySelectorAll('[data-re-node="image"]'))
        .find((element) => element.getAttribute("data-id") === edit.id);
      return figure?.querySelector("[data-visual-caption-content]") || null;
    }
    if (edit.kind === "table-caption") {
      const caption = Array.from(root.querySelectorAll(".re-table-caption"))
        .find((element) => element.getAttribute("data-caption-for") === edit.id);
      return caption?.querySelector("[data-visual-caption-content]") || null;
    }
    return null;
  };

  const endInlineEdit = () => {
    const activeEdit = activeInlineEditRef.current;
    if (!activeEdit) return;
    pendingInputSync.current?.();
    const element = activeEdit.element?.isConnected
      ? activeEdit.element
      : findInlineEditElement(rootRef.current, activeEdit);
    if (element) {
      element.setAttribute("contenteditable", "false");
      element.removeAttribute("data-inline-editing");
    }
    activeInlineEditRef.current = null;
  };

  const beginInlineEdit = (element, edit) => {
    if (disabled || !element) return;
    if (activeInlineEditRef.current && activeInlineEditRef.current.element !== element) {
      endInlineEdit();
    }
    element.setAttribute("contenteditable", "true");
    element.setAttribute("data-inline-editing", "true");
    activeInlineEditRef.current = { ...edit, element };
    element.focus();

    const selection = window.getSelection();
    if (
      !selection
      || !selection.anchorNode
      || !element.contains(selection.anchorNode)
      || !element.contains(selection.focusNode)
    ) {
      const range = document.createRange();
      range.selectNodeContents(element);
      range.collapse(false);
      selection?.removeAllRanges();
      selection?.addRange(range);
    }
    refreshUIFromDOMSelection();
  };

  const handleDoubleClick = (event) => {
    const eqEl = event.target?.closest?.('[data-re-node="equation"]');
    if (eqEl) {
      const id = eqEl.getAttribute("data-id");
      const rawAst = eqEl.getAttribute("data-equation");
      const source = eqEl.getAttribute("data-source") || "";
      const display = eqEl.getAttribute("data-display") === "block" ? "block" : "inline";
      let ast = { type: "row", children: [] };
      if (rawAst) {
        try {
          ast = JSON.parse(decodeURIComponent(rawAst));
        } catch {}
      }
      ast = equationAstForDisplay(source, ast);
      ui.setEquationUI({
        open: true,
        editingId: id,
        source,
        display,
        ast,
      });
      return;
    }

    const captionContainer = event.target?.closest?.("figcaption, .re-table-caption");
    if (captionContainer) {
      const captionContent = captionContainer.querySelector("[data-visual-caption-content]");
      const figure = captionContainer.closest('[data-re-node="image"]');
      const tableCaption = captionContainer.closest(".re-table-caption");
      if (figure) {
        beginInlineEdit(captionContent, { kind: "image-caption", id: figure.getAttribute("data-id") });
      } else if (tableCaption) {
        beginInlineEdit(captionContent, { kind: "table-caption", id: tableCaption.getAttribute("data-caption-for") });
      }
      return;
    }

    const metadataElement = event.target?.closest?.('[data-semantic-role][contenteditable="false"]');
    if (metadataElement && !metadataElement.closest('[data-re-node="image"]')) {
      beginInlineEdit(metadataElement, { kind: "metadata", id: metadataElement.getAttribute("data-node-id") });
      return;
    }

    const imgEl = event.target?.closest?.('[data-re-node="image"]');
    if (imgEl) {
      openImageEditor(imgEl);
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
      if (nodeType === "equation") {
        const range = document.createRange();
        range.selectNode(nodeEl);
        const selection = window.getSelection();
        selection?.removeAllRanges();
        selection?.addRange(range);
        editorState.captureSelectionSnapshot();
        refreshUIFromDOMSelection();
      }
      if (nodeType !== "image") setFigureActions(null);
    } else {
      setSelectedBlockId(null);
      setSelectedBlockType(null);
      if (!event.target?.closest?.("table[data-table-id]")) setFigureActions(null);
    }
  };

  const updateVisualActionsFromTarget = (target) => {
    if (target?.closest?.(".re-figure-actions") || figureTargetPromptOpen) {
      return;
    }
    const image = target?.closest?.('[data-re-node="image"]');
    const table = target?.closest?.("table[data-table-id]");
    const visual = image || table;
    const root = rootRef.current;
    if (!visual || !root?.contains(visual)) {
      const selectedImageActions = figureActions?.type === "image"
        && selectedBlockType === "image"
        && figureActions.id === selectedBlockId;
      if (figureActions && !selectedImageActions) setFigureActions(null);
      return;
    }

    const type = image ? "image" : "table";
    const id = image ? image.getAttribute("data-id") : table.getAttribute("data-table-id");
    if (!id) return;
    const host = image ? image : wrapRef.current;
    let position = null;
    if (table && host) {
      const tableRect = table.getBoundingClientRect();
      const hostRect = host.getBoundingClientRect();
      position = {
        top: tableRect.top - hostRect.top + host.scrollTop + tableRect.height / 2,
        left: tableRect.right - hostRect.left + host.scrollLeft - 24,
      };
    }
    setFigureActions((previous) => {
      if (
        previous?.id === id
        && previous?.host === host
        && previous?.element === visual
        && previous?.position?.top === position?.top
        && previous?.position?.left === position?.left
      ) return previous;
      return previous?.id === id
        ? { ...previous, host, element: visual, type, position }
        : { id, host, element: visual, type, position, menuOpen: false };
    });
  };

  const stopFigureMoveMode = () => {
    const root = rootRef.current;
    root?.querySelectorAll('[data-re-node="image"], table[data-table-id]').forEach((visual) => {
      visual.draggable = false;
      visual.querySelectorAll("img").forEach((image) => {
        image.draggable = false;
      });
      visual.classList.remove("is-move-mode", "is-dragging");
    });
    setMoveModeId(null);
    setMoveMode(null);
    setFigureDropIndicator(null);
  };

  const toggleFigureMoveMode = (mode = "free", targetNumber) => {
    if (!figureActions?.id) return;

    if (mode === "block" || mode === "line") {
      const target = getFigureMoveTarget(mode, targetNumber);
      if (!target) return false;
      if (moveModeId) stopFigureMoveMode();
      if (mode === "block") {
        applyTx((doc) => moveAtomicBlock(doc, figureActions.id, target.id, true), { changeKind: "visual" });
      } else {
        applyTx(
          (doc) => moveAtomicBlockToTextOffset(doc, figureActions.id, target.id, target.textOffset),
          { changeKind: "visual" }
        );
      }
      setFigureActions(null);
      return true;
    }

    if (moveModeId === figureActions.id && moveMode === "free") {
      stopFigureMoveMode();
      return true;
    }
    stopFigureMoveMode();
    const visual = figureActions.element?.isConnected
      ? figureActions.element
      : Array.from(rootRef.current?.querySelectorAll('[data-re-node="image"], table[data-table-id]') || [])
        .find((element) => (element.getAttribute("data-id") || element.getAttribute("data-table-id")) === figureActions.id);
    if (!visual) {
      console.warn("Unable to enter move mode because the visual is no longer in the editor.", figureActions.id);
      setFigureActions(null);
      return;
    }
    const usesPointerMove = visual.matches('[data-re-node="image"]');
    visual.draggable = !usesPointerMove;
    visual.querySelectorAll("img").forEach((image) => {
      image.draggable = !usesPointerMove;
    });
    visual.classList.add("is-move-mode");
    setMoveModeId(figureActions.id);
    setMoveMode(mode);
    setFigureActions((previous) => previous ? { ...previous, menuOpen: false } : previous);
    return true;
  };

  const handleFigureDragStart = (event) => {
    const visual = event.target?.closest?.('[data-re-node="image"], table[data-table-id]');
    const id = visual?.getAttribute("data-id") || visual?.getAttribute("data-table-id");
    if (!id || id !== moveModeId) {
      event.preventDefault();
      return;
    }
    event.dataTransfer?.setData("application/x-re-figure", id);
    event.dataTransfer?.setData("text/plain", `re-figure:${id}`);
    if (event.dataTransfer) {
      event.dataTransfer.effectAllowed = "move";
      event.dataTransfer.dropEffect = "move";
    }
    visual.classList.add("is-dragging");
  };

  const handleFigureDragEnd = () => {
    rootRef.current?.querySelectorAll('[data-re-node="image"], table[data-table-id]').forEach((visual) => {
      visual.classList.remove("is-dragging");
    });
    setFigureDropIndicator(null);
  };

  const getVisualLinesForBlock = (root, documentModel, block, blockIndex, element, includeOffsets = true, selectedLineIndex = null) => {
    if (!root || !element) return [];

    const range = document.createRange();
    range.selectNodeContents(element);
    const rects = Array.from(range.getClientRects())
      .filter((rect) => rect.width > 0 && rect.height > 0)
      .sort((a, b) => a.top - b.top || a.left - b.left);
    const lines = [];

    rects.forEach((rect) => {
      let line = lines.find((candidate) => Math.abs(candidate.top - rect.top) < 2);
      if (!line) {
        line = { top: rect.top, bottom: rect.bottom, left: rect.left, right: rect.right };
        lines.push(line);
      } else {
        line.top = Math.min(line.top, rect.top);
        line.bottom = Math.max(line.bottom, rect.bottom);
        line.left = Math.min(line.left, rect.left);
        line.right = Math.max(line.right, rect.right);
      }
    });

    const blockStart = includeOffsets ? docToTextIndexMap(documentModel).starts[blockIndex] || 0 : 0;
    const blockLength = includeOffsets
      ? (block.content || []).reduce((length, item) => length + inlineNodeIndexLength(item), 0)
      : 0;
    let measuredOffsets = null;
    const measureOffsetsFromText = () => {
      if (measuredOffsets) return measuredOffsets;
      measuredOffsets = lines.map(() => ({ startOffset: null, endOffset: null }));
      let textOffset = 0;
      const addRect = (rect, startOffset, endOffset) => {
        if (!rect || rect.height <= 0) return;
        let nearestLineIndex = 0;
        lines.forEach((line, index) => {
          if (Math.abs(rect.top - line.top) < Math.abs(rect.top - lines[nearestLineIndex].top)) {
            nearestLineIndex = index;
          }
        });
        const measured = measuredOffsets[nearestLineIndex];
        measured.startOffset = measured.startOffset == null ? startOffset : Math.min(measured.startOffset, startOffset);
        measured.endOffset = measured.endOffset == null ? endOffset : Math.max(measured.endOffset, endOffset);
      };
      const visit = (node) => {
        if (node.nodeType === Node.ELEMENT_NODE && node.getAttribute("data-re-node") === "equation") {
          addRect(node.getBoundingClientRect(), textOffset, textOffset + 1);
          textOffset += 1;
          return;
        }
        if (node.nodeType === Node.TEXT_NODE) {
          const value = node.nodeValue || "";
          for (let index = 0; index < value.length; index += 1) {
            if (value[index] === "\u200B" || value[index] === "\uFEFF") continue;
            const characterRange = document.createRange();
            characterRange.setStart(node, index);
            characterRange.setEnd(node, index + 1);
            addRect(characterRange.getBoundingClientRect(), textOffset, textOffset + 1);
            textOffset += 1;
          }
          return;
        }
        Array.from(node.childNodes || []).forEach(visit);
      };
      visit(element);
      return measuredOffsets;
    };
    const absoluteOffsetAt = (x, y) => {
      let point = null;
      if (document.caretPositionFromPoint) {
        const position = document.caretPositionFromPoint(x, y);
        if (position) point = { node: position.offsetNode, offset: position.offset };
      } else {
        const caretRange = document.caretRangeFromPoint?.(x, y);
        if (caretRange) point = { node: caretRange.startContainer, offset: caretRange.startOffset };
      }
      return point ? getAbsoluteOffsetAtPoint(root, point.node, point.offset) : null;
    };

    return lines.map((line, index) => {
      if (!includeOffsets || (selectedLineIndex != null && selectedLineIndex !== index)) return line;
      const centerY = (line.top + line.bottom) / 2;
      const start = absoluteOffsetAt(line.left + 1, centerY);
      const end = absoluteOffsetAt(Math.max(line.left + 1, line.right - 1), centerY);
      const fallback = start == null || end == null ? measureOffsetsFromText()[index] : null;
      return {
        ...line,
        startOffset: Math.max(0, Math.min(
          blockLength,
          start == null ? (fallback?.startOffset ?? 0) : start - blockStart
        )),
        endOffset: Math.max(0, Math.min(
          blockLength,
          end == null ? (fallback?.endOffset ?? blockLength) : end - blockStart
        )),
      };
    });
  };

  const getFigureBlockTargets = (targetType) => {
    const root = rootRef.current;
    if (!root || !/^h[1-3]$/.test(targetType)) return [];
    const seen = new Set();
    return Array.from(root.querySelectorAll(`${targetType}[data-node-id]`))
      .filter((element) => {
        const id = element.getAttribute("data-node-id");
        if (!id || seen.has(id)) return false;
        seen.add(id);
        return true;
      })
      .map((element) => ({ id: element.getAttribute("data-node-id"), text: element.textContent.replace(/\s+/g, " ").trim() }));
  };

  const getFigureMoveTarget = (mode, targetValue) => {
    const root = rootRef.current;
    if (!root) return null;
    if (mode === "block") {
      if (targetValue?.type === "p") {
        const targetIndex = Number(targetValue.number) - 1;
        if (!Number.isInteger(targetIndex) || targetIndex < 0) return null;
        if (paragraphTargetMarkers) {
          const marker = paragraphTargetMarkers.find((candidate) => candidate.label.toUpperCase() === `P${targetIndex + 1}`);
          return marker ? { id: marker.nodeId } : null;
        }
        const paragraph = Array.from(root.querySelectorAll("p[data-node-id]"))[targetIndex];
        return paragraph ? { id: paragraph.getAttribute("data-node-id") } : null;
      }
      if (/^h[1-3]$/.test(targetValue?.type || "")) {
        const heading = Array.from(root.querySelectorAll(`${targetValue.type}[data-node-id]`)).find(
          (element) => element.getAttribute("data-node-id") === targetValue.id
        );
        return heading ? { id: targetValue.id } : null;
      }
      return null;
    }

    if (mode === "line" && lineTargetMarkers) {
      const marker = lineTargetMarkers.find((candidate) => candidate.number === Number(targetValue));
      if (!marker) return null;
      const documentModel = htmlToDoc(root.innerHTML);
      const blockIndex = documentModel.content.findIndex((block) => block.id === marker.nodeId);
      const block = documentModel.content[blockIndex];
      if (blockIndex < 0 || !block || !["p", "h"].includes(block.type)) return null;
      const blockElements = Array.from(root.querySelectorAll("p[data-node-id], h1[data-node-id], h2[data-node-id], h3[data-node-id]"));
      const element = blockElements.find((candidate) => candidate.getAttribute("data-node-id") === marker.nodeId);
      const lines = getVisualLinesForBlock(root, documentModel, block, blockIndex, element, false);
      if (!lines.length) return null;
      const lineIndex = lines.reduce((closestIndex, candidate, index) =>
        Math.abs(candidate.top - marker.clientTop) < Math.abs(lines[closestIndex].top - marker.clientTop)
          ? index
          : closestIndex,
      0);
      const detailedLines = getVisualLinesForBlock(root, documentModel, block, blockIndex, element, true, lineIndex);
      const selectedLine = detailedLines[lineIndex];
      return selectedLine ? { id: block.id, textOffset: selectedLine.endOffset } : null;
    }

    const documentModel = htmlToDoc(root.innerHTML);
    const targetIndex = Number(targetValue) - 1;
    if (!Number.isInteger(targetIndex) || targetIndex < 0) return null;
    const blockElements = Array.from(root.querySelectorAll("p[data-node-id], h1[data-node-id], h2[data-node-id], h3[data-node-id]"));
    const elementsById = new Map(blockElements.map((element) => [element.getAttribute("data-node-id"), element]));
    let currentTargetIndex = 0;

    for (let blockIndex = 0; blockIndex < documentModel.content.length; blockIndex += 1) {
      const block = documentModel.content[blockIndex];
      if (!["p", "h"].includes(block.type) || !block.id) continue;

      const element = elementsById.get(block.id);
      const lines = getVisualLinesForBlock(root, documentModel, block, blockIndex, element, false);
      if (targetIndex >= currentTargetIndex + lines.length) {
        currentTargetIndex += lines.length;
        continue;
      }

      const selectedLineIndex = targetIndex - currentTargetIndex;
      const detailedLines = getVisualLinesForBlock(root, documentModel, block, blockIndex, element, true, selectedLineIndex);
      const selectedLine = detailedLines[selectedLineIndex];
      return selectedLine ? { id: block.id, textOffset: selectedLine.endOffset } : null;
    }

    return null;
  };

  const getFigureDropPlacement = (event, excludedId = moveModeId) => {
    const root = rootRef.current;
    const wrapper = wrapRef.current;
    if (!root || !wrapper) return null;

    const currentDoc = docRef.current || defaultDoc();
    const blockById = new Map(currentDoc.content.map((block) => [block.id, block]));
    const candidates = Array.from(root.querySelectorAll("p[data-node-id], p[data-id], h1[data-node-id], h1[data-id], h2[data-node-id], h2[data-id], h3[data-node-id], h3[data-id], h4[data-node-id], h4[data-id], h5[data-node-id], h5[data-id], h6[data-node-id], h6[data-id], li[data-node-id], li[data-id]"))
      .map((element) => {
        const id = element.getAttribute("data-node-id") || element.getAttribute("data-id");
        const block = blockById.get(id);
        return { element, id, block };
      })
      .filter(({ id, block }) => id && id !== excludedId && block && ["p", "h", "li"].includes(block.type))
      .map((candidate) => {
        const rect = candidate.element.getBoundingClientRect();
        const dx = Math.max(rect.left - event.clientX, 0, event.clientX - rect.right);
        const dy = Math.max(rect.top - event.clientY, 0, event.clientY - rect.bottom);
        return { ...candidate, rect, distance: dx * dx + dy * dy };
      })
      .sort((a, b) => a.distance - b.distance);
    const target = candidates[0];
    if (!target) return null;

    const rootRect = root.getBoundingClientRect();
    const wrapperRect = wrapper.getBoundingClientRect();
    const after = event.clientY > (target.rect.top + target.rect.bottom) / 2;
    const top = (after ? target.rect.bottom : target.rect.top) - wrapperRect.top - wrapper.clientTop;

    return {
      targetId: target.id,
      after,
      top,
      left: rootRect.left - wrapperRect.left - wrapper.clientLeft,
      width: rootRect.width,
    };
  };

  const handleFigurePointerDown = (event) => {
    if (disabled || event.button !== 0 || event.target?.closest?.(".re-figure-actions, .re-image-resize-handle, .re-image-rotate-handle")) return;
    const image = event.target?.closest?.('[data-re-node="image"]');
    const id = image?.getAttribute("data-id");
    if (!image || id !== moveModeId || !rootRef.current?.contains(image)) return;

    const hasPosition = image.getAttribute("data-floating-position") === "true";
    const initialX = hasPosition ? Number(image.getAttribute("data-floating-x")) || 0 : 0;
    const initialY = hasPosition ? Number(image.getAttribute("data-floating-y")) || 0 : 0;
    const rect = image.getBoundingClientRect();
    event.preventDefault();
    figurePointerDragRef.current = {
      id,
      pointerId: event.pointerId,
      startX: event.clientX,
      startY: event.clientY,
      initialX,
      initialY,
      nextX: initialX,
      nextY: initialY,
      scaleX: image.offsetWidth > 0 ? rect.width / image.offsetWidth : 1,
      scaleY: image.offsetHeight > 0 ? rect.height / image.offsetHeight : 1,
      grabX: (event.clientX - rect.left) / (image.offsetWidth > 0 ? rect.width / image.offsetWidth : 1),
      grabY: (event.clientY - rect.top) / (image.offsetHeight > 0 ? rect.height / image.offsetHeight : 1),
      usesTextWrap: /^(square|tight|through)-(left|right)$/.test(image.getAttribute("data-wrap") || ""),
      originalTransform: image.style.transform,
      image,
      dragging: false,
    };
  };

  const handleFigurePointerMove = (event) => {
    const drag = figurePointerDragRef.current;
    if (!drag || drag.pointerId !== event.pointerId) return;

    if (!drag.dragging) {
      if (Math.hypot(event.clientX - drag.startX, event.clientY - drag.startY) < 4) return;
      drag.dragging = true;
      drag.image.classList.add("is-dragging");
      if (!event.currentTarget.hasPointerCapture(event.pointerId)) {
        event.currentTarget.setPointerCapture(event.pointerId);
      }
    }

    const deltaX = (event.clientX - drag.startX) / drag.scaleX;
    const deltaY = (event.clientY - drag.startY) / drag.scaleY;
    drag.nextX = Math.round((drag.initialX + deltaX) * 100) / 100;
    drag.nextY = Math.round((drag.initialY + deltaY) * 100) / 100;
    const previewX = drag.usesTextWrap ? deltaX : drag.nextX;
    const previewY = drag.usesTextWrap ? deltaY : drag.nextY;
    drag.image.style.transform = `translate(${previewX}px, ${previewY}px)`;
  };

  const finishFigurePointerDrag = (event, cancelled = false) => {
    const drag = figurePointerDragRef.current;
    if (!drag || drag.pointerId !== event.pointerId) return;

    figurePointerDragRef.current = null;
    drag.image.classList.remove("is-dragging");
    if (event.currentTarget.hasPointerCapture(event.pointerId)) {
      event.currentTarget.releasePointerCapture(event.pointerId);
    }
    if (!drag.dragging || cancelled) {
      if (drag.originalTransform) drag.image.style.transform = drag.originalTransform;
      else drag.image.style.removeProperty("transform");
      setFigureDropIndicator(null);
      return;
    }

    event.preventDefault();

    suppressFigureClickRef.current = true;
    setTimeout(() => {
      suppressFigureClickRef.current = false;
    }, 0);
    const desiredLeft = event.clientX - drag.grabX;
    const desiredTop = event.clientY - drag.grabY;
    const placement = getFigureDropPlacement(
      { clientX: desiredLeft, clientY: desiredTop },
      drag.id
    );
    if (!placement) {
      if (drag.originalTransform) drag.image.style.transform = drag.originalTransform;
      else drag.image.style.removeProperty("transform");
      setFigureDropIndicator(null);
      return;
    }

    const root = rootRef.current;
    const currentDoc = root ? htmlToDoc(root.innerHTML) : null;
    if (!root || !currentDoc) return;
    const selection = editorState.getBestSelection();
    const reanchoredDoc = moveAtomicBlock(currentDoc, drag.id, placement.targetId, false).doc;
    const resetPositionDoc = updateAtomicBlock(reanchoredDoc, drag.id, {
      floatingPosition: { x: 0, y: 0 },
    }).doc;
    root.innerHTML = serializeDocument(resetPositionDoc);
    docRef.current = resetPositionDoc;

    const movedFigure = Array.from(root.querySelectorAll('[data-re-node="image"]'))
      .find((element) => element.getAttribute("data-id") === drag.id);
    if (!movedFigure) {
      root.innerHTML = serializeDocument(currentDoc);
      docRef.current = currentDoc;
      console.error(`Unable to find moved image ${drag.id} after re-anchoring.`);
      return;
    }

    const figureRect = movedFigure.getBoundingClientRect();
    const wrap = movedFigure.getAttribute("data-wrap") || "";
    const floatSide = wrap.endsWith("-right") ? "right" : wrap.endsWith("-left") ? "left" : null;
    const x = floatSide === "left"
      ? Math.max(0, desiredLeft - figureRect.left)
      : floatSide === "right"
        ? Math.max(0, figureRect.left - desiredLeft)
        : desiredLeft - figureRect.left;
    const y = Math.max(0, desiredTop - figureRect.top);

    pushHistory(currentDoc, selection);
    applyTx(
      (doc) => updateAtomicBlock(doc, drag.id, {
        floatingPosition: { x, y },
      }),
      { changeKind: "visual", skipHistory: true }
    );
    selectionRef.current = selection;
    setSelectionOffsets(root, selection.from, selection.to);
    stopFigureMoveMode();
    setFigureActions(null);
    setFigureDropIndicator(null);
  };

  const handleEditorDrop = (event) => {
    const customData = event.dataTransfer?.getData("application/x-re-figure") || "";
    const plainData = event.dataTransfer?.getData("text/plain") || "";
    const movingId = customData || (plainData.startsWith("re-figure:") ? plainData.slice("re-figure:".length) : "");
    if (movingId) {
      event.preventDefault();
      const placement = getFigureDropPlacement(event);
      if (!placement) {
        setFigureDropIndicator(null);
        return;
      }
      applyTx(
        (doc) => moveAtomicBlock(doc, movingId, placement.targetId, placement.after),
        { changeKind: "visual" }
      );
      stopFigureMoveMode();
      setFigureActions(null);
      return;
    }

    const imageFile = Array.from(event.dataTransfer?.files || []).find((file) =>
      file.type.startsWith("image/")
    );
    if (imageFile) {
      event.preventDefault();
      uploadAndInsertImage(imageFile);
    }
  };

  const onKeyDown = (e) => {
    if (disabled) return;
    if (["Backspace", "Delete", "Enter"].includes(e.key) && !e.isComposing && !e.nativeEvent?.isComposing) prepareNativeInput();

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

      const root = rootRef.current;
      if (root) {
        const document = htmlToDoc(root.innerHTML);
        const selection = editorState.getBestSelection();
        const appendixTargets = getAppendixDeletionTargets(document, selection);
        if (appendixTargets.length) {
          e.preventDefault();
          const appendixLabels = appendixTargets.map(({ label }) => label).join(", ");
          const confirmed = window.confirm(
            `Deleting ${appendixLabels} will also delete its heading and all of its content. Remaining appendices will be renumbered. Continue?`
          );
          if (!confirmed) return;
          applyTx((doc, currentSelection) => removeAppendices(doc, currentSelection));
          return;
        }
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
      applyTx((d, s) => indentBlock(d, s, e.shiftKey ? -1 : 1, ui.paragraphLayout.paragraphFirstLineIndentMm));
    }
  };

  const handleFormatChange = (v) => {
    ui.setFormat(v);
    if (v === "p") applyTx((d, s) => setBlockType(d, s, "p"));
    else if (v === "h1") applyTx((d, s) => setBlockType(d, s, "h", 1));
    else if (v === "h2") applyTx((d, s) => setBlockType(d, s, "h", 2));
    else if (v === "h3") applyTx((d, s) => setBlockType(d, s, "h", 3));
    else if (v === "code") applyTx((d, s) => setBlockType(d, s, "code"));
    else if (v.startsWith("role:")) {
      const role = v.slice(5);
      const result = applyTx((d, s) => setSemanticRole(d, s, role));
      if (role === "references" && result) {
        onReferencesIdentified?.(getSelectedReferenceBlocks(result.doc, result.selection));
      }
    }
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

    const sel = getSelectionOffsets(el);

    if (sel && sel.from < sel.to) {
      selectionRef.current = { ...sel };
      selectionSnapshotRef.current = { ...sel, rect: null };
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

  const handleFontFamilyChange = (v) => {
    ui.setFontFamilyState(v);
    applyTx((d, s) => setFontFamily(d, s, v));
  };

  const handleTextCaseChange = (v) => {
    ui.setTextCaseState(v);
    applyTx((d, s) => setTextCase(d, s, v));
  };

  const handleScheduleSyncFromDOM = () => {
    clearTimeout(inputSyncTimer.current);
    inputSyncTimer.current = null;
    if (disabled) return;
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

  pendingInputSync.current = handleScheduleSyncFromDOM;
  const scheduleInputSync = () => {
    clearTimeout(inputSyncTimer.current);
    inputSyncTimer.current = setTimeout(() => pendingInputSync.current?.(), 100);
  };

  useEffect(() => {
    const handleOutsidePointerDown = (event) => {
      const activeEdit = activeInlineEditRef.current;
      const target = event.target?.nodeType === Node.ELEMENT_NODE
        ? event.target
        : event.target?.parentElement;
      if (!activeEdit || activeEdit.element?.contains(target)) return;
      if (target?.closest?.(".re-toolbar, .document-ribbon, .re-256-color-picker, .re-link-pop, .re-symbol-popup")) return;
      endInlineEdit();
    };
    const handleEscape = (event) => {
      if (event.key !== "Escape" || !activeInlineEditRef.current) return;
      event.preventDefault();
      event.stopPropagation();
      endInlineEdit();
    };
    document.addEventListener("mousedown", handleOutsidePointerDown, true);
    document.addEventListener("keydown", handleEscape, true);
    return () => {
      document.removeEventListener("mousedown", handleOutsidePointerDown, true);
      document.removeEventListener("keydown", handleEscape, true);
    };
  }, []);

  const handleBlur = (event) => {
    if (event.relatedTarget?.closest?.(".re-figure-actions")) return;
    handleScheduleSyncFromDOM();
    ui.setWordCount(editorState.calculateWordCount());
  };

  const actionVisual = figureActions
    ? docRef.current?.content?.find((block) => block.id === figureActions.id)
    : null;
  const actionImageElement = figureActions?.type === "image"
    ? figureActions.element?.isConnected
      ? figureActions.element
      : figureActions.host?.isConnected
        ? figureActions.host
        : null
    : null;
  const updateImageProperties = (updates) => {
    const imageId = figureActions?.id;
    if (!imageId) return;
    applyTx((doc) => updateAtomicBlock(doc, imageId, updates), { changeKind: "visual" });
    const image = Array.from(rootRef.current?.querySelectorAll('[data-re-node="image"]') || [])
      .find((element) => element.getAttribute("data-id") === imageId);
    if (!image) {
      setFigureActions(null);
      setSelectedBlockId(null);
      setSelectedBlockType(null);
      return;
    }
    image.classList.add("is-selected");
    setFigureActions((previous) => previous?.id === imageId
      ? { ...previous, host: image, element: image, menuOpen: false }
      : previous);
  };
  const tableHoverEditEnabled = Boolean(
    tableEditModeId && tableEditModeId === hoveredTableRef.current?.getAttribute("data-table-id")
  );

  return (
    <div
      ref={wrapRef}
      className={["re-wrap", paginatedLayout ? "re-wrap--paged" : "", className].filter(Boolean).join(" ")}
      style={dimensions ? { ...style, "--re-page-width": `${dimensions.widthMm}mm`, "--re-page-height": `${dimensions.heightMm}mm`, "--re-page-gap": "24px" } : style}
      onMouseMove={(event) => {
        updateTableHoverUIFromTarget(event.target);
        updateVisualActionsFromTarget(event.target);
      }}
      onMouseLeave={(event) => {
        if (event.relatedTarget?.closest?.(".re-figure-actions") || figureTargetPromptOpen) return;
        scheduleTableHoverClose();
        if (
          selectedBlockType === "image"
          && selectedBlockId
          && figureActions?.id === selectedBlockId
          && figureActions?.type === "image"
        ) return;
        setFigureActions(null);
      }}
      onPointerDown={handleFigurePointerDown}
      onPointerMove={handleFigurePointerMove}
      onPointerUp={finishFigurePointerDrag}
      onPointerCancel={(event) => finishFigurePointerDrag(event, true)}
      onClick={(e) => {
        if (suppressFigureClickRef.current) {
          suppressFigureClickRef.current = false;
          return;
        }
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
        fontFamily={ui.fontFamily}
        textCase={ui.textCase}
        activeMarks={ui.activeMarks}
        onCaptureSelection={captureCurrentSelection}
        onUndo={undo}
        onRedo={redo}
        onToggleMark={(mark) => applyTx((d, s) => toggleInlineMark(d, s, mark))}
        onSetBlockType={(type, level) => applyTx((d, s) => setBlockType(d, s, type, level))}
        onToggleList={(type) => applyTx((d, s) => toggleList(d, s, type))}
        onSetAlign={(alignment) => applyTx((d, s) => setAlign(d, s, alignment))}
        onIndent={(amount) => applyTx((d, s) => indentBlock(d, s, amount, ui.paragraphLayout.paragraphFirstLineIndentMm))}
        paragraphLayout={ui.paragraphLayout}
        onParagraphLayoutChange={(attribute, value) => applyTx((d, s) => setParagraphLayout(d, s, attribute, value))}
        onInsertTable={openTablePopup}
        onInsertTableDimensions={(rows, cols) => insertTableWithDimensions(rows, cols)}
        onInsertImage={(source = "file") => setImageUI({
          open: true,
          source,
          editingId: null,
          file: null,
          src: "",
          alt: "",
          caption: "",
          width: 780,
          align: "center",
          wrap: "break-text",
          uploading: false,
          error: "",
        })}
        onImportWord={onImportWord}
        onInsertEquation={openEquationModal}
        onInsertSymbol={() => ui.setSymbolUI((prev) => ({ ...prev, open: true }))}
        onInsertAppendix={() => applyTx((doc) => insertAppendix(doc))}
        onInsertAppendixSection={() => applyTx((doc) => insertAppendixSection(doc))}
        onSetColor={(col) => applyTx((d, s) => setColor(d, s, col))}
        onSetHighlight={(col) => applyTx((d, s) => setHighlight(d, s, col))}
        onSetFontSize={(size) => applyTx((d, s) => setFontSize(d, s, size))}
        onOpenLink={openLinkModal}
        onFormatChange={handleFormatChange}
        onAlignChange={handleAlignChange}
        onColorChange={handleColorChange}
        onHighlightChange={handleHighlightChange}
        onFontSizeChange={handleFontSizeChange}
        onFontFamilyChange={handleFontFamilyChange}
        onTextCaseChange={handleTextCaseChange}
        pageLayout={pageLayout}
        onPageLayoutChange={onPageLayoutChange}
        onInsertBreak={(kind) => applyTx((doc, selection) => insertLayoutBreak(doc, selection, kind))}
        navigationOpen={navigationOpen}
        onToggleNavigation={onToggleNavigation}
        showNavigationToggle={showNavigationToggle}
        ribbonTarget={ribbonTarget}
        ribbonTab={ribbonTab}
      />

      {paginationError && <div role="alert" className="re-pagination-error">{paginationError}</div>}
      {(actionVisual?.type === "image" || actionVisual?.type === "table") && figureActions ? (
        figureActions.host && createPortal(
          <ImageToolbar
            block={actionVisual}
            imageElement={actionImageElement}
            selected={selectedBlockType === "image" && selectedBlockId === figureActions.id}
            actionScale={visualActionZoom ? 1 / visualActionZoom : 1}
            actionStyle={figureActions.type === "table" && figureActions.position
              ? { top: figureActions.position.top, left: figureActions.position.left, right: "auto" }
              : figureActions.type === "image" && visualActionZoom !== 1
                ? { zoom: 1 / visualActionZoom }
              : undefined}
            menuOpen={Boolean(figureActions.menuOpen)}
            moveMode={moveMode}
            moveActive={moveModeId === figureActions.id}
            tableEditMode={figureActions.type === "table" && tableEditModeId === figureActions.id}
            getBlockTargets={getFigureBlockTargets}
            onTargetPromptChange={setFigureTargetPromptOpen}
            onToggleMenu={() => setFigureActions((previous) => previous ? { ...previous, menuOpen: !previous.menuOpen } : previous)}
            onEdit={() => {
              if (figureActions.type === "table") {
                toggleTableEditMode(figureActions.id);
              } else {
                const figure = Array.from(rootRef.current?.querySelectorAll('[data-re-node="image"]') || [])
                  .find((element) => element.getAttribute("data-id") === figureActions.id);
                if (figure) openImageEditor(figure);
              }
              setFigureActions((previous) => previous ? { ...previous, menuOpen: false } : previous);
            }}
            onCaption={() => {
              if (onEditTableCaption) {
                onEditTableCaption(figureActions.id);
              } else {
                console.warn("Table caption editing is not configured for this editor.", figureActions.id);
              }
              setFigureActions((previous) => previous ? { ...previous, menuOpen: false } : previous);
            }}
            onMove={toggleFigureMoveMode}
            onWrapChange={(wrap) => {
              updateImageProperties({ wrap });
              if (wrap === "inline") {
                if (moveModeId) stopFigureMoveMode();
              } else if (moveModeId !== figureActions.id) {
                toggleFigureMoveMode("free");
              }
            }}
            onResize={(width) => updateImageProperties({ width })}
            onRotate={(rotation) => updateImageProperties({ rotation })}
            onDelete={() => {
              applyTx((doc) => removeAtomicBlock(doc, figureActions.id), { changeKind: "visual" });
              if (moveModeId === figureActions.id) stopFigureMoveMode();
              setFigureActions(null);
              setSelectedBlockId(null);
              setSelectedBlockType(null);
            }}
          />,
          figureActions.host
        )
      ) : null}

      <div className={`re-content-layout ${showNavigationToggle ? `re-content-layout--with-navigation ${navigationOpen ? "re-content-layout--navigation-open" : "re-content-layout--navigation-closed"}` : ""}`}>
        {showNavigationToggle ? navigationContent : null}
        <Editor
        rootRef={rootRef}
        placeholder={placeholder}
        disabled={disabled}
        pageLayout={pageLayout}
        paginated={paginated}
        pageCount={pageCount}
        lineNumberMarkers={layoutLineMarkers}
        overlayContent={overlayContent}
        onBeforeInput={(event) => { if (!event.nativeEvent?.isComposing) prepareNativeInput(); }}
        onCopy={(event) => {
          if (!pageLayout || !event.clipboardData) return;
          const selection = window.getSelection();
          if (!selection?.rangeCount) return;
          const fragment = selection.getRangeAt(0).cloneContents();
          if (!fragment.querySelector("[data-re-page-break]")) return;
          fragment.querySelectorAll("[data-re-page-break]").forEach((marker) => marker.remove());
          const copy = document.createElement("div");
          copy.append(fragment);
          event.preventDefault();
          event.clipboardData.setData("text/html", copy.innerHTML);
          event.clipboardData.setData("text/plain", docToPlainText(htmlToDoc(copy.innerHTML)));
        }}
        onInput={scheduleInputSync}
        onBlur={handleBlur}
        onKeyDown={onKeyDown}
        onKeyUp={(event) => {
          if (["ArrowLeft", "ArrowRight", "ArrowUp", "ArrowDown", "Home", "End", "PageUp", "PageDown"].includes(event.key) || event.ctrlKey || event.metaKey) refreshUIFromDOMSelection();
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

          const htmlData = clipboardData.getData("text/html") || "";
          const plainText = clipboardData.getData("text/plain") || "";
          const parser = htmlData ? new DOMParser() : null;
          const parsedClipboard = parser?.parseFromString(htmlData, "text/html");
          const clipboardTable = parsedClipboard?.querySelector("table");
          const tableRows = clipboardTable ? Array.from(clipboardTable.querySelectorAll("tr")) : [];
          const isWordClipboard = /class\s*=\s*["'][^"']*Mso|mso-|WordSection|schemas-microsoft\.com\/office\/word/i.test(htmlData);

          if (isWordClipboard && clipboardTable) {
            event.preventDefault();
            event.stopPropagation();

            const formattedHtml = document.createElement("div");
            const cloneWordContent = (node) => {
              const clone = node.cloneNode(true);
              const elements = [clone, ...clone.querySelectorAll("*")];
              elements.forEach((element) => {
                element.removeAttribute("width");
                element.removeAttribute("height");
                if (!element.hasAttribute("style")) return;
                [
                  "width", "min-width", "max-width", "height", "min-height", "max-height",
                  "column-width", "column-count", "margin-left", "margin-right", "padding-left",
                  "padding-right", "text-indent", "left", "right", "float", "position",
                ]
                  .forEach((property) => element.style.removeProperty(property));
                if (!element.getAttribute("style")?.trim()) element.removeAttribute("style");
              });
              return clone;
            };
            const appendWordRow = (row) => {
              const cells = Array.from(row.children).filter((child) => /^(TD|TH)$/.test(child.tagName));
              if (!cells.length) return;

              const cellTexts = cells.map((cell) => (cell.textContent || "").trim());
              const markerMatch = cells.length > 1 && /^([•·▪◦‣*-]|\d+[.)])$/.exec(cellTexts[0]);
              if (markerMatch) {
                const listTag = /^\d/.test(markerMatch[1]) ? "ol" : "ul";
                const previousList = formattedHtml.lastElementChild;
                const list = previousList?.tagName?.toLowerCase() === listTag ? previousList : document.createElement(listTag);
                const item = document.createElement("li");
                cells.slice(1).forEach((cell) => Array.from(cell.childNodes).forEach((child) => {
                  item.append(child.nodeType === Node.ELEMENT_NODE ? cloneWordContent(child) : child.cloneNode(true));
                }));
                list.append(item);
                if (list !== previousList) formattedHtml.append(list);
                return;
              }

              cells.forEach((cell) => {
                const content = Array.from(cell.childNodes);
                if (!content.length) return;
                content.forEach((child) => {
                  if (child.nodeType === Node.ELEMENT_NODE && child.matches("p, h1, h2, h3, ul, ol, pre, blockquote")) {
                    const cleanChild = cloneWordContent(child);
                    const headingClass = String(cleanChild.className || "").match(/MsoHeading([1-3])/i);
                    if (headingClass && child.tagName.toLowerCase() === "p") {
                      const heading = document.createElement(`h${headingClass[1]}`);
                      heading.innerHTML = cleanChild.innerHTML;
                      formattedHtml.append(heading);
                    } else {
                      formattedHtml.append(cleanChild);
                    }
                    return;
                  }
                  if (child.nodeType === Node.TEXT_NODE && !child.textContent.trim()) return;
                  const paragraph = document.createElement("p");
                  paragraph.append(child.nodeType === Node.ELEMENT_NODE ? cloneWordContent(child) : child.cloneNode(true));
                  formattedHtml.append(paragraph);
                });
              });
            };

            Array.from(parsedClipboard.body.childNodes).forEach((node) => {
              if (node.nodeType === Node.ELEMENT_NODE && node.tagName.toLowerCase() === "table") {
                Array.from(node.querySelectorAll("tr")).filter((row) => row.closest("table") === node).forEach(appendWordRow);
              } else {
                formattedHtml.append(node);
              }
            });

            formattedHtml.querySelectorAll("p, h1, h2, h3, ul, ol, li, blockquote, pre, div, section").forEach((element) => {
              element.style.setProperty("width", "auto", "important");
              element.style.setProperty("max-width", "none", "important");
              element.style.removeProperty("margin-left");
              element.style.removeProperty("margin-right");
              element.style.removeProperty("text-indent");
              element.className = String(element.className || "")
                .split(/\s+/)
                .filter((name) => name && !/^Mso/i.test(name))
                .join(" ");
            });

            const editor = rootRef.current;
            const selection = window.getSelection();
            if (editor && selection?.rangeCount && editor.contains(selection.getRangeAt(0).commonAncestorContainer)) {
              document.execCommand("insertHTML", false, formattedHtml.innerHTML);
              setTimeout(handleScheduleSyncFromDOM, 0);
            }
            return;
          }

          // Treat real multi-column HTML tables and explicit tab-separated grids as tables.
          const multiColumnRowCount = tableRows.filter((row) => {
            const cells = Array.from(row.querySelectorAll("th, td"));
            return cells.filter((cell) => (cell.textContent || "").trim()).length > 1;
          }).length;
          const hasHTMLTable = Boolean(clipboardTable && tableRows.length > 1 && multiColumnRowCount / tableRows.length >= 0.8);
          const plainRows = plainText.includes("\t") && plainText.includes("\n") ? parseTabularText(plainText) : [];
          const multiCellPlainRows = plainRows.filter((row) => row.filter((cell) => cell.trim()).length > 1);
          const isTSVTable = !clipboardTable && plainRows.length > 1 && multiCellPlainRows.length / plainRows.length >= 0.8
            && new Set(multiCellPlainRows.map((row) => row.length)).size <= 1;

          if (hasHTMLTable || isTSVTable) {
            event.preventDefault();
            event.stopPropagation();

            let tableHTML = "";
            if (hasHTMLTable && clipboardTable) {
              tableHTML = clipboardTable.outerHTML;
            } else if (isTSVTable) {
              const matrix = parseTabularText(plainText);
              if (matrix.length > 0 && matrix[0].length > 0) {
                tableHTML = generateTabularHTML(matrix);
              }
            }

            if (tableHTML) {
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

          // 3. Code block pasting
          const codeEl = event.target?.closest?.("pre,code") || getActiveCodeElement();
          if (codeEl) {
            event.preventDefault();
            insertPlainTextAtSelection(plainText.replace(/\r\n?/g, "\n"));
          }
          setTimeout(handleScheduleSyncFromDOM, 0);
        }}
        onDragOver={(e) => {
          const types = Array.from(e.dataTransfer?.types || []);
          if (moveModeId) {
            e.preventDefault();
            if (e.dataTransfer) e.dataTransfer.dropEffect = "move";
            setFigureDropIndicator(getFigureDropPlacement(e));
          } else if (types.includes("Files") || types.includes("application/x-re-figure") || types.includes("text/plain")) {
            e.preventDefault();
          }
        }}
        onDragStart={handleFigureDragStart}
        onDragEnd={handleFigureDragEnd}
        onDrop={handleEditorDrop}
        />
      </div>

      {tableHoverUI.open && tableHoverEditEnabled ? (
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
              aria-label="Column options"
              disabled={!tableHoverEditEnabled}
              onClick={() => {
                setTableMenuOpen((prev) => ({ top: !prev.top, left: false }));
              }}
            >
              +
            </button>
            {tableMenuOpen.top && tableHoverEditEnabled ? (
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
              aria-label="Row options"
              disabled={!tableHoverEditEnabled}
              onClick={() => {
                setTableMenuOpen((prev) => ({ top: false, left: !prev.left }));
              }}
            >
              +
            </button>
            {tableMenuOpen.left && tableHoverEditEnabled ? (
              <div className="re-table-action-menu re-table-action-menu--left">
                <button type="button" className="re-table-action-menu__item" onClick={() => addTableRow("above")}><span className="re-table-action-menu__icon">↑</span><span>Add row above</span></button>
                <button type="button" className="re-table-action-menu__item" onClick={() => addTableRow("below")}><span className="re-table-action-menu__icon">↓</span><span>Add row below</span></button>
                <button type="button" className="re-table-action-menu__item" onClick={removeTableRow}><span className="re-table-action-menu__icon">🗑</span><span>Remove row</span></button>
                <button type="button" className="re-table-action-menu__item re-table-action-menu__item--danger" onClick={removeEntireTable}><span className="re-table-action-menu__icon">❌</span><span>Delete table</span></button>
                <div className="re-table-action-menu__section">
                  <label className="re-table-header-row-setting">
                    <span>Header rows from top</span>
                    <select
                      aria-label="Header rows from top"
                      value={tableHoverUI.headerRows}
                      onChange={(event) => setHoveredTableHeaderRows(event.target.value)}
                    >
                      {Array.from({ length: tableHoverUI.rowCount + 1 }, (_, count) => (
                        <option key={count} value={count}>{count === 0 ? "No header" : `${count} ${count === 1 ? "row" : "rows"}`}</option>
                      ))}
                    </select>
                  </label>
                </div>
                <div className="re-table-action-menu__section">
                  <div className="re-table-action-menu__section-title">Merge cells</div>
                  <button
                    type="button"
                    className="re-table-action-menu__item"
                    disabled={tableHoverUI.colIndex + tableHoverUI.colSpan >= tableHoverUI.colCount}
                    onClick={() => mergeHoveredCell("right")}
                  ><span className="re-table-action-menu__icon">↔</span><span>Merge with cell right</span></button>
                  <button
                    type="button"
                    className="re-table-action-menu__item"
                    disabled={tableHoverUI.rowIndex + tableHoverUI.rowSpan >= tableHoverUI.rowCount}
                    onClick={() => mergeHoveredCell("below")}
                  ><span className="re-table-action-menu__icon">↕</span><span>Merge with cell below</span></button>
                  <button
                    type="button"
                    className="re-table-action-menu__item"
                    disabled={tableHoverUI.rowSpan <= 1 && tableHoverUI.colSpan <= 1}
                    onClick={splitHoveredCell}
                  ><span className="re-table-action-menu__icon">⊞</span><span>Split merged cell</span></button>
                </div>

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

      {showFooter ? (
        <EditorFooter
          wordCount={ui.wordCount}
          articleDisplayId={articleDisplayId}
          pageCount={paginatedLayout ? pageCount : undefined}
          focusMode={!navigationOpen}
          onToggleFocus={showNavigationToggle ? onToggleNavigation : undefined}
          zoom={visualActionZoom}
          onZoomChange={onZoomChange}
          footerContent={footerContent}
        />
      ) : null}

      <SymbolPopup
        open={ui.symbolUI.open}
        onClose={() => ui.setSymbolUI((prev) => ({ ...prev, open: false }))}
        onSelectSymbol={(sym) => applyTx((d, s) => insertText(d, s, sym))}
      />

      <ImageModal
        open={ui.imageUI.open}
        image={ui.imageUI}
        onClose={() => ui.setImageUI((prev) => ({ ...prev, open: false, editingId: null }))}
        onSubmit={(imgData) => {
          const editingId = ui.imageUI.editingId;
          if (editingId) {
            const updates = { ...imgData };
            delete updates.id;
            applyTx((d) => updateAtomicBlock(d, editingId, updates), { changeKind: "visual" });
            return;
          }
          applyTx((d, s) => insertImage(d, s, imgData), { changeKind: "visual" });
        }}
        onUploadImage={onUploadImage}
      />

      <EquationModal
        open={ui.equationUI.open}
        initialEquation={
          ui.equationUI.editingId
            ? {
                id: ui.equationUI.editingId,
                source: ui.equationUI.source,
                ast: ui.equationUI.ast,
                display: ui.equationUI.display || "inline",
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
        {figureDropIndicator && moveModeId && (
          <div
            className="re-figure-drop-indicator"
            aria-label="Figure drop position"
            style={{
              left: figureDropIndicator.left,
              top: figureDropIndicator.top,
              width: figureDropIndicator.width,
            }}
          />
        )}

      <LinkModal
        linkUI={ui.linkUI}
        linkInputRef={linkInputRef}
        onHrefChange={(href) => ui.setLinkUI((x) => ({ ...x, href }))}
        onApply={applyLinkFromModal}
        onRemove={removeLinkFromModal}
        onClose={() => ui.setLinkUI({ open: false, href: "", x: 0, y: 0, selection: null })}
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
