// ImageToolbar.js
import React from "react";

const wrapOptions = [
  { value: "square", label: "Square", supported: true },
  { value: "tight", label: "Tight", supported: true },
  { value: "through", label: "Through", supported: true },
  { value: "break-text", label: "Top and Bottom", supported: true },
  { value: "behind", label: "Behind Text", supported: false },
  { value: "in-front", label: "In Front of Text", supported: false },
];

function ImageLayoutGlyph({ mode }) {
  const image = <rect x="12" y="9" width="15" height="13" rx="1" />;
  const text = (
    <g>
      <path d="M2 4h34M2 9h8m19 0h7M2 14h8m19 0h7M2 19h8m19 0h7M2 24h34" />
    </g>
  );

  return (
    <svg className={`re-image-layout-glyph re-image-layout-glyph--${mode}`} viewBox="0 0 38 28" aria-hidden="true">
      {mode === "behind" ? image : null}
      {text}
      {mode !== "behind" ? image : null}
    </svg>
  );
}

export default function ImageToolbar({
  block,
  imageElement,
  selected = false,
  actionScale = 1,
  actionStyle,
  menuOpen,
  moveMode,
  moveActive,
  tableEditMode,
  getBlockTargets,
  onTargetPromptChange,
  onToggleMenu,
  onEdit,
  onCaption,
  onMove,
  onWrapChange,
  onResize,
  onRotate,
  onDelete,
}) {
  const [moveSubmenuOpen, setMoveSubmenuOpen] = React.useState(false);
  const [layoutOptionsOpen, setLayoutOptionsOpen] = React.useState(false);
  const [imageBounds, setImageBounds] = React.useState(null);
  const [targetPrompt, setTargetPrompt] = React.useState(null);
  const [targetType, setTargetType] = React.useState("p");
  const [targetValue, setTargetValue] = React.useState("");
  const [blockTargets, setBlockTargets] = React.useState([]);
  const [headingDropdownOpen, setHeadingDropdownOpen] = React.useState(false);
  const [headingSearch, setHeadingSearch] = React.useState("");
  const [targetError, setTargetError] = React.useState("");
  const resizeGestureRef = React.useRef(null);
  const rotateClickSuppressionRef = React.useRef(false);

  const measureImageBounds = React.useCallback(() => {
    const image = imageElement?.querySelector("img");
    if (!image || !imageElement) return null;

    const figureRect = imageElement.getBoundingClientRect();
    const imageRect = image.getBoundingClientRect();
    const scaleX = imageElement.offsetWidth > 0 ? figureRect.width / imageElement.offsetWidth : 1;
    const scaleY = imageElement.offsetHeight > 0 ? figureRect.height / imageElement.offsetHeight : scaleX;
    const width = image.offsetWidth || imageRect.width / scaleX;
    const height = image.offsetHeight || imageRect.height / scaleY;
    const centerX = (imageRect.left + imageRect.width / 2 - figureRect.left) / scaleX;
    const centerY = (imageRect.top + imageRect.height / 2 - figureRect.top) / scaleY;

    return {
      left: centerX - width / 2,
      top: centerY - height / 2,
      width,
      height,
      rotation: Number(block?.rotation) || 0,
    };
  }, [block?.rotation, imageElement]);

  React.useLayoutEffect(() => {
    if (block?.type !== "image") return undefined;
    const updateBounds = () => setImageBounds(measureImageBounds());
    updateBounds();
    const image = imageElement?.querySelector("img");
    const observer = typeof ResizeObserver === "undefined" ? null : new ResizeObserver(updateBounds);
    if (imageElement) observer?.observe(imageElement);
    if (image) observer?.observe(image);
    window.addEventListener("resize", updateBounds);
    return () => {
      observer?.disconnect();
      window.removeEventListener("resize", updateBounds);
    };
  }, [block?.type, block?.width, block?.rotation, imageElement, measureImageBounds]);

  const beginImageTransform = (event, kind, handle = null) => {
    if (event.button !== 0 || !imageElement) return;
    const image = imageElement.querySelector("img");
    if (!image) return;
    event.preventDefault();
    event.stopPropagation();
    const figureRect = imageElement.getBoundingClientRect();
    const scaleX = imageElement.offsetWidth > 0 ? figureRect.width / imageElement.offsetWidth : 1;
    const scaleY = imageElement.offsetHeight > 0 ? figureRect.height / imageElement.offsetHeight : scaleX;
    const imageRect = image.getBoundingClientRect();
    const centerX = imageRect.left + imageRect.width / 2;
    const centerY = imageRect.top + imageRect.height / 2;
    const startRotation = Number(block.rotation) || 0;
    const startWidth = image.offsetWidth || imageRect.width / scaleX;
    resizeGestureRef.current = {
      kind,
      handle,
      pointerId: event.pointerId,
      startX: event.clientX,
      startY: event.clientY,
      scaleX,
      scaleY,
      startWidth,
      startHeight: image.offsetHeight || imageRect.height / scaleY,
      centerX,
      centerY,
      startAngle: Math.atan2(event.clientY - centerY, event.clientX - centerX),
      startRotation,
      nextValue: kind === "resize" ? startWidth : startRotation,
      image,
      imageElement,
    };
    imageElement.classList.add("is-adjusting");
    if (kind === "rotate") rotateClickSuppressionRef.current = false;
    event.currentTarget.setPointerCapture(event.pointerId);
  };

  const updateImageTransform = (event) => {
    const gesture = resizeGestureRef.current;
    if (!gesture || gesture.pointerId !== event.pointerId) return;
    event.preventDefault();
    event.stopPropagation();

    if (gesture.kind === "resize") {
      const horizontalDirection = gesture.handle.includes("e") ? 1 : gesture.handle.includes("w") ? -1 : 0;
      const verticalDirection = gesture.handle.includes("s") ? 1 : gesture.handle.includes("n") ? -1 : 0;
      const pointerDeltaX = (event.clientX - gesture.startX) / gesture.scaleX;
      const pointerDeltaY = (event.clientY - gesture.startY) / gesture.scaleY;
      const rotationRadians = gesture.startRotation * Math.PI / 180;
      const deltaX = pointerDeltaX * Math.cos(rotationRadians) + pointerDeltaY * Math.sin(rotationRadians);
      const deltaY = -pointerDeltaX * Math.sin(rotationRadians) + pointerDeltaY * Math.cos(rotationRadians);
      const widthRatio = horizontalDirection ? horizontalDirection * deltaX / gesture.startWidth : 0;
      const heightRatio = verticalDirection ? verticalDirection * deltaY / gesture.startHeight : 0;
      const scale = 1 + (widthRatio + heightRatio) / (horizontalDirection && verticalDirection ? 2 : 1);
      const width = Math.max(80, Math.min(1600, Math.round(gesture.startWidth * scale)));
      gesture.nextValue = width;
      gesture.image.style.width = `${width}px`;
      gesture.imageElement.style.setProperty("--re-image-width", `${width}px`);
    } else {
      const angle = Math.atan2(event.clientY - gesture.centerY, event.clientX - gesture.centerX);
      const delta = angle - gesture.startAngle;
      const rotation = ((gesture.startRotation + (delta * 180 / Math.PI)) % 360 + 360) % 360;
      gesture.nextValue = Math.round(rotation);
      gesture.image.style.transform = `rotate(${gesture.nextValue}deg)`;
      gesture.image.style.transformOrigin = "center center";
      if (Math.hypot(event.clientX - gesture.startX, event.clientY - gesture.startY) > 2) {
        rotateClickSuppressionRef.current = true;
      }
    }
    setImageBounds(measureImageBounds());
  };

  const finishImageTransform = (event) => {
    const gesture = resizeGestureRef.current;
    if (!gesture || gesture.pointerId !== event.pointerId) return;
    event.preventDefault();
    event.stopPropagation();
    resizeGestureRef.current = null;
    gesture.imageElement.classList.remove("is-adjusting");
    if (gesture.kind === "resize" && Math.abs(gesture.nextValue - gesture.startWidth) >= 1) {
      onResize(gesture.nextValue);
    } else if (gesture.kind === "rotate" && Math.abs(gesture.nextValue - gesture.startRotation) >= 1) {
      onRotate(gesture.nextValue);
    }
    if (gesture.kind === "rotate") {
      setTimeout(() => { rotateClickSuppressionRef.current = false; }, 0);
    }
  };

  if (!block || !["image", "table"].includes(block.type)) return null;
  const visualLabel = block.type === "table" ? "Table" : "Figure";

  const selectMoveMode = (mode) => {
    if (mode === "free") {
      onMove(mode);
      onTargetPromptChange(false);
      setMoveSubmenuOpen(false);
      return;
    }
    setTargetPrompt(mode);
    setTargetType("p");
    setTargetValue("");
    setBlockTargets([]);
    setHeadingDropdownOpen(false);
    setHeadingSearch("");
    setTargetError("");
    onTargetPromptChange(true);
    setMoveSubmenuOpen(false);
    onToggleMenu();
  };

  const selectBlockTargetType = (type, checked) => {
    if (!checked) {
      if (targetType === type) {
        setTargetType(null);
        setTargetValue("");
        setBlockTargets([]);
        setHeadingDropdownOpen(false);
        setHeadingSearch("");
      }
      return;
    }

    setTargetType(type);
    setTargetValue("");
    setBlockTargets(type === "p" || type === "l" ? [] : getBlockTargets(type));
    setHeadingDropdownOpen(/^h[1-3]$/.test(type));
    setHeadingSearch("");
    setTargetError("");
  };

  const submitTarget = (event) => {
    event.preventDefault();
    const moveMode = targetPrompt === "block" && targetType === "l" ? "line" : targetPrompt;
    const target = targetPrompt === "block" && targetType === "l"
      ? Number(targetValue)
      : targetPrompt === "block"
      ? targetType === "p"
        ? { type: "p", number: Number(targetValue) }
        : { type: targetType, id: targetValue }
      : Number(targetValue);
    const moved = onMove(moveMode, target);
    if (moved === false) {
      setTargetError("That target is no longer available. Choose another destination.");
      return;
    }
    setTargetPrompt(null);
    setTargetValue("");
    setBlockTargets([]);
    setHeadingDropdownOpen(false);
    setHeadingSearch("");
    setTargetError("");
    onTargetPromptChange(false);
  };

  const isValidNumber = Number.isInteger(Number(targetValue)) && Number(targetValue) >= 1;
  const isValidTarget = targetPrompt === "block"
    ? targetType === "p" || targetType === "l"
      ? isValidNumber
      : Boolean(targetType && targetValue)
    : isValidNumber;
  const targetTypes = [
    { value: "p", label: "P" },
    { value: "h1", label: "H1" },
    { value: "h2", label: "H2" },
    { value: "h3", label: "H3" },
    { value: "l", label: "L" },
  ];
  const headingLabel = (text) => {
    const words = String(text || "").trim().split(/\s+/).filter(Boolean);
    if (!words.length) return "(Empty heading)";
    return `${words.slice(0, 4).join(" ")}${words.length > 4 ? " ..." : ""}`;
  };
  const selectedHeading = blockTargets.find((target) => target.id === targetValue);
  const filteredHeadings = blockTargets.filter((target) =>
    target.text.toLowerCase().includes(headingSearch.trim().toLowerCase())
  );
  const selectedWrap = block.wrap || "break-text";
  const isWrapSelected = (mode) => {
    if (mode === "square" || mode === "tight" || mode === "through") {
      return selectedWrap.startsWith(`${mode}-`);
    }
    return selectedWrap === mode;
  };
  const setWrapMode = (mode) => {
    const side = block.align === "right" ? "right" : "left";
    onWrapChange(mode === "square" || mode === "tight" || mode === "through"
      ? `${mode}-${side}`
      : mode);
    setLayoutOptionsOpen(false);
  };
  const imageToolbarStyle = imageBounds
    ? {
        top: imageBounds.top,
        left: imageBounds.left + imageBounds.width,
        zoom: actionScale,
      }
    : { top: 0, left: 0, zoom: actionScale };
  const resizeHandles = [
    { id: "nw", label: "top left" },
    { id: "n", label: "top" },
    { id: "ne", label: "top right" },
    { id: "e", label: "right" },
    { id: "se", label: "bottom right" },
    { id: "s", label: "bottom" },
    { id: "sw", label: "bottom left" },
    { id: "w", label: "left" },
  ];

  return (
    <div
      className={`re-figure-actions${block.type === "image" ? " re-figure-actions--image" : ""}`}
      style={block.type === "image" ? undefined : actionStyle}
      onMouseDown={(event) => {
        if (event.target.closest?.(".re-image-resize-handle, .re-image-rotate-handle")) return;
        if (event.target.closest?.("input, label, select")) return;
        event.preventDefault();
      }}
      onClick={(event) => event.stopPropagation()}
    >
      {block.type === "image" && selected && imageBounds && (
        <div
          className="re-image-selection-box"
          style={{
            top: imageBounds.top,
            left: imageBounds.left,
            width: imageBounds.width,
            height: imageBounds.height,
            transform: `rotate(${imageBounds.rotation}deg)`,
          }}
        >
          {resizeHandles.map(({ id, label }) => (
            <button
              key={id}
              type="button"
              className={`re-image-resize-handle re-image-resize-handle--${id}`}
              aria-label={`Resize image from ${label}`}
              title={`Resize image from ${label}`}
              onPointerDown={(event) => beginImageTransform(event, "resize", id)}
              onPointerMove={updateImageTransform}
              onPointerUp={finishImageTransform}
              onPointerCancel={finishImageTransform}
              onKeyDown={(event) => {
                if (!["ArrowLeft", "ArrowRight", "ArrowUp", "ArrowDown"].includes(event.key)) return;
                event.preventDefault();
                event.stopPropagation();
                const delta = ["ArrowRight", "ArrowDown"].includes(event.key) ? 8 : -8;
                onResize(Math.max(80, Math.min(1600, (Number(block.width) || imageBounds.width) + delta)));
              }}
              onClick={(event) => event.preventDefault()}
            />
          ))}
          <button
            type="button"
            className="re-image-rotate-handle"
            aria-label="Rotate image"
            title="Drag to rotate. Press an arrow key or click to rotate 15 degrees."
            onPointerDown={(event) => beginImageTransform(event, "rotate")}
            onPointerMove={updateImageTransform}
            onPointerUp={finishImageTransform}
            onPointerCancel={finishImageTransform}
            onKeyDown={(event) => {
              if (!["ArrowLeft", "ArrowRight", "ArrowUp", "ArrowDown"].includes(event.key)) return;
              event.preventDefault();
              event.stopPropagation();
              const delta = ["ArrowRight", "ArrowDown"].includes(event.key) ? 15 : -15;
              onRotate(((Number(block.rotation) || 0) + delta + 360) % 360);
            }}
            onClick={(event) => {
              event.preventDefault();
              if (rotateClickSuppressionRef.current) return;
              onRotate(((Number(block.rotation) || 0) + 15) % 360);
            }}
          >
            <svg viewBox="0 0 24 24" aria-hidden="true">
              <path d="M7.3 6.1A8 8 0 1 1 5 14" />
              <path d="M7 2.7 7.2 7l-4.3-.1" />
            </svg>
          </button>
        </div>
      )}
      <div
        className={block.type === "image" ? "re-image-toolbar-controls" : "re-figure-actions__table-controls"}
        style={block.type === "image" ? imageToolbarStyle : undefined}
      >
      {block.type === "image" && (
        <>
          <button
            type="button"
            className={`re-image-layout-trigger${layoutOptionsOpen ? " is-open" : ""}`}
            aria-label="Layout Options"
            title="Layout Options"
            aria-expanded={layoutOptionsOpen}
            onClick={() => {
              setLayoutOptionsOpen((open) => !open);
              if (menuOpen) onToggleMenu();
            }}
          >
            <ImageLayoutGlyph mode="square" />
          </button>
          {layoutOptionsOpen && (
            <div className="re-image-layout-panel" role="dialog" aria-label="Layout Options">
              <div className="re-image-layout-panel__header">
                <strong>Layout Options</strong>
                <button
                  type="button"
                  className="re-image-layout-panel__close"
                  aria-label="Close Layout Options"
                  onClick={() => setLayoutOptionsOpen(false)}
                >
                  ×
                </button>
              </div>
              <button
                type="button"
                className={`re-image-layout-inline${isWrapSelected("inline") ? " is-selected" : ""}`}
                aria-pressed={isWrapSelected("inline")}
                onClick={() => setWrapMode("inline")}
              >
                <ImageLayoutGlyph mode="inline" />
                <span>In Line with Text</span>
              </button>
              <strong className="re-image-layout-panel__section-title">With Text Wrapping</strong>
              <div className="re-image-layout-grid">
                {wrapOptions.map(({ value, label, supported }) => (
                  <button
                    key={value}
                    type="button"
                    className={`re-image-layout-option${isWrapSelected(value) ? " is-selected" : ""}`}
                    aria-label={label}
                    aria-pressed={supported ? isWrapSelected(value) : undefined}
                    title={supported ? label : `${label} is not available yet`}
                    disabled={!supported}
                    onClick={() => setWrapMode(value)}
                  >
                    <ImageLayoutGlyph mode={value} />
                  </button>
                ))}
              </div>
              <div className="re-image-layout-positioning">
                <button type="button" disabled>
                  <span className="re-image-layout-positioning__radio" aria-hidden="true" />
                  <span>Move with text</span>
                  <span className="re-image-layout-info" title="Positioning options are not available yet">i</span>
                </button>
                <button type="button" disabled>
                  <span className="re-image-layout-positioning__radio" aria-hidden="true" />
                  <span>Fix position on page</span>
                  <span className="re-image-layout-info" title="Positioning options are not available yet">i</span>
                </button>
              </div>
              <button
                type="button"
                className="re-image-layout-more"
                onClick={() => {
                  setLayoutOptionsOpen(false);
                  onEdit();
                }}
              >
                See more...
              </button>
            </div>
          )}
        </>
      )}
      <button
        type="button"
        className={["re-figure-actions__trigger", moveActive ? "is-moving" : ""].filter(Boolean).join(" ")}
        aria-label={`${visualLabel} movement options`}
        aria-expanded={menuOpen}
        onClick={() => {
          setLayoutOptionsOpen(false);
          onToggleMenu();
        }}
      >
        <span aria-hidden="true">{[0, 1, 2].map((dot) => <i key={dot} />)}</span>
      </button>
      {menuOpen && !targetPrompt && (
        <div className="re-figure-actions__menu" role="menu">
          {block.type === "image" && (
            <button type="button" role="menuitem" onClick={onEdit}>Edit Figure</button>
          )}
          {block.type === "table" && (
            <button
              type="button"
              role="menuitem"
              className={tableEditMode ? "is-active" : ""}
              aria-pressed={tableEditMode}
              onClick={onEdit}
            >
              {tableEditMode ? "Done editing" : "Edit"}
            </button>
          )}
          {block.type === "table" && (
            <button type="button" role="menuitem" onClick={onCaption}>Caption</button>
          )}
          <div
            className="re-figure-actions__move-option"
          >
            <button
              type="button"
              role="menuitem"
              aria-haspopup="menu"
              aria-expanded={moveSubmenuOpen}
              className={moveActive ? "is-active" : ""}
              onClick={() => setMoveSubmenuOpen((open) => !open)}
            >
              Move {visualLabel} <span aria-hidden="true">{moveSubmenuOpen ? "-" : "+"}</span>
            </button>
            <div
              className={["re-figure-actions__submenu", moveSubmenuOpen ? "is-open" : ""].filter(Boolean).join(" ")}
              role="menu"
              aria-hidden={!moveSubmenuOpen}
            >
              <button
                type="button"
                role="menuitem"
                disabled={!moveSubmenuOpen}
                className={moveMode === "free" ? "is-active" : ""}
                onClick={() => selectMoveMode("free")}
              >
                Free move
              </button>
              <button
                type="button"
                role="menuitem"
                disabled={!moveSubmenuOpen}
                onClick={() => selectMoveMode("block")}
              >
                Move to block
              </button>
            </div>
          </div>
          {block.type === "image" && (
            <button type="button" role="menuitem" className="is-danger" onClick={onDelete}>Delete Figure</button>
          )}
        </div>
      )}
      {targetPrompt && (
        <form
          className="re-figure-target-prompt"
          onSubmit={submitTarget}
          onBeforeInput={(event) => event.stopPropagation()}
          onInput={(event) => event.stopPropagation()}
          onKeyDown={(event) => event.stopPropagation()}
          onPaste={(event) => event.stopPropagation()}
          onBlur={(event) => {
            event.stopPropagation();
            if (!event.currentTarget.contains(event.relatedTarget)) setHeadingDropdownOpen(false);
          }}
        >
          {targetPrompt === "block" ? (
            <>
              <fieldset className="re-figure-target-prompt__types">
                <legend>Block type</legend>
                <div className="re-figure-target-prompt__types-row">
                  {targetTypes.map(({ value, label }) => (
                    <label key={value} htmlFor={`re-figure-target-type-${value}`}>
                      <input
                        id={`re-figure-target-type-${value}`}
                        type="checkbox"
                        checked={targetType === value}
                        onChange={(event) => selectBlockTargetType(value, event.target.checked)}
                      />
                      {label}
                    </label>
                  ))}
                </div>
              </fieldset>
              {(targetType === "p" || targetType === "l") && (
                <>
                  <label htmlFor="re-figure-target-number">
                    {targetType === "p" ? "Paragraph number" : "Line number"}
                  </label>
                  <input
                    id="re-figure-target-number"
                    type="number"
                    min="1"
                    step="1"
                    required
                    autoFocus
                    value={targetValue}
                    onChange={(event) => {
                      setTargetValue(event.target.value);
                      setTargetError("");
                    }}
                    aria-describedby="re-figure-target-help"
                  />
                  <span id="re-figure-target-help">
                    {targetType === "p"
                      ? "Paragraphs are numbered from top to bottom."
                      : "Visual text lines are numbered from top to bottom."}
                  </span>
                </>
              )}
              {targetType && targetType !== "p" && targetType !== "l" && (
                <>
                  <label htmlFor="re-figure-target-heading">{targetType.toUpperCase()} heading</label>
                  <div className="re-figure-heading-dropdown">
                    <button
                      id="re-figure-target-heading"
                      type="button"
                      role="combobox"
                      className="re-figure-heading-dropdown__trigger"
                      aria-label={`${targetType.toUpperCase()} heading`}
                      aria-haspopup="listbox"
                      aria-expanded={headingDropdownOpen}
                      aria-controls="re-figure-target-heading-options"
                      onClick={() => setHeadingDropdownOpen((open) => !open)}
                      onKeyDown={(event) => {
                        if (event.key === "ArrowDown") {
                          event.preventDefault();
                          setHeadingDropdownOpen(true);
                        } else if (event.key === "Escape") {
                          setHeadingDropdownOpen(false);
                        }
                      }}
                    >
                      <span>{selectedHeading ? headingLabel(selectedHeading.text) : "Select a heading"}</span>
                      <span aria-hidden="true">{headingDropdownOpen ? "-" : "+"}</span>
                    </button>
                    {headingDropdownOpen && (
                      <div className="re-figure-heading-dropdown__panel">
                        <input
                          type="search"
                          className="re-figure-heading-dropdown__search"
                          autoFocus
                          value={headingSearch}
                          placeholder={`Search ${targetType.toUpperCase()} headings`}
                          aria-label={`Search ${targetType.toUpperCase()} headings`}
                          onChange={(event) => setHeadingSearch(event.target.value)}
                          onKeyDown={(event) => {
                            if (event.key === "Enter") event.preventDefault();
                            if (event.key === "Escape") setHeadingDropdownOpen(false);
                          }}
                          aria-describedby="re-figure-target-help"
                        />
                        <div
                          id="re-figure-target-heading-options"
                          className="re-figure-heading-dropdown__options"
                          role="listbox"
                          aria-label={`${targetType.toUpperCase()} headings`}
                        >
                          {filteredHeadings.length ? filteredHeadings.map((target) => (
                            <button
                              key={target.id}
                              type="button"
                              role="option"
                              aria-selected={targetValue === target.id}
                              className={targetValue === target.id ? "is-selected" : ""}
                              onClick={() => {
                                setTargetValue(target.id);
                                setHeadingDropdownOpen(false);
                                setHeadingSearch("");
                                setTargetError("");
                              }}
                            >
                              {headingLabel(target.text)}
                            </button>
                          )) : (
                            <span className="re-figure-heading-dropdown__empty">No headings match.</span>
                          )}
                        </div>
                      </div>
                    )}
                  </div>
                  <span id="re-figure-target-help">Choose a heading to move the figure below it.</span>
                </>
              )}
            </>
          ) : (
            <>
              <label htmlFor="re-figure-target-number">Line number</label>
              <input
                id="re-figure-target-number"
                type="number"
                min="1"
                step="1"
                required
                autoFocus
                value={targetValue}
                onChange={(event) => {
                  setTargetValue(event.target.value);
                  setTargetError("");
                }}
                aria-describedby="re-figure-target-help"
              />
              <span id="re-figure-target-help">Visual text lines are numbered from top to bottom.</span>
            </>
          )}
          {targetError && <span className="re-figure-target-prompt__error" role="alert">{targetError}</span>}
          <div className="re-figure-target-prompt__actions">
            <button
              type="button"
              onClick={() => {
                setTargetPrompt(null);
                setTargetValue("");
                setBlockTargets([]);
                setHeadingDropdownOpen(false);
                setHeadingSearch("");
                onTargetPromptChange(false);
              }}
            >
              Cancel
            </button>
            <button type="submit" disabled={!isValidTarget}>Move below</button>
          </div>
        </form>
      )}
      </div>
    </div>
  );
}
