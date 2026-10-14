"use client";
import React from "react";
import BaseModal from "@/assets/modals/BaseModal/BaseModal";
import PdpButton from "@/assets/buttons/button";
import "./ShortcutsModal.css";

const SHORTCUT_SECTIONS = [
  {
    title: "⚡ Quick Slash Commands",
    items: [
      { keys: ["/"], desc: "Open quick block insertion menu" },
      { keys: ["/h1", "/h2", "/h3"], desc: "Quickly insert Headings" },
      { keys: ["/tip", "/warn", "/info"], desc: "Insert styled Callout boxes" },
      { keys: ["/table", "/image"], desc: "Insert Table or Image" },
      { keys: ["/quote", "/divider"], desc: "Insert Blockquote or Divider" },
    ],
  },
  {
    title: "✍️ Markdown on-the-fly",
    items: [
      { keys: ["#", "Space"], desc: "Heading 1" },
      { keys: ["##", "Space"], desc: "Heading 2" },
      { keys: ["###", "Space"], desc: "Heading 3" },
      { keys: [">", "Space"], desc: "Blockquote" },
      { keys: ["*", "Space"], desc: "Bullet list" },
      { keys: ["-", "Space"], desc: "Bullet list" },
      { keys: ["1.", "Space"], desc: "Numbered list" },
      { keys: ["---"], desc: "Horizontal Divider" },
      { keys: ["```", "Space"], desc: "Code block" },
    ],
  },
  {
    title: "🎨 Formatting & Text",
    items: [
      { keys: ["Ctrl", "B"], desc: "Bold text" },
      { keys: ["Ctrl", "I"], desc: "Italic text" },
      { keys: ["Ctrl", "U"], desc: "Underline text" },
      { keys: ["Ctrl", "K"], desc: "Insert / Edit link" },
      { keys: ["Ctrl", "Z"], desc: "Undo last change" },
      { keys: ["Ctrl", "Y"], desc: "Redo change" },
      { keys: ["Ctrl", "Shift", "Z"], desc: "Redo change (alt)" },
    ],
  },
  {
    title: "🖼️ Media & Shortcuts",
    items: [
      { keys: ["Ctrl", "V"], desc: "Paste image directly from clipboard" },
      { keys: ["Drag & Drop"], desc: "Drop image file into editor to insert" },
      { keys: ["Ctrl", "/"], desc: "Toggle this shortcuts cheatsheet" },
    ],
  },
];

export default function ShortcutsModal({ open, onClose }) {
  if (!open) return null;

  return (
    <BaseModal
      title="⌨️ Keyboard Shortcuts & Markdown Reference"
      onClose={onClose}
      className="shortcuts-modal-dialog"
    >
      <div className="shortcuts-modal-grid">
        {SHORTCUT_SECTIONS.map((sec) => (
          <div key={sec.title} className="shortcuts-section-card">
            <h4 className="shortcuts-section-title">{sec.title}</h4>
            <ul className="shortcuts-list">
              {sec.items.map((item, idx) => (
                <li key={idx} className="shortcuts-item">
                  <span className="shortcuts-desc">{item.desc}</span>
                  <div className="shortcuts-keys">
                    {item.keys.map((k, ki) => (
                      <React.Fragment key={ki}>
                        {ki > 0 && <span className="shortcuts-plus">+</span>}
                        <kbd className="shortcuts-kbd">{k}</kbd>
                      </React.Fragment>
                    ))}
                  </div>
                </li>
              ))}
            </ul>
          </div>
        ))}
      </div>

      <div className="shortcuts-modal-footer">
        <PdpButton type="button" variant="primary" size="sm" onClick={onClose}>
          Got it
        </PdpButton>
      </div>
    </BaseModal>
  );
}
