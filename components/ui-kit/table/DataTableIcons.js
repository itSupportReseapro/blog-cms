import React from 'react';

export function TableIcon({ name }) {
  const icons = {
    columns: (
      <>
        <rect x="3" y="4" width="5" height="16" rx="1.5" />
        <rect x="10" y="4" width="5" height="16" rx="1.5" />
        <rect x="17" y="4" width="4" height="16" rx="1.5" />
      </>
    ),
    fitColumns: (
      <>
        <path d="M4 5h16v14H4z" />
        <path d="M8 5v14" />
        <path d="M16 5v14" />
        <path d="M6 12h12" />
        <path d="M9 9l-3 3 3 3" />
        <path d="M15 9l3 3-3 3" />
      </>
    ),
    filter: <path d="M4 5h16l-6 7v5l-4 2v-7z" />,
    sortAsc: (
      <>
        <path d="M8 17V6" />
        <path d="M5 9l3-3 3 3" />
        <path d="M14 8h5" />
        <path d="M14 13h4" />
        <path d="M14 18h3" />
      </>
    ),
    sortDesc: (
      <>
        <path d="M8 7v11" />
        <path d="M5 15l3 3 3-3" />
        <path d="M14 8h3" />
        <path d="M14 13h4" />
        <path d="M14 18h5" />
      </>
    ),
    reset: (
      <>
        <path d="M4 7v5h5" />
        <path d="M20 17a8 8 0 0 1-14.5-2" />
        <path d="M20 12A8 8 0 0 0 5.5 7" />
      </>
    ),
    calendar: (
      <>
        <rect x="3" y="4" width="18" height="18" rx="3" fill="none" stroke="currentColor" strokeWidth="2" />
        <path d="M16 2v4M8 2v4M3 10h18" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
      </>
    ),
    chevronLeft: <path d="M15 6l-6 6 6 6" />,
    chevronRight: <path d="M9 6l6 6-6 6" />,
    close: (
      <>
        <path d="M6 6l12 12" />
        <path d="M18 6L6 18" />
      </>
    ),
  };

  return (
    <svg className="buttonIcon" viewBox="0 0 24 24" aria-hidden="true">
      {icons[name] || null}
    </svg>
  );
}

export function TableControlIcon({ defaultIcon, hoverIcon }) {
  const iconSource = (icon) => (typeof icon === 'string' ? icon : icon?.src || '');

  return (
    <span className="tableViewControlIcon" aria-hidden="true">
      <img className="tableViewControlIconDefault" src={iconSource(defaultIcon)} alt="" />
      <img className="tableViewControlIconHover" src={iconSource(hoverIcon)} alt="" />
    </span>
  );
}
