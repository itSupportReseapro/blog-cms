import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import {
  AlignCenter as AlignCenterIcon,
  AlignHorizontalJustifyCenter,
  AlignJustify as AlignJustifyIcon,
  AlignLeft as AlignLeftIcon,
  AlignRight as AlignRightIcon,
  ArrowLeftRight,
  Bold as BoldIcon,
  Box,
  BringToFront,
  Camera,
  ChartNoAxesColumnIncreasing,
  Columns2,
  Columns3,
  FileText,
  Globe,
  Group,
  Highlighter as BackgroundColorIcon,
  Image as InsertImageIcon,
  IndentDecrease as OutdentIcon,
  IndentIncrease as IndentIcon,
  Italic as ItalicIcon,
  Lightbulb,
  Link as InsertLinkIcon,
  List as UnorderedListIcon,
  ListOrdered as OrderedListIcon,
  MonitorUp,
  Move,
  Network,
  PanelLeft,
  Pencil,
  RectangleHorizontal,
  RectangleVertical,
  Redo2 as RedoIcon,
  RotateCw,
  SendToBack,
  SeparatorHorizontal,
  Shapes,
  Sigma as SymbolsIcon,
  Sparkles,
  SquareDashed,
  Strikethrough as StrikeThroughIcon,
  Subscript as SubscriptIcon,
  Superscript as SuperscriptIcon,
  Table as InsertTableIcon,
  TextCursorInput,
  TextWrap,
  Type as TextColorIcon,
  Underline as UnderlineIcon,
  Undo2 as UndoIcon,
} from "lucide-react";
import ToolbarButton from "./ToolbarButton";
import ToolbarSelect from "./ToolbarSelect";
import ToolbarGroup from "./ToolbarGroup";
import { PAGE_SIZES } from "../../core/page-layout";
import ColorPickerPopup from "../modals/ColorPickerPopup";
import { FONT_FAMILY_OPTIONS } from "../../../../lib/formatting/font-families";
import { TEXT_CASE_TRANSFORM_OPTIONS } from "../../../../lib/formatting/text-case-options";

const FONT_SIZE_OPTIONS = [
  { value: "12px", label: "12 px" },
  { value: "14px", label: "14 px" },
  { value: "16px", label: "16 px" },
  { value: "18px", label: "18 px" },
  { value: "20px", label: "20 px" },
  { value: "24px", label: "24 px" },
  { value: "32px", label: "32 px" },
];
const FONT_FAMILY_TOOLBAR_OPTIONS = [
  { value: "__profile__", label: "Profile" },
  ...FONT_FAMILY_OPTIONS,
];
const TEXT_CASE_TOOLBAR_OPTIONS = [
  { value: "__profile__", label: "Profile" },
  ...TEXT_CASE_TRANSFORM_OPTIONS,
];

const MARGIN_PRESETS = [
  { value: "normal", label: "Normal", topMm: 25.4, rightMm: 25.4, bottomMm: 25.4, leftMm: 25.4 },
  { value: "narrow", label: "Narrow", topMm: 12.7, rightMm: 12.7, bottomMm: 12.7, leftMm: 12.7 },
  { value: "moderate", label: "Moderate", topMm: 25.4, rightMm: 19.05, bottomMm: 25.4, leftMm: 19.05 },
  { value: "wide", label: "Wide", topMm: 25.4, rightMm: 50.8, bottomMm: 25.4, leftMm: 50.8 },
  { value: "mirrored", label: "Mirrored", topMm: 25.4, rightMm: 25.4, bottomMm: 25.4, leftMm: 31.8, mirrorMargins: true },
];

const PAPER_SIZE_KEYS = ["LETTER", "TABLOID", "LEGAL", "STATEMENT", "EXECUTIVE", "A3", "A4", "A5", "B4_JIS", "B5_JIS"];
const PAPER_SIZE_OPTIONS = PAPER_SIZE_KEYS.map((value) => ({
  value,
  label: PAGE_SIZES[value].label,
  detail: `${(PAGE_SIZES[value].widthMm / 10).toFixed(["A3", "A4", "A5", "B4_JIS", "B5_JIS"].includes(value) ? 1 : 2)} cm x ${(PAGE_SIZES[value].heightMm / 10).toFixed(["A3", "A4", "A5", "B4_JIS", "B5_JIS"].includes(value) ? 1 : 2)} cm`,
}));

const layoutIcons = {
  margins: SquareDashed,
  orientation: RectangleVertical,
  size: FileText,
  columns: Columns2,
  breaks: SeparatorHorizontal,
  lineNumbers: OrderedListIcon,
  hyphenation: TextCursorInput,
};

const INSERT_SHAPE_GROUPS = [
  { label: "Recently Used Shapes", shapes: [["text", "Text Box"], ["line", "Line"], ["arrow", "Arrow"], ["rectangle", "Rectangle"], ["oval", "Oval"], ["triangle", "Triangle"], ["elbow", "Elbow Connector"], ["doubleArrow", "Double Arrow"], ["brace", "Brace"], ["star", "Star"], ["curve", "Curve"], ["chevron", "Chevron"], ["callout", "Callout"], ["cloud", "Cloud"], ["plus", "Plus"]] },
  { label: "Basic Shapes", shapes: [["rectangle", "Rectangle"], ["rounded", "Rounded Rectangle"], ["oval", "Oval"], ["triangle", "Triangle"], ["rightTriangle", "Right Triangle"], ["diamond", "Diamond"], ["pentagon", "Pentagon"], ["hexagon", "Hexagon"], ["octagon", "Octagon"], ["plus", "Plus"], ["heart", "Heart"], ["star", "5-Point Star"], ["cloud", "Cloud"], ["callout", "Callout"], ["parallelogram", "Parallelogram"], ["trapezoid", "Trapezoid"], ["cube", "Cube"], ["cylinder", "Can"], ["arc", "Arc"], ["pie", "Pie"], ["lightning", "Lightning Bolt"], ["smiley", "Smiley Face"], ["bracket", "Bracket"]] },
  { label: "Lines", shapes: [["line", "Line"], ["arrow", "Arrow"], ["doubleArrow", "Double Arrow"], ["elbow", "Elbow Connector"], ["curve", "Curve"], ["brace", "Brace"], ["bracket", "Bracket"], ["chevron", "Angle"], ["rightTriangle", "Freeform"]] },
  { label: "Arrows", shapes: [["arrow", "Right Arrow"], ["doubleArrow", "Left-Right Arrow"], ["chevron", "Chevron"], ["elbow", "Elbow Arrow"], ["rightTriangle", "Up Arrow"], ["triangle", "Down Arrow"], ["plus", "Four-Way Arrow"], ["star", "U-Turn Arrow"]] },
  { label: "Flowchart", shapes: [["rectangle", "Process"], ["rounded", "Alternate Process"], ["diamond", "Decision"], ["oval", "Terminator"], ["parallelogram", "Data"], ["hexagon", "Preparation"], ["trapezoid", "Manual Operation"], ["cylinder", "Database"], ["pie", "Sort"], ["lightning", "Merge"]] },
  { label: "Callouts", shapes: [["callout", "Rectangular Callout"], ["cloud", "Cloud Callout"], ["brace", "Line Callout"], ["text", "Text Box"], ["rounded", "Rounded Callout"]] },
  { label: "Stars and Banners", shapes: [["star", "5-Point Star"], ["chevron", "Ribbon"], ["plus", "Explosion"], ["heart", "Heart"], ["diamond", "Four-Point Star"], ["pentagon", "Up Ribbon"]] },
];

