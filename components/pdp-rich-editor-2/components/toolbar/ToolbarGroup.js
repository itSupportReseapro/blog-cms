export default function ToolbarGroup({ children, tab, label, className }) {
  return (
    <div className={["re-group", className].filter(Boolean).join(" ")} data-editor-tab={tab} role={label ? "group" : undefined} aria-label={label}>
      <div className="re-group-controls">{children}</div>
      {label && <span className="re-group-label">{label}</span>}
    </div>
  );
}
