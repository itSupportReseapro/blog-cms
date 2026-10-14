export default function ToolbarButton({
  onClick,
  children,
  title,
  disabled,
  onBefore,
  active = false,
}) {
  const handleTrigger = (e) => {
    e.preventDefault();
    if (disabled) return;
    if (typeof onBefore === "function") onBefore();
    if (typeof onClick === "function") onClick();
  };

  return (
    <button
      type="button"
      title={title}
      aria-label={title}
      disabled={disabled}
      onMouseDown={handleTrigger}
      onClick={(e) => e.preventDefault()}
      className={["re-btn", active ? "re-btn--active" : ""].filter(Boolean).join(" ")}
    >
      {children}
    </button>
  );
}
