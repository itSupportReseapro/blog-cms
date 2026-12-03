export default function EditorFooter({
  wordCount,
  articleDisplayId,
  pageCount,
  focusMode,
  onToggleFocus,
  zoom,
  onZoomChange,
  footerContent,
}) {
  const zoomPercent = Math.round(zoom * 100);
  const changeZoom = (delta) => onZoomChange?.(Math.min(1.5, Math.max(0.25, Number((zoom + delta).toFixed(2)))));

  return (
    <div className={`re-footer${footerContent ? " re-footer--with-citation-actions" : ""}`} role="contentinfo" aria-label="Document status">
      <div className="re-footer-section re-footer-section--status">
        {pageCount > 0 && (
          <span className="re-footer-item re-footer-page-count">Page 1 of {pageCount}</span>
        )}
        {articleDisplayId && (
          <span className="re-footer-item re-footer-article-id" title={`Article ID: ${articleDisplayId}`}>
            <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 3.75h8l4 4v12.5H6z" /><path d="M14 3.75v4h4M9 12h6M9 15h6" /></svg>
            <strong>{articleDisplayId}</strong>
          </span>
        )}
        <span className="qre-footer-item re-word-count">{wordCount.toLocaleString()} words</span>
      </div>

      {footerContent && (
        <div className="re-footer-section re-footer-section--citation-actions">
          {footerContent}
        </div>
      )}

      <div className="re-footer-section re-footer-section--controls">
        {onToggleFocus && (
          <button
            type="button"
            className="re-footer-button re-footer-focus"
            aria-label={focusMode ? 'Exit focus mode' : 'Focus'}
            aria-pressed={focusMode}
            onClick={onToggleFocus}
          >
            <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M8 3H5a2 2 0 0 0-2 2v3m13-5h3a2 2 0 0 1 2 2v3M3 16v3a2 2 0 0 0 2 2h3m13-5v3a2 2 0 0 1-2 2h-3" /></svg>
            Focus
          </button>
        )}
        <span className="re-footer-view" title="Print layout" aria-label="Print layout">
          <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 3h14v18H5zM8 7h8M8 11h8M8 15h5" /></svg>
        </span>
        {onZoomChange && (
          <div className="re-footer-zoom" aria-label="Zoom controls">
            <button type="button" className="re-footer-button re-footer-zoom-step" aria-label="Zoom out" disabled={zoom <= 0.25} onClick={() => changeZoom(-0.1)}>−</button>
            <input
              aria-label="Zoom"
              type="range"
              min="25"
              max="150"
              step="5"
              value={zoomPercent}
              onChange={(event) => onZoomChange(Number(event.target.value) / 100)}
            />
            <button type="button" className="re-footer-button re-footer-zoom-step" aria-label="Zoom in" disabled={zoom >= 1.5} onClick={() => changeZoom(0.1)}>+</button>
            <button type="button" className="re-footer-button re-footer-zoom-reset" aria-label="Reset zoom to 100%" onClick={() => onZoomChange(1)}>{zoomPercent}%</button>
          </div>
        )}
      </div>
    </div>
  );
}
