import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { DropdownIcon } from "../icons";

export default function ToolbarSelect({
  value,
  onChange,
  options,
  title,
  floatingLabel,
  onBeforeOpen,
  renderValue,
  renderOption,
  menuClassName,
  disabled = false,
}) {
  const [open, setOpen] = useState(false);
  const [menuPosition, setMenuPosition] = useState(null);
  const rootRef = useRef(null);
  const buttonRef = useRef(null);
  const menuRef = useRef(null);

  const selected = useMemo(
    () => options.find((option) => option.value === value) || options[0] || null,
    [options, value]
  );

  useEffect(() => {
    const onDocPointerDown = (event) => {
      if (!rootRef.current?.contains(event.target) && !menuRef.current?.contains(event.target)) setOpen(false);
    };

    document.addEventListener("mousedown", onDocPointerDown);
    return () => document.removeEventListener("mousedown", onDocPointerDown);
  }, []);

  useLayoutEffect(() => {
    if (!open) {
      setMenuPosition(null);
      return undefined;
    }
    const updatePosition = () => {
      const button = buttonRef.current;
      const menu = menuRef.current;
      if (!button || !menu) return;
      const rect = button.getBoundingClientRect();
      const menuRect = menu.getBoundingClientRect();
      const left = Math.max(8, Math.min(rect.left, window.innerWidth - menuRect.width - 8));
      const below = rect.bottom + 4;
      const top = below + menuRect.height <= window.innerHeight - 8
        ? below
        : Math.max(8, rect.top - menuRect.height - 4);
      setMenuPosition({ left, top, minWidth: Math.max(rect.width, 160) });
    };
    updatePosition();
    window.addEventListener("resize", updatePosition);
    window.addEventListener("scroll", updatePosition, true);
    return () => {
      window.removeEventListener("resize", updatePosition);
      window.removeEventListener("scroll", updatePosition, true);
    };
  }, [open, options.length]);

  return (
    <div ref={rootRef} className={["re-select-wrap", floatingLabel ? "re-select-wrap--floating" : ""].filter(Boolean).join(" ")}>
      {floatingLabel ? <span className="re-select__floating-label" aria-hidden="true">{floatingLabel}</span> : null}
      <button
        ref={buttonRef}
        type="button"
        title={title}
        aria-label={title}
        aria-haspopup="listbox"
        aria-expanded={open}
        disabled={disabled}
        className="re-select"
        onMouseDown={(event) => {
          event.preventDefault();
          if (typeof onBeforeOpen === "function") onBeforeOpen();
          setOpen((prev) => !prev);
        }}
        onClick={(event) => {
          if (event.detail === 0) {
            onBeforeOpen?.();
            setOpen((prev) => !prev);
          }
        }}
        onKeyDown={(event) => {
          if (event.key === "Escape") setOpen(false);
        }}
      >
        <span className="re-select__value">
          {renderValue ? renderValue(selected) : selected?.label || title}
        </span>
        <span className="re-select__chevron"><DropdownIcon /></span>
      </button>

      {open && !disabled && typeof document !== "undefined" ? createPortal(
        <div
          ref={menuRef}
          className={["re-select__menu", menuClassName].filter(Boolean).join(" ")}
          role="listbox"
          aria-label={title}
          style={{ position: "fixed", top: menuPosition?.top ?? 0, left: menuPosition?.left ?? 0, minWidth: menuPosition?.minWidth, visibility: menuPosition ? "visible" : "hidden" }}
          onMouseDown={(event) => event.preventDefault()}
        >
          {options ? options.map((option) => {
            const isSelected = option.value === value;
            return (
              <button
                key={option.value}
                type="button"
                role="option"
                aria-selected={isSelected}
                className={["re-select__option", isSelected ? "is-selected" : ""].filter(Boolean).join(" ")}
                onClick={() => {
                  onChange(option.value);
                  setOpen(false);
                }}
              >
                {renderOption ? renderOption(option, isSelected) : option.label}
              </button>
            );
          }) : null}
        </div>,
        document.body
      ) : null}
    </div>
  );
}
