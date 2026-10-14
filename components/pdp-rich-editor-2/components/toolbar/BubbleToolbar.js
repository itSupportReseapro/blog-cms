"use client";
import React, { useState, useRef, useEffect } from "react";
import ColorPickerPopup from "../modals/ColorPickerPopup";
import {
  BoldIcon,
  ItalicIcon,
  UnderlineIcon,
  StrikeThroughIcon,
  InsertLinkIcon,
  TextColorIcon,
  BackgroundColorIcon,
} from "../icons";

export default function BubbleToolbar({
  visible,
  position,
  activeMarks = {},
  format,
  color,
  highlight,
  onToggleMark,
  onFormatChange,
  onOpenLink,
  onColorChange,
  onHighlightChange,
  onCaptureSelection,
}) {
  const [colorPickerOpen, setColorPickerOpen] = useState(false);
  const [highlightPickerOpen, setHighlightPickerOpen] = useState(false);
  const bubbleRef = useRef(null);

  useEffect(() => {
    if (!visible) {
      setColorPickerOpen(false);
      setHighlightPickerOpen(false);
    }
  }, [visible]);

  useEffect(() => {
    const handleOutsideClick = (e) => {
      if (bubbleRef.current && !bubbleRef.current.contains(e.target)) {
        setColorPickerOpen(false);
        setHighlightPickerOpen(false);
      }
    };
    document.addEventListener("mousedown", handleOutsideClick);
    return () => document.removeEventListener("mousedown", handleOutsideClick);
  }, []);

  if (!visible) return null;

  const handleAction = (e, callback) => {
    e.preventDefault();
    e.stopPropagation();
    if (typeof onCaptureSelection === "function") onCaptureSelection();
    if (callback) callback();
  };

  return (
    <div
      ref={bubbleRef}
      className="re-bubble-toolbar"
      style={{
        position: "absolute",
        top: position?.top ?? 0,
        left: position?.left ?? 0,
        zIndex: 9998,
      }}
      onMouseDown={(e) => e.preventDefault()}
    >
      <div className="re-bubble-toolbar__group">
        <button
          type="button"
          title="Bold"
          className={["re-bubble-btn", activeMarks.b ? "is-active" : ""].filter(Boolean).join(" ")}
          onClick={(e) => handleAction(e, () => onToggleMark("b"))}
        >
          <BoldIcon />
        </button>

        <button
          type="button"
          title="Italic"
          className={["re-bubble-btn", activeMarks.i ? "is-active" : ""].filter(Boolean).join(" ")}
          onClick={(e) => handleAction(e, () => onToggleMark("i"))}
        >
          <ItalicIcon />
        </button>

        <button
          type="button"
          title="Underline"
          className={["re-bubble-btn", activeMarks.u ? "is-active" : ""].filter(Boolean).join(" ")}
          onClick={(e) => handleAction(e, () => onToggleMark("u"))}
        >
          <UnderlineIcon />
        </button>

        <button
          type="button"
          title="Strikethrough"
          className={["re-bubble-btn", activeMarks.s ? "is-active" : ""].filter(Boolean).join(" ")}
          onClick={(e) => handleAction(e, () => onToggleMark("s"))}
        >
          <StrikeThroughIcon />
        </button>
      </div>

      <div className="re-bubble-toolbar__divider" />

      <div className="re-bubble-toolbar__group">
        <button
          type="button"
          title="Heading 1"
          className={["re-bubble-btn re-bubble-btn--text", format === "h1" ? "is-active" : ""].filter(Boolean).join(" ")}
          onClick={(e) => handleAction(e, () => onFormatChange(format === "h1" ? "p" : "h1"))}
        >
          H1
        </button>

        <button
          type="button"
          title="Heading 2"
          className={["re-bubble-btn re-bubble-btn--text", format === "h2" ? "is-active" : ""].filter(Boolean).join(" ")}
          onClick={(e) => handleAction(e, () => onFormatChange(format === "h2" ? "p" : "h2"))}
        >
          H2
        </button>

        <button
          type="button"
          title="Blockquote"
          className={["re-bubble-btn re-bubble-btn--text", format === "blockquote" ? "is-active" : ""].filter(Boolean).join(" ")}
          onClick={(e) => handleAction(e, () => onFormatChange(format === "blockquote" ? "p" : "blockquote"))}
        >
          ❝
        </button>
      </div>

      <div className="re-bubble-toolbar__divider" />

      <div className="re-bubble-toolbar__group" style={{ position: "relative" }}>
        <button
          type="button"
          title="Link"
          className={["re-bubble-btn", activeMarks.a ? "is-active" : ""].filter(Boolean).join(" ")}
          onClick={(e) => handleAction(e, onOpenLink)}
        >
          <InsertLinkIcon />
        </button>

        <button
          type="button"
          title="Text Color"
          className={["re-bubble-btn", colorPickerOpen ? "is-active" : ""].filter(Boolean).join(" ")}
          onClick={(e) => {
            e.preventDefault();
            setHighlightPickerOpen(false);
            setColorPickerOpen((v) => !v);
          }}
        >
          <TextColorIcon />
        </button>
        {colorPickerOpen && (
          <ColorPickerPopup
            value={color}
            allowNone={false}
            title="Text Color"
            onChange={(newCol) => {
              onColorChange(newCol);
            }}
            onClose={() => setColorPickerOpen(false)}
            position={{ top: "calc(100% + 6px)", left: "-60px" }}
          />
        )}

        <button
          type="button"
          title="Highlight Color"
          className={["re-bubble-btn", highlightPickerOpen ? "is-active" : ""].filter(Boolean).join(" ")}
          onClick={(e) => {
            e.preventDefault();
            setColorPickerOpen(false);
            setHighlightPickerOpen((v) => !v);
          }}
        >
          <BackgroundColorIcon />
        </button>
        {highlightPickerOpen && (
          <ColorPickerPopup
            value={highlight}
            allowNone={true}
            title="Highlight Color"
            onChange={(newCol) => {
              onHighlightChange(newCol);
            }}
            onClose={() => setHighlightPickerOpen(false)}
            position={{ top: "calc(100% + 6px)", left: "-60px" }}
          />
        )}
      </div>
    </div>
  );
}
