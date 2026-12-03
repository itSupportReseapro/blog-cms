import { pageDimensions } from "../core/page-layout";

export default function Editor({
  rootRef,
  placeholder,
  disabled,
  onInput,
  onBlur,
  onKeyDown,
  onKeyUp,
  onMouseUp,
  onMouseMove,
  onMouseLeave,
  onPaste,
  onDragOver,
  onDragStart,
  onDragEnd,
  onDrop,
  onCopy,
  onBeforeInput,
  pageLayout,
  paginated = true,
  pageCount = 1,
  lineNumberMarkers = [],
  overlayContent,
}) {
  const editorStyle = pageLayout
    ? {
        "--re-page-margin-top": `${pageLayout.margins.topMm}mm`,
        "--re-page-margin-right": `${pageLayout.margins.rightMm}mm`,
        "--re-page-margin-bottom": `${pageLayout.margins.bottomMm}mm`,
        "--re-page-margin-left": `${pageLayout.margins.leftMm}mm`,
        "--re-page-column-count": Math.max(1, pageLayout.columns || 1),
        "--re-page-column-gap": `${Math.max(0, pageLayout.columnGapMm || 0)}mm`,
      }
    : undefined;
  const editor = (
    <div
      ref={rootRef}
      contentEditable={!disabled}
      suppressContentEditableWarning
      onInput={onInput}
      onBlur={onBlur}
      onKeyDown={onKeyDown}
      onKeyUp={onKeyUp}
      onMouseUp={onMouseUp}
      onMouseMove={onMouseMove}
      onMouseLeave={onMouseLeave}
      onPaste={onPaste}
      onDragOver={onDragOver}
      onDragStart={onDragStart}
      onDragEnd={onDragEnd}
      onDrop={onDrop}
      onCopy={onCopy}
      onBeforeInput={onBeforeInput}
      className={`re-editor${disabled ? " re-editor--disabled" : ""}${pageLayout ? " re-editor--paper" : ""}${pageLayout && paginated ? " re-editor--paged" : ""}`}
      data-placeholder={placeholder}
      data-hyphenation={pageLayout?.hyphenation || "none"}
      style={editorStyle}
    />
  );
  const heightMm = pageLayout ? pageDimensions(pageLayout).heightMm : 0;
  const heightPx = heightMm * 96 / 25.4;
  return (
    <div className={pageLayout ? "re-paper-stage" : "re-continuous-stage"}>
      {pageLayout && (overlayContent || lineNumberMarkers.length > 0) ? (
        <div className="re-paper-frame">
          {editor}
          {overlayContent}
          {lineNumberMarkers.length > 0 && (
            <div className="re-editor-line-number-overlay" aria-hidden="true">
              {lineNumberMarkers.map((marker, index) => (
                <span key={`${marker.number}-${index}`} className="re-editor-line-number" style={{ top: marker.top, left: marker.left }}>
                  {marker.number}
                </span>
              ))}
            </div>
          )}
        </div>
      ) : (
        <>
          {editor}
          {!pageLayout && overlayContent}
        </>
      )}
      {pageLayout && paginated && <div className="re-page-gaps" aria-hidden="true">
        {Array.from({ length: pageCount - 1 }, (_, index) => (
          <div className="re-page-gap" key={index} style={{ top: heightPx + index * (heightPx + 24) }} />
        ))}
      </div>}
    </div>
  );
}