function LayoutGlyph({ kind, variant, className = "" }) {
  const Icon = kind === "orientation"
    ? (variant === "landscape" ? RectangleHorizontal : RectangleVertical)
    : kind === "columns" && Number(String(variant).split("-")[0]) === 3
      ? Columns3
      : layoutIcons[kind] || FileText;
  return <Icon className={className} aria-hidden="true" size={18} strokeWidth={1.8} />;
}

function LayoutChevron({ className = "" }) {
  return (
    <svg className={className} viewBox="0 0 12 8" fill="none" aria-hidden="true">
      <path d="m2 2 4 4 4-4" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

function LayoutDropdown({ id, title, icon, value, options, onChange, onSelect, openId, setOpenId, disabled, onBeforeOpen, className = "" }) {
  const open = openId === id;
  const selected = options.find((option) => option.value === value);
  const triggerRef = useRef(null);
  const menuRef = useRef(null);
  const [menuPosition, setMenuPosition] = useState(null);
  const toggle = () => {
    onBeforeOpen?.();
    setOpenId(open ? null : id);
  };

  useLayoutEffect(() => {
    if (!open) {
      setMenuPosition(null);
      return undefined;
    }

    const updatePosition = () => {
      const trigger = triggerRef.current;
      const menu = menuRef.current;
      if (!trigger || !menu) return;

      const triggerRect = trigger.getBoundingClientRect();
      const menuRect = menu.getBoundingClientRect();
      const viewportPadding = 8;
      const left = Math.max(viewportPadding, Math.min(triggerRect.left, window.innerWidth - menuRect.width - viewportPadding));
      let top = triggerRect.bottom + 3;
      if (top + menuRect.height > window.innerHeight - viewportPadding) {
        const aboveTrigger = triggerRect.top - menuRect.height - 3;
        top = aboveTrigger >= viewportPadding
          ? aboveTrigger
          : Math.max(viewportPadding, window.innerHeight - menuRect.height - viewportPadding);
      }

      setMenuPosition({ left, top });
    };

    updatePosition();
    window.addEventListener("resize", updatePosition);
    window.addEventListener("scroll", updatePosition, true);
    return () => {
      window.removeEventListener("resize", updatePosition);
      window.removeEventListener("scroll", updatePosition, true);
    };
  }, [open]);

  return (
    <div className={["re-layout-dropdown", className].filter(Boolean).join(" ")}>
      <button
        ref={triggerRef}
        type="button"
        className="re-layout-dropdown-trigger"
        title={title}
        aria-label={`${title}${selected ? `: ${selected.label}` : ""}`}
        aria-haspopup="listbox"
        aria-expanded={open}
        disabled={disabled}
        onMouseDown={(event) => {
          event.preventDefault();
          toggle();
        }}
        onClick={(event) => {
          if (event.detail === 0) toggle();
        }}
        onKeyDown={(event) => {
          if (event.key === "Escape") setOpenId(null);
        }}
      >
        <span className="re-layout-icon-box">
          <LayoutGlyph kind={icon} variant={value} className="re-layout-dropdown-icon" />
        </span>
        <span className="re-layout-dropdown-caption">
          <span className="re-layout-dropdown-label">{title}</span>
          <span className="re-layout-dropdown-chevron"><LayoutChevron /></span>
        </span>
      </button>
      {open && typeof document !== "undefined" && createPortal(
        <div
          className="document-ribbon re-layout-dropdown-portal"
          style={{
            position: "fixed",
            top: 0,
            left: 0,
            width: 0,
            height: 0,
            minWidth: 0,
            display: "block",
            zIndex: 1000,
            visibility: menuPosition ? "visible" : "hidden",
            transform: `translate(${menuPosition?.left ?? 0}px, ${menuPosition?.top ?? 0}px)`,
          }}
          onMouseDown={(event) => event.stopPropagation()}
        >
          <div className={["re-layout-dropdown", className].filter(Boolean).join(" ")}>
            <div ref={menuRef} className="re-layout-dropdown-menu" role="listbox" aria-label={title}>
              {options.map((option) => (
                <button
                  key={option.value}
                  type="button"
                  role="option"
                  aria-selected={option.value === value}
                  className={[
                    "re-layout-dropdown-option",
                    option.value === value ? "is-selected" : "",
                    option.dividerBefore ? "has-divider" : "",
                    option.footer ? "is-footer" : "",
                  ].filter(Boolean).join(" ")}
                  onMouseDown={(event) => event.preventDefault()}
                  onClick={() => {
                    setOpenId(null);
                    if (option.action) option.action();
                    else if (onSelect) onSelect(option.value, option);
                    else onChange?.(option.value, option);
                  }}
                >
                  {option.icon && <LayoutGlyph kind={option.icon} variant={option.iconVariant ?? option.value} className="re-layout-option-icon" />}
                  <span className="re-layout-option-copy">
                    <strong>{option.label}</strong>
                    {option.detail && <small>{option.detail}</small>}
                    {option.lines && <small className="re-layout-option-lines">{option.lines.map((line) => <span key={line}>{line}</span>)}</small>}
                  </span>
                </button>
              ))}
            </div>
          </div>
        </div>,
        document.body
      )}
    </div>
  );
}

function InsertFeatureGlyph({ kind, className = "" }) {
  const glyphs = {
    shapes: Shapes,
    icons: Lightbulb,
    models: Box,
    smartArt: Network,
    chart: ChartNoAxesColumnIncreasing,
    screenshot: Camera,
    device: MonitorUp,
    generate: Sparkles,
    stock: InsertImageIcon,
    online: Globe,
    draw: Pencil,
    convert: ArrowLeftRight,
    spreadsheet: InsertTableIcon,
    quick: InsertTableIcon,
  };
  const Icon = glyphs[kind] || Shapes;
  return <Icon className={className} aria-hidden="true" size={18} strokeWidth={1.8} />;
}

function InsertShapeGlyph({ shape }) {
  const common = { fill: "none", stroke: "currentColor", strokeWidth: 1.5, strokeLinecap: "round", strokeLinejoin: "round" };
  const shapes = {
    text: <><rect x="3" y="4" width="18" height="16" {...common} /><path d="M8 8h8m-4 0v8m-3 0h6" {...common} /></>,
    line: <path d="m4 20 16-16" {...common} />,
    arrow: <path d="M3 12h15m-5-5 6 5-6 5" {...common} />,
    doubleArrow: <path d="M4 12h15m-11-5-5 5 5 5m9-10 5 5-5 5" {...common} />,
    rectangle: <rect x="3" y="5" width="18" height="14" {...common} />,
    rounded: <rect x="3" y="5" width="18" height="14" rx="4" {...common} />,
    oval: <ellipse cx="12" cy="12" rx="9" ry="7" {...common} />,
    triangle: <path d="m12 3 10 18H2L12 3Z" {...common} />,
    rightTriangle: <path d="M3 4v16h17L3 4Z" {...common} />,
    diamond: <path d="m12 2 10 10-10 10L2 12 12 2Z" {...common} />,
    pentagon: <path d="m12 2 10 8-4 12H6L2 10l10-8Z" {...common} />,
    hexagon: <path d="m7 3 10 0 6 9-6 9H7l-5-9 5-9Z" {...common} />,
    octagon: <path d="m7 2 10 0 7 7v7l-7 6H7l-5-6V9l5-7Z" {...common} />,
    plus: <path d="M10 3h4v7h7v4h-7v7h-4v-7H3v-4h7V3Z" {...common} />,
    heart: <path d="M12 21S2 15 2 8a5 5 0 0 1 10-1 5 5 0 0 1 10 1c0 7-10 13-10 13Z" {...common} />,
    star: <path d="m12 2 3 7 8 1-6 5 2 8-7-4-7 4 2-8-6-5 8-1 3-7Z" {...common} />,
    cloud: <path d="M6 18a5 5 0 0 1 0-10 7 7 0 0 1 13-1 5 5 0 1 1 1 11H6Z" {...common} />,
    elbow: <path d="M4 4v16h16" {...common} />,
    curve: <path d="M3 19c8 0 5-14 17-14" {...common} />,
    brace: <path d="M16 3c-6 0-2 7-7 9 5 2 1 9 7 9m-8-18c-6 0-2 7-7 9 5 2 1 9 7 9" {...common} />,
    chevron: <path d="m5 4 8 8-8 8m8-16 8 8-8 8" {...common} />,
    callout: <path d="M3 4h18v13h-9l-5 5v-5H3V4Z" {...common} />,
    parallelogram: <path d="M7 4h15l-5 16H2L7 4Z" {...common} />,
    trapezoid: <path d="m7 4 12 0 4 16H3L7 4Z" {...common} />,
    cube: <><path d="m12 2 9 5v10l-9 5-9-5V7l9-5Z" {...common} /><path d="m3 7 9 5 9-5m-9 5v10" {...common} /></>,
    cylinder: <><ellipse cx="12" cy="5" rx="8" ry="3" {...common} /><path d="M4 5v14c0 2 16 2 16 0V5m-16 7c0 2 16 2 16 0" {...common} /></>,
    arc: <path d="M3 20a9 9 0 0 1 18 0M3 20h3m12 0h3" {...common} />,
    pie: <path d="M12 3v9h9a9 9 0 1 1-9-9Zm3 0a9 9 0 0 1 6 6h-6V3Z" {...common} />,
    lightning: <path d="m13 2-9 12h7l-1 8 10-13h-7l1-7Z" {...common} />,
    smiley: <><circle cx="12" cy="12" r="9" {...common} /><circle cx="9" cy="9" r=".7" fill="currentColor" /><circle cx="15" cy="9" r=".7" fill="currentColor" /><path d="M8 14c2 4 6 4 8 0" {...common} /></>,
    bracket: <path d="M17 3H8v18h9" {...common} />,
  };
  return <svg viewBox="0 0 24 24" aria-hidden="true">{shapes[shape] || shapes.rectangle}</svg>;
}

function InsertMenuItem({ icon, children, onClick, disabled = false, trailing }) {
  return (
    <button
      type="button"
      role="menuitem"
      className="re-insert-menu-item"
      disabled={disabled}
      title={disabled ? `${children} is not available yet` : undefined}
      onClick={onClick}
    >
      {icon && <span className="re-insert-menu-item-icon">{icon}</span>}
      <span className="re-insert-menu-item-label">{children}</span>
      {trailing && <span className="re-insert-menu-item-trailing">{trailing}</span>}
    </button>
  );
}

function InsertDropdown({ id, title, icon, openId, setOpenId, onBeforeOpen, disabled = false, menuClassName = "", children }) {
  const open = openId === id;
  const triggerRef = useRef(null);
  const menuRef = useRef(null);
  const [menuPosition, setMenuPosition] = useState(null);
  const close = () => setOpenId(null);
  const toggle = () => {
    if (disabled) return;
    onBeforeOpen?.();
    setOpenId(open ? null : id);
  };

  useLayoutEffect(() => {
    if (!open) {
      setMenuPosition(null);
      return undefined;
    }

    const updatePosition = () => {
      const trigger = triggerRef.current;
      const menu = menuRef.current;
      if (!trigger || !menu) return;
      const triggerRect = trigger.getBoundingClientRect();
      const menuRect = menu.getBoundingClientRect();
      const padding = 8;
      const left = Math.max(padding, Math.min(triggerRect.left, window.innerWidth - menuRect.width - padding));
      let top = triggerRect.bottom + 3;
      if (top + menuRect.height > window.innerHeight - padding) {
        const above = triggerRect.top - menuRect.height - 3;
        top = above >= padding ? above : Math.max(padding, window.innerHeight - menuRect.height - padding);
      }
      setMenuPosition({ left, top });
    };

    updatePosition();
    window.addEventListener("resize", updatePosition);
    window.addEventListener("scroll", updatePosition, true);
    return () => {
      window.removeEventListener("resize", updatePosition);
      window.removeEventListener("scroll", updatePosition, true);
    };
  }, [open]);

  useEffect(() => {
    if (!open) return undefined;
    const handleOutsideClick = (event) => {
      if (triggerRef.current?.contains(event.target) || menuRef.current?.contains(event.target)) return;
      close();
    };
    document.addEventListener("mousedown", handleOutsideClick, true);
    return () => document.removeEventListener("mousedown", handleOutsideClick, true);
  }, [open]);

  return (
    <>
      <button
        ref={triggerRef}
        type="button"
        className="re-insert-dropdown-trigger"
        disabled={disabled}
        aria-label={title}
        aria-haspopup="menu"
        aria-expanded={open}
        aria-controls={`re-insert-menu-${id}`}
        onMouseDown={(event) => {
          event.preventDefault();
          toggle();
        }}
        onClick={(event) => {
          if (event.detail === 0) toggle();
        }}
        onKeyDown={(event) => {
          if (event.key === "Escape") close();
        }}
      >
        <span className="re-insert-trigger-icon">{icon}</span>
        <span className="re-insert-trigger-caption">
          <span className="re-insert-trigger-label">{title}</span>
          <span className="re-insert-trigger-chevron"><LayoutChevron /></span>
        </span>
      </button>
      {open && typeof document !== "undefined" && createPortal(
        <div
          className="document-ribbon re-insert-dropdown-portal"
          style={{
            position: "fixed",
            top: 0,
            left: 0,
            width: 0,
            height: 0,
            minWidth: 0,
            display: "block",
            zIndex: 1000,
            visibility: menuPosition ? "visible" : "hidden",
            transform: `translate(${menuPosition?.left ?? 0}px, ${menuPosition?.top ?? 0}px)`,
          }}
          onMouseDown={(event) => {
            event.preventDefault();
            event.stopPropagation();
          }}
          onKeyDown={(event) => {
            if (event.key === "Escape") close();
          }}
        >
          <div
            ref={menuRef}
            id={`re-insert-menu-${id}`}
            className={["re-insert-menu", menuClassName].filter(Boolean).join(" ")}
            role="menu"
            aria-label={title}
          >
            {typeof children === "function" ? children({ close }) : children}
          </div>
        </div>,
        document.body
      )}
    </>
  );
}

function LayoutNumberField({ label, value, unit, step, min, max, onCommit, onBefore }) {
  const [draft, setDraft] = useState(Number(value).toFixed(2));

  useEffect(() => {
    setDraft(Number(value).toFixed(2));
  }, [value]);

  const commit = (event) => {
    if (!draft.trim() || !Number.isFinite(Number(draft)) || !event.currentTarget.validity.valid) {
      setDraft(Number(value).toFixed(2));
      return;
    }
    const normalized = Number(Number(draft).toFixed(2));
    setDraft(normalized.toFixed(2));
    onCommit(normalized);
  };

  const updateDraft = (nextDraft) => {
    const decimalPart = nextDraft.match(/^-?\d+\.(\d*)$/)?.[1];
    if (decimalPart && decimalPart.length > 2 && Number.isFinite(Number(nextDraft))) {
      setDraft(Number(nextDraft).toFixed(2));
      return;
    }
    setDraft(nextDraft);
  };

  return (
    <label className="re-layout-number-field">
      <span className="re-layout-number-label">{label}:</span>
      <span className="re-layout-number-input-wrap">
        <input
          type="number"
          value={draft}
          step={step}
          min={min}
          max={max}
          onMouseDown={onBefore}
          onChange={(event) => updateDraft(event.target.value)}
          onBlur={commit}
          onKeyDown={(event) => {
            if (event.key === "Enter") event.currentTarget.blur();
          }}
          aria-label={`${label} ${unit}`}
        />
        <span className="re-layout-number-unit">{unit}</span>
      </span>
    </label>
  );
}

function ArrangeGlyph({ kind }) {
  const drawings = {
    position: Move,
    wrap: TextWrap,
    forward: BringToFront,
    backward: SendToBack,
    selection: PanelLeft,
    align: AlignHorizontalJustifyCenter,
    group: Group,
    rotate: RotateCw,
  };
  const Icon = drawings[kind] || Move;
  return <Icon aria-hidden="true" size={18} strokeWidth={1.8} />;
}

function ArrangeControl({ title, kind, dropdown = false }) {
  return (
    <button type="button" className="re-layout-arrange-control" disabled title={title} aria-label={title}>
      <span className="re-layout-arrange-icon-box"><ArrangeGlyph kind={kind} /></span>
      <span className="re-layout-arrange-label">{title}</span>
      {dropdown && <LayoutChevron className="re-layout-arrange-chevron" />}
    </button>
  );
}

function LayoutSettingsDialog({ kind, pageLayout, onClose, onApply }) {
  const [error, setError] = useState("");
  const fields = kind === "margins"
    ? [
        { key: "top", label: "Top", value: pageLayout.margins.topMm / 10, unit: "cm", min: 0, step: 0.1 },
        { key: "bottom", label: "Bottom", value: pageLayout.margins.bottomMm / 10, unit: "cm", min: 0, step: 0.1 },
        { key: "left", label: "Left", value: pageLayout.margins.leftMm / 10, unit: "cm", min: 0, step: 0.1 },
        { key: "right", label: "Right", value: pageLayout.margins.rightMm / 10, unit: "cm", min: 0, step: 0.1 },
      ]
    : kind === "paper"
      ? [
          { key: "width", label: "Width", value: pageLayout.widthMm / 10, unit: "cm", min: 1, step: 0.1 },
          { key: "height", label: "Height", value: pageLayout.heightMm / 10, unit: "cm", min: 1, step: 0.1 },
        ]
      : [
          { key: "columns", label: "Number of columns", value: pageLayout.columns, unit: "", min: 1, max: 4, step: 1 },
          { key: "gap", label: "Spacing", value: pageLayout.columnGapMm, unit: "mm", min: 0, step: 0.5 },
        ];
  const [values, setValues] = useState(() => Object.fromEntries(fields.map((field) => [field.key, String(field.value)])));
  const title = kind === "margins" ? "Custom Margins" : kind === "paper" ? "More Paper Sizes" : "Columns";

  const submit = (event) => {
    event.preventDefault();
    const parsed = Object.fromEntries(fields.map((field) => [field.key, Number(values[field.key])]));
    if (Object.values(parsed).some((value) => !Number.isFinite(value))) {
      setError("Enter a valid number for each setting.");
      return;
    }
    if (kind === "margins") {
      const margins = { topMm: parsed.top * 10, bottomMm: parsed.bottom * 10, leftMm: parsed.left * 10, rightMm: parsed.right * 10 };
      if (margins.leftMm + margins.rightMm >= pageLayout.widthMm || margins.topMm + margins.bottomMm >= pageLayout.heightMm) {
        setError("Margins must leave room for the page content.");
        return;
      }
      onApply({ ...pageLayout, margins, mirrorMargins: false });
    } else if (kind === "paper") {
      if (parsed.width <= 0 || parsed.height <= 0) {
        setError("Page width and height must be greater than zero.");
        return;
      }
      onApply({ ...pageLayout, size: "CUSTOM", widthMm: parsed.width * 10, heightMm: parsed.height * 10 });
    } else {
      const pageWidthMm = pageLayout.orientation === "portrait" ? pageLayout.widthMm : pageLayout.heightMm;
      const textWidthMm = pageWidthMm - pageLayout.margins.leftMm - pageLayout.margins.rightMm;
      const gapConsumesContent = parsed.columns > 1 && parsed.gap * (parsed.columns - 1) >= textWidthMm;
      if (!Number.isInteger(parsed.columns) || parsed.columns < 1 || parsed.columns > 4 || parsed.gap < 0 || gapConsumesContent) {
        setError("Choose 1–4 columns and spacing that leaves room for content.");
        return;
      }
      onApply({ ...pageLayout, columns: parsed.columns, columnGapMm: parsed.gap, columnLayout: "equal" });
    }
  };

  return (
    <div className="re-layout-dialog-backdrop" onMouseDown={(event) => { if (event.target === event.currentTarget) onClose(); }}>
      <form className="re-layout-dialog" role="dialog" aria-modal="true" aria-labelledby="re-layout-dialog-title" onSubmit={submit}>
        <header>
          <h2 id="re-layout-dialog-title">{title}</h2>
          <button type="button" aria-label="Close" onClick={onClose}>×</button>
        </header>
        <div className="re-layout-dialog-fields">
          {fields.map((field) => (
            <label key={field.key}>
              <span>{field.label}</span>
              <span className="re-layout-dialog-input">
                <input
                  autoFocus={field === fields[0]}
                  type="number"
                  min={field.min}
                  max={field.max}
                  step={field.step}
                  value={values[field.key]}
                  onChange={(event) => setValues((current) => ({ ...current, [field.key]: event.target.value }))}
                />
                {field.unit && <small>{field.unit}</small>}
              </span>
            </label>
          ))}
        </div>
        {error && <p className="re-layout-dialog-error" role="alert">{error}</p>}
        <footer>
          <button type="button" onClick={onClose}>Cancel</button>
          <button type="submit">OK</button>
        </footer>
      </form>
    </div>
  );
}

function ColorTrigger({ title, icon: Icon, value, onClick, isOpen, disabled }) {
  const isNone = !value || value === "__none__";
  const displayColor = isNone ? "#64748b" : value;

  return (
    <button
      type="button"
      title={title}
      aria-label={title}
      aria-expanded={isOpen}
      disabled={disabled}
      className={["re-btn", "re-color-btn", isOpen ? "re-btn--active" : ""].filter(Boolean).join(" ")}
      onMouseDown={(e) => {
        e.preventDefault();
        onClick();
      }}
      onClick={(event) => { if (event.detail === 0) onClick(); }}
    >
      <div className="re-color-icon-box" style={{ display: "inline-flex", flexDirection: "column", alignItems: "center", justifyContent: "center", gap: "2px" }}>
        <Icon style={{ width: "16px", height: "16px" }} />
        <span
          style={{
            width: "14px",
            height: "3px",
            borderRadius: "1px",
            backgroundColor: isNone ? "transparent" : displayColor,
            border: isNone ? "1px stroke #ef4444" : "none",
            background: isNone ? "linear-gradient(45deg, transparent 40%, #ef4444 40%, #ef4444 60%, transparent 60%)" : displayColor,
          }}
          aria-hidden="true"
        />
      </div>
    </button>
  );
}

export default function Toolbar({
  disabled,
  format,
  align,
  color,
  highlight,
  fontSize,
  fontFamily,
  textCase,
  activeMarks,
  onCaptureSelection,
  onUndo,
  onRedo,
  onToggleMark,
  onSetBlockType,
  onToggleList,
  onSetAlign,
  onIndent,
  onInsertTable,
  onInsertTableDimensions,
  onInsertImage,
  onImportWord,
  onInsertEquation,
  onInsertSymbol,
  onInsertAppendix,
  onInsertAppendixSection,
  onSetColor,
  onSetHighlight,
  onSetFontSize,
  onOpenLink,
  onFormatChange,
  onAlignChange,
  onColorChange,
  onHighlightChange,
  onFontSizeChange,
  onFontFamilyChange,
  onTextCaseChange,
  pageLayout,
  onPageLayoutChange,
  paragraphLayout = {
    paragraphIndentLeftMm: 0,
    paragraphIndentRightMm: 0,
    paragraphFirstLineIndentMm: 0,
    paragraphSpacingBeforePt: 0,
    paragraphSpacingAfterPt: 8,
  },
  onParagraphLayoutChange,
  onInsertBreak,
  navigationOpen = false,
  onToggleNavigation = () => {},
  showNavigationToggle = false,
  ribbonTarget,
  ribbonTab,
}) {
  const [colorPickerOpen, setColorPickerOpen] = useState(false);
  const [highlightPickerOpen, setHighlightPickerOpen] = useState(false);
  const [openLayoutMenu, setOpenLayoutMenu] = useState(null);
  const [openInsertMenu, setOpenInsertMenu] = useState(null);
  const [hoveredTableSize, setHoveredTableSize] = useState({ rows: 0, cols: 0 });
  const [layoutDialog, setLayoutDialog] = useState(null);
  const [lastCustomMargins, setLastCustomMargins] = useState(() => {
    const current = pageLayout?.margins;
    const isPreset = current && MARGIN_PRESETS.some((preset) => Boolean(pageLayout?.mirrorMargins) === Boolean(preset.mirrorMargins)
      && ["topMm", "rightMm", "bottomMm", "leftMm"].every((key) => Math.abs(current[key] - preset[key]) < 0.1));
    return current && !isPreset ? { ...current } : null;
  });
  const layoutControlsRef = useRef(null);

  const colorGroupRef = useRef(null);

  useEffect(() => {
    setColorPickerOpen(false);
    setHighlightPickerOpen(false);
    setOpenLayoutMenu(null);
    setOpenInsertMenu(null);
    setHoveredTableSize({ rows: 0, cols: 0 });
    setLayoutDialog(null);
  }, [ribbonTab]);

  useEffect(() => {
    const handleOutsideClick = (e) => {
      if (colorGroupRef.current && !colorGroupRef.current.contains(e.target)) {
        setColorPickerOpen(false);
        setHighlightPickerOpen(false);
      }
    };
    document.addEventListener("mousedown", handleOutsideClick);
    return () => document.removeEventListener("mousedown", handleOutsideClick);
  }, []);

  useEffect(() => {
    const handleOutsideClick = (event) => {
      if (layoutControlsRef.current && !layoutControlsRef.current.contains(event.target)) setOpenLayoutMenu(null);
    };
    document.addEventListener("mousedown", handleOutsideClick);
    return () => document.removeEventListener("mousedown", handleOutsideClick);
  }, []);

  const applyPageLayout = (nextPageLayout) => {
    onPageLayoutChange?.(nextPageLayout);
  };
  const customMarginsMatch = lastCustomMargins
    && !pageLayout?.mirrorMargins
    && ["topMm", "rightMm", "bottomMm", "leftMm"].every((key) => Math.abs(pageLayout?.margins?.[key] - lastCustomMargins[key]) < 0.1);
  const matchedMarginPreset = pageLayout?.margins
    ? MARGIN_PRESETS.find((preset) => Boolean(pageLayout.mirrorMargins) === Boolean(preset.mirrorMargins)
      && ["topMm", "rightMm", "bottomMm", "leftMm"].every((key) => Math.abs(pageLayout.margins[key] - preset[key]) < 0.1))
    : null;
  const marginValue = customMarginsMatch ? "last-custom" : matchedMarginPreset?.value || "custom";

  const toolbar = (
    <div className={`re-toolbar${ribbonTab ? " re-toolbar--ribbon" : ""}`} data-active-tab={ribbonTab}>
      {pageLayout && (
        <div className="re-layout-controls" ref={layoutControlsRef} data-editor-tab="Layout">
          <ToolbarGroup tab="Layout" label="Page Setup" className="re-layout-page-setup-group">
            <LayoutDropdown
              id="margins"
              title="Margins"
              icon="margins"
              value={marginValue}
              className="re-layout-margins"
              options={[
                ...(lastCustomMargins ? [{
                  value: "last-custom",
                  label: "Last Custom Setting",
                  icon: "margins",
                  iconVariant: "normal",
                  lines: [
                    `Top: ${(lastCustomMargins.topMm / 10).toFixed(2)} cm`,
                    `Bottom: ${(lastCustomMargins.bottomMm / 10).toFixed(2)} cm`,
                    `Left: ${(lastCustomMargins.leftMm / 10).toFixed(2)} cm`,
                    `Right: ${(lastCustomMargins.rightMm / 10).toFixed(2)} cm`,
                  ],
                  action: () => applyPageLayout({ ...pageLayout, margins: lastCustomMargins, mirrorMargins: false }),
                }] : []),
                ...MARGIN_PRESETS.map((preset) => ({
                  ...preset,
                  icon: "margins",
                  lines: preset.value === "mirrored"
                    ? ["Top: 2.54 cm", "Bottom: 2.54 cm", "Inside: 3.18 cm", "Outside: 2.54 cm"]
                    : [`Top: ${(preset.topMm / 10).toFixed(2)} cm`, `Bottom: ${(preset.bottomMm / 10).toFixed(2)} cm`, `Left: ${(preset.leftMm / 10).toFixed(2)} cm`, `Right: ${(preset.rightMm / 10).toFixed(2)} cm`],
                })),
                { value: "custom", label: "Custom Margins...", footer: true, action: () => setLayoutDialog("margins") },
              ]}
              disabled={disabled || !onPageLayoutChange}
              openId={openLayoutMenu}
              setOpenId={setOpenLayoutMenu}
              onBeforeOpen={onCaptureSelection}
              onChange={(value, preset) => {
                if (preset?.topMm !== undefined) applyPageLayout({
                  ...pageLayout,
                  margins: { topMm: preset.topMm, rightMm: preset.rightMm, bottomMm: preset.bottomMm, leftMm: preset.leftMm },
                  mirrorMargins: Boolean(preset.mirrorMargins),
                });
              }}
            />
            <LayoutDropdown
              id="orientation"
              title="Orientation"
              icon="orientation"
              value={pageLayout.orientation}
              className="re-layout-orientation"
              options={[
                { value: "portrait", label: "Portrait", icon: "orientation" },
                { value: "landscape", label: "Landscape", icon: "orientation" },
              ]}
              disabled={disabled || !onPageLayoutChange}
              openId={openLayoutMenu}
              setOpenId={setOpenLayoutMenu}
              onBeforeOpen={onCaptureSelection}
              onChange={(orientation) => applyPageLayout({ ...pageLayout, orientation })}
            />
            <LayoutDropdown
              id="size"
              title="Size"
              icon="size"
              value={pageLayout.size}
              className="re-layout-size"
              options={[
                ...PAPER_SIZE_OPTIONS.map((option) => ({ ...option, icon: "size" })),
                { value: "custom", label: "More Paper Sizes...", footer: true, action: () => setLayoutDialog("paper") },
              ]}
              disabled={disabled || !onPageLayoutChange}
              openId={openLayoutMenu}
              setOpenId={setOpenLayoutMenu}
              onBeforeOpen={onCaptureSelection}
              onChange={(size) => {
                const preset = PAGE_SIZES[size];
                if (preset) applyPageLayout({ ...pageLayout, size, widthMm: preset.widthMm, heightMm: preset.heightMm });
              }}
            />
            <LayoutDropdown
              id="columns"
              title="Columns"
              icon="columns"
              value={pageLayout.columns === 2 && pageLayout.columnLayout === "left"
                ? "2-left"
                : pageLayout.columns === 2 && pageLayout.columnLayout === "right"
                  ? "2-right"
                  : String(pageLayout.columns)}
              className="re-layout-columns"
              options={[
                { value: "1", label: "One", icon: "columns", iconVariant: "1" },
                { value: "2", label: "Two", icon: "columns", iconVariant: "2" },
                { value: "3", label: "Three", icon: "columns", iconVariant: "3" },
                { value: "2-left", label: "Left", icon: "columns", iconVariant: "2-left", dividerBefore: true },
                { value: "2-right", label: "Right", icon: "columns", iconVariant: "2-right" },
                { value: "custom", label: "More Columns...", footer: true, action: () => setLayoutDialog("columns") },
              ]}
              disabled={disabled || !onPageLayoutChange}
              openId={openLayoutMenu}
              setOpenId={setOpenLayoutMenu}
              onBeforeOpen={onCaptureSelection}
              onChange={(value) => {
                const columnLayout = value === "2-left" ? "left" : value === "2-right" ? "right" : "equal";
                applyPageLayout({ ...pageLayout, columns: Number(value.replace(/^2-/, "")) || 2, columnLayout });
              }}
            />
          <div className="re-layout-secondary-group">
            <LayoutDropdown
              id="breaks"
              title="Breaks"
              icon="breaks"
              value=""
              className="re-layout-breaks re-layout-dropdown--compact"
              options={[
                { value: "page", label: "Page", detail: "Start the next page", icon: "breaks" },
                { value: "column", label: "Column", detail: "Start the next column", icon: "columns" },
                { value: "text", label: "Text Wrapping", detail: "Separate text around objects", icon: "breaks", dividerBefore: true },
              ]}
              disabled={disabled || !onInsertBreak}
              openId={openLayoutMenu}
              setOpenId={setOpenLayoutMenu}
              onBeforeOpen={onCaptureSelection}
              onSelect={onInsertBreak}
            />
            <LayoutDropdown
              id="lineNumbers"
              title="Line Numbers"
              icon="lineNumbers"
              value={pageLayout.lineNumbers || "none"}
              className="re-layout-line-numbers re-layout-dropdown--compact"
              options={[
                { value: "none", label: "None", icon: "lineNumbers" },
                { value: "continuous", label: "Continuous", icon: "lineNumbers" },
                { value: "restart-page", label: "Restart Each Page", icon: "lineNumbers", dividerBefore: true },
                { value: "restart-section", label: "Restart Each Section", icon: "lineNumbers" },
              ]}
              disabled={disabled || !onPageLayoutChange}
              openId={openLayoutMenu}
              setOpenId={setOpenLayoutMenu}
              onBeforeOpen={onCaptureSelection}
              onChange={(lineNumbers) => applyPageLayout({ ...pageLayout, lineNumbers })}
            />
            <LayoutDropdown
              id="hyphenation"
              title="Hyphenation"
              icon="hyphenation"
              value={pageLayout.hyphenation || "none"}
              className="re-layout-hyphenation re-layout-dropdown--compact"
              options={[
                { value: "none", label: "None", icon: "hyphenation" },
                { value: "automatic", label: "Automatic", icon: "hyphenation" },
                { value: "manual", label: "Manual", icon: "hyphenation" },
              ]}
              disabled={disabled || !onPageLayoutChange}
              openId={openLayoutMenu}
              setOpenId={setOpenLayoutMenu}
              onBeforeOpen={onCaptureSelection}
              onChange={(hyphenation) => applyPageLayout({ ...pageLayout, hyphenation })}
            />
          </div>
          </ToolbarGroup>
          <ToolbarGroup tab="Layout" label="Paragraph" className="re-layout-paragraph-group">
            <div className="re-layout-paragraph-controls">
              <div className="re-layout-measure-group">
                <span className="re-layout-measure-heading">Indent</span>
                <LayoutNumberField
                  label="Left"
                  value={(paragraphLayout.paragraphIndentLeftMm ?? 0) / 10}
                  unit="cm"
                  step="0.01"
                  min="-10"
                  max="100"
                  onBefore={onCaptureSelection}
                  onCommit={(value) => onParagraphLayoutChange?.("paragraphIndentLeftMm", value * 10)}
                />
                <LayoutNumberField
                  label="Right"
                  value={(paragraphLayout.paragraphIndentRightMm ?? 0) / 10}
                  unit="cm"
                  step="0.01"
                  min="-10"
                  max="100"
                  onBefore={onCaptureSelection}
                  onCommit={(value) => onParagraphLayoutChange?.("paragraphIndentRightMm", value * 10)}
                />
              </div>
              <div className="re-layout-measure-group">
                <span className="re-layout-measure-heading">Spacing</span>
                <LayoutNumberField
                  label="Before"
                  value={paragraphLayout.paragraphSpacingBeforePt ?? 0}
                  unit="pt"
                  step="0.01"
                  min="0"
                  max="1000"
                  onBefore={onCaptureSelection}
                  onCommit={(value) => onParagraphLayoutChange?.("paragraphSpacingBeforePt", value)}
                />
                <LayoutNumberField
                  label="After"
                  value={paragraphLayout.paragraphSpacingAfterPt ?? 8}
                  unit="pt"
                  step="0.01"
                  min="0"
                  max="1000"
                  onBefore={onCaptureSelection}
                  onCommit={(value) => onParagraphLayoutChange?.("paragraphSpacingAfterPt", value)}
                />
              </div>
            </div>
          </ToolbarGroup>
          <ToolbarGroup tab="Layout" label="Arrange" className="re-layout-arrange-group">
            <div className="re-layout-arrange-controls">
              <div className="re-layout-arrange-row re-layout-arrange-row--primary">
                <ArrangeControl title="Position" kind="position" />
                <ArrangeControl title="Wrap Text" kind="wrap" />
                <ArrangeControl title="Bring Forward" kind="forward" />
                <ArrangeControl title="Send Backward" kind="backward" />
                <ArrangeControl title="Selection Pane" kind="selection" />
              </div>
              <div className="re-layout-arrange-row re-layout-arrange-row--secondary">
                <ArrangeControl title="Align" kind="align" dropdown />
                <ArrangeControl title="Group" kind="group" dropdown />
                <ArrangeControl title="Rotate" kind="rotate" dropdown />
              </div>
            </div>
          </ToolbarGroup>
          {layoutDialog && (
            <LayoutSettingsDialog
              kind={layoutDialog}
              pageLayout={pageLayout}
              onClose={() => setLayoutDialog(null)}
              onApply={(nextPageLayout) => {
                if (layoutDialog === "margins") setLastCustomMargins(nextPageLayout.margins);
                applyPageLayout(nextPageLayout);
                setLayoutDialog(null);
              }}
            />
          )}
        </div>
      )}
      <ToolbarGroup tab="Home" label="History">
        <ToolbarButton title="Undo" onBefore={onCaptureSelection} onClick={onUndo} disabled={disabled}>
          <UndoIcon />
        </ToolbarButton>
        <ToolbarButton title="Redo" onBefore={onCaptureSelection} onClick={onRedo} disabled={disabled}>
          <RedoIcon />
        </ToolbarButton>
      </ToolbarGroup>

      <ToolbarGroup tab="Home" label="Font" className="re-home-font-group">
        <div className="re-home-font-columns">
          <div className="re-home-font-column re-home-font-column--format">
            <ToolbarSelect
              title="Format"
              floatingLabel="Format"
              disabled={disabled}
              value={format}
              onBeforeOpen={onCaptureSelection}
              onChange={onFormatChange}
              options={[
                { value: "p", label: "Paragraph" },
                { value: "h1", label: "Heading 1" },
                { value: "h2", label: "Heading 2" },
                { value: "h3", label: "Heading 3" },
                { value: "code", label: "Code block" },
                { value: "role:references", label: "Fetch references" },
              ]}
            />
            <ToolbarSelect
              title="Font family"
              floatingLabel="Font family"
              disabled={disabled}
              value={fontFamily}
              onBeforeOpen={onCaptureSelection}
              onChange={onFontFamilyChange}
              options={FONT_FAMILY_TOOLBAR_OPTIONS}
            />
          </div>
          <div className="re-home-font-column re-home-font-column--typography">
            <ToolbarSelect
              title="Font size"
              floatingLabel="Font size"
              disabled={disabled}
              value={fontSize}
              onBeforeOpen={onCaptureSelection}
              onChange={onFontSizeChange}
              options={FONT_SIZE_OPTIONS}
              renderValue={(option) => option?.label || "16 px"}
            />
            <ToolbarSelect
              title="Text case"
              floatingLabel="Text case"
              disabled={disabled}
              value={textCase}
              onBeforeOpen={onCaptureSelection}
              onChange={onTextCaseChange}
              options={TEXT_CASE_TOOLBAR_OPTIONS}
            />
          </div>
          <div className="re-home-font-action-column">
            <div className="re-ribbon-control-row re-ribbon-control-row--font-actions">
              <ToolbarButton title="Bold" onBefore={onCaptureSelection} onClick={() => onToggleMark("b")} disabled={disabled} active={activeMarks?.b}><BoldIcon /></ToolbarButton>
              <ToolbarButton title="Italic" onBefore={onCaptureSelection} onClick={() => onToggleMark("i")} disabled={disabled} active={activeMarks?.i}><ItalicIcon /></ToolbarButton>
              <ToolbarButton title="Underline" onBefore={onCaptureSelection} onClick={() => onToggleMark("u")} disabled={disabled} active={activeMarks?.u}><UnderlineIcon /></ToolbarButton>
              <ToolbarButton title="Strikethrough" onBefore={onCaptureSelection} onClick={() => onToggleMark("s")} disabled={disabled} active={activeMarks?.s}><StrikeThroughIcon /></ToolbarButton>
            </div>
            <div className="re-ribbon-control-row re-ribbon-control-row--font-actions">
              <ToolbarButton title="Subscript" onBefore={onCaptureSelection} onClick={() => onToggleMark("sub")} disabled={disabled} active={activeMarks?.sub}><SubscriptIcon /></ToolbarButton>
              <ToolbarButton title="Superscript" onBefore={onCaptureSelection} onClick={() => onToggleMark("sup")} disabled={disabled} active={activeMarks?.sup}><SuperscriptIcon /></ToolbarButton>
              <div ref={colorGroupRef} data-editor-tab="Home" className="re-color-group re-ribbon-color-controls">
                <div style={{ position: "relative" }}>
                  <ColorTrigger
                    title="Background highlight"
                    disabled={disabled}
                    icon={BackgroundColorIcon}
                    value={highlight}
                    isOpen={highlightPickerOpen}
                    onClick={() => {
                      if (typeof onCaptureSelection === "function") onCaptureSelection();
                      setColorPickerOpen(false);
                      setHighlightPickerOpen((prev) => !prev);
                    }}
                  />
                  {highlightPickerOpen && (
                    <ColorPickerPopup
                      value={highlight}
                      allowNone={true}
                      title="Highlight Color (256 / RGB)"
                      onChange={(newCol) => {
                        console.log("[TOOLBAR-HIGHLIGHT] onChange fired with:", newCol, "onHighlightChange is:", typeof onHighlightChange);
                        if (typeof onHighlightChange === "function") {
                          onHighlightChange(newCol);
                        } else {
                          console.log("[TOOLBAR-HIGHLIGHT] ERROR: onHighlightChange is not a function!");
                        }
                      }}
                      onClose={() => setHighlightPickerOpen(false)}
                      position={{ top: "calc(100% + 6px)", right: 0 }}
                    />
                  )}
                </div>
                <div style={{ position: "relative" }}>
                  <ColorTrigger
                    title="Text color"
                    disabled={disabled}
                    icon={TextColorIcon}
                    value={color}
                    isOpen={colorPickerOpen}
                    onClick={() => {
                      if (typeof onCaptureSelection === "function") onCaptureSelection();
                      setHighlightPickerOpen(false);
                      setColorPickerOpen((prev) => !prev);
                    }}
                  />
                  {colorPickerOpen && (
                    <ColorPickerPopup
                      value={color}
                      allowNone={false}
                      title="Text Color (256 / RGB)"
                      onChange={onColorChange}
                      onClose={() => setColorPickerOpen(false)}
                      position={{ top: "calc(100% + 6px)", right: 0 }}
                    />
                  )}
                </div>
              </div>
            </div>
          </div>
        </div>
      </ToolbarGroup>

      <ToolbarGroup tab="Home" label="Paragraph" className="re-home-paragraph-group">
        <div className="re-ribbon-control-row re-ribbon-control-row--paragraph">
          <ToolbarButton title="Bullet List" onBefore={onCaptureSelection} onClick={() => onToggleList("ul")} disabled={disabled} active={format === "ul"}><UnorderedListIcon /></ToolbarButton>
          <ToolbarButton title="Numbered List" onBefore={onCaptureSelection} onClick={() => onToggleList("ol")} disabled={disabled} active={format === "ol"}><OrderedListIcon /></ToolbarButton>
          <ToolbarButton title="Outdent" onBefore={onCaptureSelection} onClick={() => onIndent(-1)} disabled={disabled}><OutdentIcon /></ToolbarButton>
          <ToolbarButton title="Indent" onBefore={onCaptureSelection} onClick={() => onIndent(1)} disabled={disabled}><IndentIcon /></ToolbarButton>
        </div>
        <div className="re-ribbon-control-row re-ribbon-control-row--paragraph-alignment">
          <ToolbarButton title="Align Left" onBefore={onCaptureSelection} onClick={() => onAlignChange("left")} disabled={disabled} active={align === "left"}><AlignLeftIcon /></ToolbarButton>
          <ToolbarButton title="Align Center" onBefore={onCaptureSelection} onClick={() => onAlignChange("center")} disabled={disabled} active={align === "center"}><AlignCenterIcon /></ToolbarButton>
          <ToolbarButton title="Align Right" onBefore={onCaptureSelection} onClick={() => onAlignChange("right")} disabled={disabled} active={align === "right"}><AlignRightIcon /></ToolbarButton>
          <ToolbarButton title="Justify" onBefore={onCaptureSelection} onClick={() => onAlignChange("justify")} disabled={disabled} active={align === "justify"}><AlignJustifyIcon /></ToolbarButton>
        </div>
      </ToolbarGroup>

      <ToolbarGroup tab="Insert" label="Tables" className="re-insert-group">
        <InsertDropdown
          id="table"
          title="Table"
          icon={<InsertTableIcon />}
          openId={openInsertMenu}
          setOpenId={setOpenInsertMenu}
          onBeforeOpen={onCaptureSelection}
          disabled={disabled}
          menuClassName="re-insert-menu--table"
        >
          {({ close }) => (
            <>
              <div className="re-insert-menu-heading">Insert Table</div>
              <div
                className="re-insert-table-grid"
                onMouseLeave={() => setHoveredTableSize({ rows: 0, cols: 0 })}
              >
                {Array.from({ length: 6 }, (_, rowIndex) =>
                  Array.from({ length: 8 }, (_, columnIndex) => {
                    const rows = rowIndex + 1;
                    const cols = columnIndex + 1;
                    const selected = rows <= hoveredTableSize.rows && cols <= hoveredTableSize.cols;
                    return (
                      <button
                        key={`${rows}-${cols}`}
                        type="button"
                        className={["re-insert-table-cell", selected ? "is-selected" : ""].filter(Boolean).join(" ")}
                        aria-label={`${rows} by ${cols} Table`}
                        aria-pressed={rows === hoveredTableSize.rows && cols === hoveredTableSize.cols}
                        disabled={!onInsertTableDimensions}
                        onMouseEnter={() => setHoveredTableSize({ rows, cols })}
                        onFocus={() => setHoveredTableSize({ rows, cols })}
                        onClick={() => {
                          close();
                          onInsertTableDimensions?.(rows, cols);
                        }}
                      />
                    );
                  })
                )}
              </div>
              <div className="re-insert-table-size">
                {hoveredTableSize.rows && hoveredTableSize.cols
                  ? `${hoveredTableSize.rows} x ${hoveredTableSize.cols} Table`
                  : "Select table size"}
              </div>
              <div className="re-insert-menu-separator">
                <InsertMenuItem
                  icon={<InsertFeatureGlyph kind="quick" />}
                  onClick={() => {
                    close();
                    onInsertTable?.();
                  }}
                >
                  Insert Table...
                </InsertMenuItem>
                <InsertMenuItem icon={<InsertFeatureGlyph kind="draw" />} disabled>Draw Table</InsertMenuItem>
                <InsertMenuItem icon={<InsertFeatureGlyph kind="convert" />} disabled>Convert Text to Table...</InsertMenuItem>
                <InsertMenuItem icon={<InsertFeatureGlyph kind="spreadsheet" />} disabled>Excel Spreadsheet</InsertMenuItem>
                <InsertMenuItem icon={<InsertFeatureGlyph kind="quick" />} disabled trailing="›">Quick Tables</InsertMenuItem>
              </div>
            </>
          )}
        </InsertDropdown>
      </ToolbarGroup>

      <ToolbarGroup tab="Insert" label="Illustrations" className="re-insert-group re-insert-illustrations-group">
        <InsertDropdown
          id="pictures"
          title="Pictures"
          icon={<InsertImageIcon />}
          openId={openInsertMenu}
          setOpenId={setOpenInsertMenu}
          onBeforeOpen={onCaptureSelection}
          disabled={disabled}
          menuClassName="re-insert-menu--pictures"
        >
          {({ close }) => (
            <>
              <div className="re-insert-menu-heading">Insert Picture From</div>
              <InsertMenuItem
                icon={<InsertFeatureGlyph kind="device" />}
                onClick={() => {
                  close();
                  onInsertImage?.("file");
                }}
              >
                This Device...
              </InsertMenuItem>
              <InsertMenuItem icon={<InsertFeatureGlyph kind="generate" />} disabled>Generate an Image...</InsertMenuItem>
              <InsertMenuItem icon={<InsertFeatureGlyph kind="stock" />} disabled>Stock Images...</InsertMenuItem>
              <InsertMenuItem
                icon={<InsertFeatureGlyph kind="online" />}
                onClick={() => {
                  close();
                  onInsertImage?.("url");
                }}
              >
                Online Pictures...
              </InsertMenuItem>
            </>
          )}
        </InsertDropdown>
        <InsertDropdown
          id="shapes"
          title="Shapes"
          icon={<InsertFeatureGlyph kind="shapes" />}
          openId={openInsertMenu}
          setOpenId={setOpenInsertMenu}
          onBeforeOpen={onCaptureSelection}
          disabled={disabled}
          menuClassName="re-insert-menu--shapes"
        >
          {() => (
            <>
              {INSERT_SHAPE_GROUPS.map((group) => (
                <section className="re-insert-shape-section" key={group.label}>
                  <h3>{group.label}</h3>
                  <div className="re-insert-shape-grid">
                    {group.shapes.map(([shape, label]) => (
                      <button
                        key={`${group.label}-${shape}`}
                        type="button"
                        className="re-insert-shape-option"
                        aria-label={label}
                        title={`${label} (shape insertion is not available yet)`}
                        disabled
                      >
                        <InsertShapeGlyph shape={shape} />
                      </button>
                    ))}
                  </div>
                </section>
              ))}
              <div className="re-insert-menu-separator re-insert-drawing-canvas">
                <InsertMenuItem icon={<InsertFeatureGlyph kind="draw" />} disabled>New Drawing Canvas</InsertMenuItem>
              </div>
            </>
          )}
        </InsertDropdown>
        {[
          ["icons", "Icons"],
          ["models", "3D Models"],
          ["smartArt", "SmartArt"],
          ["chart", "Chart"],
          ["screenshot", "Screenshot"],
        ].map(([kind, label]) => (
          <button
            key={kind}
            type="button"
            className="re-insert-feature"
            title={`${label} insertion is not available yet`}
            aria-label={label}
            disabled
          >
            <span className="re-insert-feature-icon"><InsertFeatureGlyph kind={kind} /></span>
            <span className="re-insert-feature-label">{label}</span>
            {kind === "models" && <span className="re-insert-feature-chevron"><LayoutChevron /></span>}
          </button>
        ))}
      </ToolbarGroup>

      <ToolbarGroup tab="Insert" label="Links" className="re-insert-group">
        <ToolbarButton title="Link" onBefore={onCaptureSelection} onClick={onOpenLink} disabled={disabled} active={activeMarks?.a}>
          <span className="re-insert-control-icon"><InsertLinkIcon /></span>
          <span className="re-insert-control-label">Link</span>
        </ToolbarButton>
      </ToolbarGroup>

      <ToolbarGroup tab="Insert" label="Text" className="re-insert-group">
        <ToolbarButton title="Insert Appendix" onBefore={onCaptureSelection} onClick={onInsertAppendix} disabled={disabled || !onInsertAppendix}>
          <span className="re-insert-control-icon" aria-hidden="true">A</span>
          <span className="re-insert-control-label">Appendix</span>
        </ToolbarButton>
        <ToolbarButton title="Insert Appendix Section" onBefore={onCaptureSelection} onClick={onInsertAppendixSection} disabled={disabled || !onInsertAppendixSection}>
          <span className="re-insert-control-icon" aria-hidden="true">A.1</span>
          <span className="re-insert-control-label">Section</span>
        </ToolbarButton>
      </ToolbarGroup>
      {onImportWord && (
        <ToolbarGroup tab="Insert" label="Import" className="re-insert-group">
          <ToolbarButton title="Upload Word document (.docx)" onClick={onImportWord} disabled={disabled}>
            <FileText />
            <span className="re-insert-control-label">Word</span>
          </ToolbarButton>
        </ToolbarGroup>
      )}

      <ToolbarGroup tab="Insert" label="Symbols" className="re-insert-group">
        <ToolbarButton title="Equation" onBefore={onCaptureSelection} onClick={onInsertEquation} disabled={disabled}>
          <span className="re-insert-equation-icon">ƒx</span>
          <span className="re-insert-control-label">Equation</span>
        </ToolbarButton>
        <ToolbarButton title="Symbol" onBefore={onCaptureSelection} onClick={onInsertSymbol} disabled={disabled}>
          <span className="re-insert-control-icon"><SymbolsIcon /></span>
          <span className="re-insert-control-label">Symbol</span>
        </ToolbarButton>
      </ToolbarGroup>
      {showNavigationToggle && !ribbonTab && (
        <button
          type="button"
          className={["re-btn", navigationOpen ? "re-btn--active" : ""].filter(Boolean).join(" ")}
          title="Navigation"
          aria-pressed={navigationOpen}
          onMouseDown={(event) => event.preventDefault()}
          onClick={onToggleNavigation}
        >
          Navigation
        </button>
      )}
    </div>
  );
  return ribbonTarget ? createPortal(toolbar, ribbonTarget) : ribbonTab ? null : toolbar;
}
