import { useLayoutEffect, useRef, useState } from "react";
import { pageDimensions, paginateEditor, removeEditorPageBreaks } from "../core/page-layout";
import { getSelectionOffsets, setSelectionOffsets } from "../utils/selection-dom";

export default function useEditorPagination(rootRef, pageLayout, layoutVersion) {
  const [pageCount, setPageCount] = useState(1);
  const [error, setError] = useState(null);
  const composing = useRef(false);

  useLayoutEffect(() => {
    const root = rootRef.current;
    if (!root) return;
    if (!pageLayout) {
      const selection = window.getSelection();
      const inside = selection?.rangeCount && root.contains(selection.anchorNode) && root.contains(selection.focusNode);
      const offsets = inside ? getSelectionOffsets(root) : null;
      removeEditorPageBreaks(root);
      if (offsets) setSelectionOffsets(root, offsets.from, offsets.to);
      setPageCount(1);
      setError(null);
      return;
    }
    let frame = 0;
    let timer = 0;
    let disposed = false;
    let lastWidth = root.getBoundingClientRect().width;
    const observer = new MutationObserver(() => schedule());
    const observe = () => observer.observe(root, { childList: true, characterData: true, subtree: true });
    const reflow = () => {
      if (disposed || composing.current) return;
      observer.disconnect();
      const selection = window.getSelection();
      const inside = selection?.rangeCount && root.contains(selection.anchorNode) && root.contains(selection.focusNode);
      const offsets = inside ? getSelectionOffsets(root) : null;
      try {
        setPageCount(paginateEditor(root, pageDimensions(pageLayout).heightMm));
        setError(null);
      } catch (reason) {
        console.error("Unable to paginate the manuscript editor.", reason);
        setError(reason instanceof Error ? reason.message : "Unable to paginate the manuscript editor.");
      } finally {
        if (offsets) setSelectionOffsets(root, offsets.from, offsets.to);
        observe();
      }
    };
    function schedule() {
      cancelAnimationFrame(frame);
      clearTimeout(timer);
      if (!disposed && !composing.current) timer = setTimeout(() => {
        frame = requestAnimationFrame(reflow);
      }, 180);
    }
    const resizeObserver = new ResizeObserver(() => {
      const width = root.getBoundingClientRect().width;
      if (width !== lastWidth) {
        lastWidth = width;
        schedule();
      }
    });
    const startComposition = () => {
      composing.current = true;
      const selection = window.getSelection();
      const inside = selection?.rangeCount && root.contains(selection.anchorNode) && root.contains(selection.focusNode);
      const offsets = inside ? getSelectionOffsets(root) : null;
      removeEditorPageBreaks(root);
      if (offsets) setSelectionOffsets(root, offsets.from, offsets.to);
    };
    const endComposition = () => { composing.current = false; schedule(); };
    observe();
    resizeObserver.observe(root);
    root.addEventListener("load", schedule, true);
    root.addEventListener("compositionstart", startComposition);
    root.addEventListener("compositionend", endComposition);
    schedule();
    void document.fonts?.ready.then(schedule);
    return () => {
      disposed = true;
      cancelAnimationFrame(frame);
      clearTimeout(timer);
      observer.disconnect();
      resizeObserver.disconnect();
      root.removeEventListener("load", schedule, true);
      root.removeEventListener("compositionstart", startComposition);
      root.removeEventListener("compositionend", endComposition);
    };
  }, [rootRef, pageLayout, layoutVersion]);

  return { pageCount, error };
}
