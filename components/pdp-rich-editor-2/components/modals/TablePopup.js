import { useEffect, useState } from "react";
import { CellAlignGridIcon } from "../icons";

const HEADER_PRESETS = [
  {
    id: "generic",
    label: "Generic (Col 1, Col 2...)",
    getTitles: (count) => Array.from({ length: count }, (_, i) => `Header ${i + 1}`),
  },
  {
    id: "item_price",
    label: "Item & Price",
    presets: ["Item", "Description", "Qty", "Price", "Total", "Notes", "Status"],
  },
  {
    id: "data_records",
    label: "Records & Status",
    presets: ["No.", "Name", "Category", "Date", "Status", "Remarks", "Actions"],
  },
  {
    id: "schedule",
    label: "Schedule / Timeline",
    presets: ["Time", "Task / Event", "Owner", "Deadline", "Priority", "Status"],
  },
  {
    id: "comparison",
    label: "Comparison / Spec",
    presets: ["Feature / Metric", "Standard", "Option A", "Option B", "Verdict"],
  },
];

export default function TablePopup({
  tableUI,
  tableRowsInputRef,
  tableColsInputRef,
  onRowsChange,
  onColsChange,
  onInsert,
  onClose,
}) {
  const [headerRow, setHeaderRow] = useState(true);
  const [headerBasis, setHeaderBasis] = useState("custom"); // "generic" | "custom" | preset id
  const [headerTitles, setHeaderTitles] = useState(["", "", "", "", "", ""]);
  const [theme, setTheme] = useState("plain"); // "plain" | "blue"
  const [headerColor, setHeaderColor] = useState("#dbeafe");
  const [tableAlign, setTableAlign] = useState("left"); // "left" | "center" | "right"
  const [cellAlignH, setCellAlignH] = useState("left"); // "left" | "center" | "right"
  const [cellAlignV, setCellAlignV] = useState("top"); // "top" | "middle" | "bottom"

  useEffect(() => {
    if (tableUI.open) {
      setTimeout(() => tableRowsInputRef.current?.focus(), 0);
    }
  }, [tableUI.open, tableRowsInputRef]);

  // Ensure headerTitles array matches column count
  useEffect(() => {
    const cols = tableUI.cols || 2;
    setHeaderTitles((prev) => {
      const next = [...prev];
      while (next.length < cols) {
        next.push("");
      }
      return next;
    });
  }, [tableUI.cols]);

  if (!tableUI.open) return null;

  const cols = Math.max(1, tableUI.cols || 2);
  const rows = Math.max(1, tableUI.rows || 2);

  const handleHeaderTitleChange = (idx, value) => {
    setHeaderTitles((prev) => {
      const copy = [...prev];
      copy[idx] = value;
      return copy;
    });
  };

  const applyPreset = (presetId) => {
    setHeaderBasis(presetId);
    if (presetId === "generic") {
      setHeaderTitles(Array.from({ length: cols }, (_, i) => `Header ${i + 1}`));
    } else {
      const presetObj = HEADER_PRESETS.find((p) => p.id === presetId);
      if (presetObj && presetObj.presets) {
        const titles = Array.from({ length: cols }, (_, i) => presetObj.presets[i] || `Col ${i + 1}`);
        setHeaderTitles(titles);
      }
    }
  };

  const handleInsertSubmit = () => {
    let finalTitles = [];
    if (headerRow) {
      if (headerBasis === "generic") {
        finalTitles = Array.from({ length: cols }, (_, i) => `Header ${i + 1}`);
      } else {
        finalTitles = Array.from({ length: cols }, (_, i) => {
          const val = headerTitles[i];
          return val !== undefined && val !== "" ? val : `Header ${i + 1}`;
        });
      }
    }

    onInsert(rows, cols, {
      headerRow,
      headerTitles: finalTitles,
      theme,
      headerColor: theme === "blue" ? "#dbeafe" : (headerColor || "#f8fafc"),
      tableAlign,
      textAlign: cellAlignH,
      verticalAlign: cellAlignV,
    });
  };

  return (
    <div
      style={{
        position: "absolute",
        left: tableUI.x,
        top: tableUI.y,
      }}
      className="re-table-pop re-table-pop--extended"
      onMouseDownCapture={(e) => {
        if (e.target.tagName === "INPUT" || e.target.tagName === "SELECT" || e.target.tagName === "BUTTON") {
          e.stopPropagation();
        } else {
          e.preventDefault();
        }
      }}
    >
      <div className="re-table-pop__header">
        <span className="re-table-pop__title">Insert Table</span>
        <button type="button" className="re-link-pop__close" onClick={onClose} aria-label="Close">
          ×
        </button>
      </div>

      {/* Grid Dimensions */}
      <div className="re-table-section">
        <label className="re-table-section-title">Table Size</label>
        <div className="re-table-inputs">
          <div className="re-table-input-group">
            <label className="re-table-label">Rows (1-20):</label>
            <input
              ref={tableRowsInputRef}
              type="number"
              min="1"
              max="20"
              value={tableUI.rows}
              onChange={(e) => {
                const num = parseInt(e.target.value, 10);
                const val = Number.isFinite(num) ? Math.max(1, Math.min(20, num)) : tableUI.rows;
                onRowsChange(val);
              }}
              className="re-table-input"
            />
          </div>
          <div className="re-table-input-group">
            <label className="re-table-label">Cols (1-20):</label>
            <input
              ref={tableColsInputRef}
              type="number"
              min="1"
              max="20"
              value={tableUI.cols}
              onChange={(e) => {
                const num = parseInt(e.target.value, 10);
                const val = Number.isFinite(num) ? Math.max(1, Math.min(20, num)) : tableUI.cols;
                onColsChange(val);
              }}
              className="re-table-input"
            />
          </div>
        </div>
      </div>

      {/* Header Options */}
      <div className="re-table-section">
        <div className="re-table-header-toggle-row">
          <label className="re-table-checkbox-label">
            <input
              type="checkbox"
              checked={headerRow}
              onChange={(e) => setHeaderRow(e.target.checked)}
              className="re-table-checkbox"
            />
            <span>Include Table Header</span>
          </label>
        </div>

        {headerRow && (
          <div className="re-table-header-config">
            <div className="re-table-input-group">
              <label className="re-table-label">Header Basis / Presets:</label>
              <div className="re-table-preset-chips">
                <button
                  type="button"
                  className={`re-table-chip ${headerBasis === "custom" ? "is-active" : ""}`}
                  onClick={() => setHeaderBasis("custom")}
                >
                  Custom
                </button>
                {HEADER_PRESETS.map((p) => (
                  <button
                    key={p.id}
                    type="button"
                    className={`re-table-chip ${headerBasis === p.id ? "is-active" : ""}`}
                    onClick={() => applyPreset(p.id)}
                  >
                    {p.label}
                  </button>
                ))}
              </div>
            </div>

            {/* Column Titles Inputs */}
            <div className="re-table-input-group" style={{ marginTop: 8 }}>
              <label className="re-table-label">Column Header Titles:</label>
              <div className="re-table-col-titles-grid">
                {Array.from({ length: cols }, (_, idx) => (
                  <div key={idx} className="re-table-col-title-item">
                    <span className="re-table-col-idx">Col {idx + 1}</span>
                    <input
                      type="text"
                      className="re-table-col-title-input"
                      placeholder={`Header ${idx + 1}`}
                      value={headerTitles[idx] || ""}
                      onChange={(e) => handleHeaderTitleChange(idx, e.target.value)}
                    />
                  </div>
                ))}
              </div>
            </div>

            {/* Header Style Theme */}
            <div className="re-table-input-group" style={{ marginTop: 8 }}>
              <label className="re-table-label">Header Style:</label>
              <div className="re-table-style-options">
                <label className="re-table-radio-label">
                  <input
                    type="radio"
                    name="table_theme"
                    checked={theme === "plain"}
                    onChange={() => setTheme("plain")}
                  />
                  <span>Plain / Neutral</span>
                </label>
                <label className="re-table-radio-label">
                  <input
                    type="radio"
                    name="table_theme"
                    checked={theme === "blue"}
                    onChange={() => setTheme("blue")}
                  />
                  <span>Blue Accent</span>
                </label>
              </div>
            </div>
          </div>
        )}
      </div>

      {/* Alignment Options (Word-like Table & Cell Alignment) */}
      <div className="re-table-section">
        <label className="re-table-section-title">Alignment (Word Format)</label>
        
        {/* Table Placement Alignment */}
        <div className="re-table-input-group">
          <label className="re-table-label">Table Position:</label>
          <div className="re-table-style-options">
            <label className="re-table-radio-label">
              <input
                type="radio"
                name="table_pos_align"
                checked={tableAlign === "left"}
                onChange={() => setTableAlign("left")}
              />
              <span>Align Left</span>
            </label>
            <label className="re-table-radio-label">
              <input
                type="radio"
                name="table_pos_align"
                checked={tableAlign === "center"}
                onChange={() => setTableAlign("center")}
              />
              <span>Center</span>
            </label>
            <label className="re-table-radio-label">
              <input
                type="radio"
                name="table_pos_align"
                checked={tableAlign === "right"}
                onChange={() => setTableAlign("right")}
              />
              <span>Align Right</span>
            </label>
          </div>
        </div>

        {/* 9-Grid Word Cell Alignment */}
        <div className="re-table-input-group" style={{ marginTop: 10 }}>
          <label className="re-table-label">Cell Text & Content Alignment (9-Way):</label>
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
            ].map((opt) => {
              const active = cellAlignH === opt.h && cellAlignV === opt.v;
              return (
                <button
                  key={`${opt.h}-${opt.v}`}
                  type="button"
                  title={opt.label}
                  className={`re-word-align-btn ${active ? "is-active" : ""}`}
                  onClick={() => {
                    setCellAlignH(opt.h);
                    setCellAlignV(opt.v);
                  }}
                >
                  <CellAlignGridIcon alignH={opt.h} alignV={opt.v} />
                  <span className="re-word-align-btn__label">{opt.label}</span>
                </button>
              );
            })}
          </div>
        </div>
      </div>

      {/* Live Preview */}
      <div className="re-table-preview-wrap">
        <label className="re-table-label">Preview ({rows} × {cols}):</label>
        <div className="re-table-mini-preview">
          <table
            className="re-mini-table"
            data-theme={theme}
            style={{
              marginLeft: tableAlign === "center" ? "auto" : tableAlign === "right" ? "auto" : "0",
              marginRight: tableAlign === "center" ? "auto" : tableAlign === "right" ? "0" : "auto",
              width: tableAlign === "left" ? "100%" : "90%",
            }}
          >
            {headerRow && (
              <thead>
                <tr>
                  {Array.from({ length: Math.min(cols, 6) }, (_, cIdx) => (
                    <th
                      key={cIdx}
                      style={{
                        backgroundColor: theme === "blue" ? "#dbeafe" : "#f1f5f9",
                        textAlign: cellAlignH,
                        verticalAlign: cellAlignV,
                      }}
                    >
                      {headerTitles[cIdx] || `Col ${cIdx + 1}`}
                    </th>
                  ))}
                  {cols > 6 && <th>...</th>}
                </tr>
              </thead>
            )}
            <tbody>
              {Array.from({ length: Math.min(rows - (headerRow ? 1 : 0), 3) }, (_, rIdx) => (
                <tr key={rIdx}>
                  {Array.from({ length: Math.min(cols, 6) }, (_, cIdx) => (
                    <td
                      key={cIdx}
                      style={{
                        textAlign: cellAlignH,
                        verticalAlign: cellAlignV,
                      }}
                    >
                      ·
                    </td>
                  ))}
                  {cols > 6 && <td>...</td>}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* Actions */}
      <div className="re-table-actions">
        <button
          type="button"
          onMouseDown={(e) => e.preventDefault()}
          onClick={handleInsertSubmit}
          className="re-link-apply-btn"
        >
          Insert Table
        </button>

        <button
          type="button"
          onMouseDown={(e) => e.preventDefault()}
          onClick={onClose}
          className="re-link-secondary-btn"
        >
          Cancel
        </button>
      </div>
    </div>
  );
}
