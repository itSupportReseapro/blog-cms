"use client";
import React, { useEffect, useRef, useState } from "react";

const SLASH_COMMANDS = [
  {
    id: "h1",
    title: "Heading 1",
    desc: "Large section heading",
    icon: "H1",
    type: "block",
    blockType: "h",
    level: 1,
    keywords: ["heading", "h1", "title", "large"],
  },
  {
    id: "h2",
    title: "Heading 2",
    desc: "Medium subsection heading",
    icon: "H2",
    type: "block",
    blockType: "h",
    level: 2,
    keywords: ["heading", "h2", "subtitle", "medium"],
  },
  {
    id: "h3",
    title: "Heading 3",
    desc: "Small subsection heading",
    icon: "H3",
    type: "block",
    blockType: "h",
    level: 3,
    keywords: ["heading", "h3", "small"],
  },
  {
    id: "p",
    title: "Paragraph",
    desc: "Plain regular text",
    icon: "¶",
    type: "block",
    blockType: "p",
    keywords: ["text", "paragraph", "plain", "normal"],
  },
  {
    id: "ul",
    title: "Bulleted List",
    desc: "Create an unordered list",
    icon: "•",
    type: "list",
    listType: "ul",
    keywords: ["bullet", "list", "ul", "unordered"],
  },
  {
    id: "ol",
    title: "Numbered List",
    desc: "Create a sequential ordered list",
    icon: "1.",
    type: "list",
    listType: "ol",
    keywords: ["numbered", "ordered", "list", "ol", "seq"],
  },
  {
    id: "blockquote",
    title: "Blockquote",
    desc: "Highlight a notable quote or citation",
    icon: "❝",
    type: "block",
    blockType: "blockquote",
    keywords: ["quote", "blockquote", "cite"],
  },
  {
    id: "callout-tip",
    title: "Tip Box",
    desc: "Helpful hint or pro-tip callout",
    icon: "💡",
    type: "callout",
    calloutType: "tip",
    keywords: ["tip", "callout", "box", "hint", "idea"],
  },
  {
    id: "callout-info",
    title: "Info Box",
    desc: "Informative notice or context",
    icon: "ℹ️",
    type: "callout",
    calloutType: "info",
    keywords: ["info", "callout", "box", "notice", "information"],
  },
  {
    id: "callout-warning",
    title: "Warning Box",
    desc: "Caution or important warning",
    icon: "⚠️",
    type: "callout",
    calloutType: "warning",
    keywords: ["warning", "callout", "box", "alert", "caution"],
  },
  {
    id: "callout-note",
    title: "Note Box",
    desc: "Pinned note or side remark",
    icon: "📌",
    type: "callout",
    calloutType: "note",
    keywords: ["note", "callout", "box", "pin", "remark"],
  },
  {
    id: "divider",
    title: "Divider",
    desc: "Horizontal dividing line (---)",
    icon: "―",
    type: "action",
    action: "insertDivider",
    keywords: ["divider", "hr", "separator", "line", "rule"],
  },
  {
    id: "table",
    title: "Table",
    desc: "Insert editable columns and rows",
    icon: "⊞",
    type: "action",
    action: "insertTable",
    keywords: ["table", "grid", "rows", "columns", "data"],
  },
  {
    id: "image",
    title: "Image",
    desc: "Upload or embed an image",
    icon: "🖼️",
    type: "action",
    action: "insertImage",
    keywords: ["image", "picture", "photo", "media", "upload"],
  },
  {
    id: "code",
    title: "Code Block",
    desc: "Monospace snippet block",
    icon: "</>",
    type: "block",
    blockType: "code",
    keywords: ["code", "snippet", "pre", "monospace"],
  },
];

export default function SlashMenu({ open, query = "", position, onSelect, onClose }) {
  const [selectedIndex, setSelectedIndex] = useState(0);
  const menuRef = useRef(null);

  const cleanQuery = String(query || "").trim().toLowerCase();

  const filteredCommands = SLASH_COMMANDS.filter((cmd) => {
    if (!cleanQuery) return true;
    if (cmd.title.toLowerCase().includes(cleanQuery)) return true;
    if (cmd.id.toLowerCase().includes(cleanQuery)) return true;
    if (cmd.keywords.some((k) => k.includes(cleanQuery))) return true;
    return false;
  });

  useEffect(() => {
    setSelectedIndex(0);
  }, [cleanQuery]);

  useEffect(() => {
    if (!open) return;

    const handleKeyDown = (e) => {
      if (e.key === "ArrowDown") {
        e.preventDefault();
        e.stopPropagation();
        setSelectedIndex((prev) => (filteredCommands.length ? (prev + 1) % filteredCommands.length : 0));
      } else if (e.key === "ArrowUp") {
        e.preventDefault();
        e.stopPropagation();
        setSelectedIndex((prev) => (filteredCommands.length ? (prev - 1 + filteredCommands.length) % filteredCommands.length : 0));
      } else if (e.key === "Enter" || e.key === "Tab") {
        if (filteredCommands.length > 0 && filteredCommands[selectedIndex]) {
          e.preventDefault();
          e.stopPropagation();
          onSelect(filteredCommands[selectedIndex]);
        }
      } else if (e.key === "Escape") {
        e.preventDefault();
        e.stopPropagation();
        onClose();
      }
    };

    window.addEventListener("keydown", handleKeyDown, true);
    return () => window.removeEventListener("keydown", handleKeyDown, true);
  }, [open, filteredCommands, selectedIndex, onSelect, onClose]);

  // Ensure selected element is scrolled into view
  useEffect(() => {
    if (!menuRef.current) return;
    const selectedEl = menuRef.current.querySelector(".re-slash-item--active");
    if (selectedEl) {
      selectedEl.scrollIntoView({ block: "nearest" });
    }
  }, [selectedIndex]);

  if (!open) return null;

  return (
    <div
      ref={menuRef}
      className="re-slash-menu"
      style={{
        position: "absolute",
        top: position?.top ?? 0,
        left: position?.left ?? 0,
        zIndex: 9999,
      }}
      onMouseDown={(e) => e.preventDefault()} // prevent blur
    >
      <div className="re-slash-menu__header">
        <span>Insert block</span>
        {cleanQuery ? <span className="re-slash-menu__filter">filter: &quot;{cleanQuery}&quot;</span> : <span className="re-slash-menu__hint">↑↓ to navigate, ↵ to pick</span>}
      </div>
      <div className="re-slash-menu__list">
        {filteredCommands.length === 0 ? (
          <div className="re-slash-empty">No matching blocks</div>
        ) : (
          filteredCommands.map((cmd, idx) => {
            const isActive = idx === selectedIndex;
            return (
              <button
                key={cmd.id}
                type="button"
                className={["re-slash-item", isActive ? "re-slash-item--active" : ""].filter(Boolean).join(" ")}
                onMouseEnter={() => setSelectedIndex(idx)}
                onClick={() => onSelect(cmd)}
              >
                <div className="re-slash-item__icon-wrap">
                  <span className="re-slash-item__icon">{cmd.icon}</span>
                </div>
                <div className="re-slash-item__body">
                  <span className="re-slash-item__title">{cmd.title}</span>
                  <span className="re-slash-item__desc">{cmd.desc}</span>
                </div>
              </button>
            );
          })
        )}
      </div>
    </div>
  );
}
