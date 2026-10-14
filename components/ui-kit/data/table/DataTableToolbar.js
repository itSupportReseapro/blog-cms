// components/ui-kit/data/table/DataTableToolbar.js
import React from 'react';
import Button from '@/components/ui-kit/actions/Button';
import { searchIcon, fitColumnIcon, fitColumnWhiteIcon, columnMenuIcon, columnMenuWhiteIcon, refreshIcon, refreshWhiteIcon } from '@/lib/ui/tableIcons';
import { TableControlIcon, TableIcon } from '@/components/ui-kit/table/DataTableIcons';

export function formatFilterChipValue(value) {
  if (!value) return '';
  if (Array.isArray(value)) return value.join(', ');
  if (typeof value === 'object' && value !== null) {
    if (value.type === 'range') {
      if (value.from && value.to) return `${value.from} to ${value.to}`;
      if (value.from) return `From ${value.from}`;
      if (value.to) return `Until ${value.to}`;
    }
    if (value.date) return value.date;
    if (value.label) return value.label;
  }
  return String(value);
}

export default function DataTableToolbar({
  title,
  toolbarLeft,
  search = '',
  setSearch,
  onSearchChange,
  searchPlaceholder = 'Search here ...',
  hasSearch,
  setPage,
  hasFilterOrSort,
  clearTableState,
  fitColumnsToView,
  columnPickerRef,
  columnPickerOpen,
  setColumnPickerOpen,
  columns = [],
  hiddenColumns = [],
  toggleColumn,
  dockControlsToWorkspace = false,
  headerAction,
  topbarActions,
  activeFilterChips = [],
  updateFilter,
}) {
  const shouldDock = Boolean(dockControlsToWorkspace);
  const searchIconSrc = typeof searchIcon === 'string' ? searchIcon : searchIcon?.src;

  const tableSearchControl = (
    <div className="tableSearchWrap">
      {searchIconSrc ? (
        <img className="tableSearchIcon" src={searchIconSrc} width="12" height="12" alt="" aria-hidden="true" />
      ) : (
        <span className="tableSearchIcon" aria-hidden="true" />
      )}
      <input
        className="tableHeaderSearch"
        value={search}
        onChange={(e) => {
          setSearch(e.target.value);
          setPage(1);
          onSearchChange?.(e.target.value);
        }}
        placeholder={searchPlaceholder}
        aria-label={`Search ${title || 'table'}`}
      />
      {hasSearch ? (
        <Button
          variant="native"
          className="searchClearBtn"
          type="button"
          aria-label="Clear search"
          onClick={() => {
            setSearch('');
            setPage(1);
            onSearchChange?.('');
          }}
        >
          ✕
        </Button>
      ) : null}
    </div>
  );

  const columnPickerControl = (
    <div className="columnPicker" ref={columnPickerRef}>
      <Button
        variant="native"
        className="iconActionBtn tableViewControlBtn"
        type="button"
        title="Show or hide columns"
        aria-label="Show or hide columns"
        onClick={() => setColumnPickerOpen((c) => !c)}
      >
        <TableControlIcon defaultIcon={columnMenuIcon} hoverIcon={columnMenuWhiteIcon} />
      </Button>
      {columnPickerOpen ? (
        <div className="columnPickerMenu">
          <div className="columnPickerHeader">
            <strong>Display Columns Menu</strong>
            <Button
              variant="native"
              className="columnPickerClose"
              type="button"
              aria-label="Close display columns menu"
              onClick={() => setColumnPickerOpen(false)}
            >
              ✕
            </Button>
          </div>
          {columns.map((col) => {
            const colKey = col.key || col.field;
            return (
              <label key={colKey}>
                <input
                  type="checkbox"
                  checked={!hiddenColumns.includes(colKey)}
                  onChange={() => toggleColumn(colKey)}
                />
                <span>{col.label || col.headerName || colKey}</span>
              </label>
            );
          })}
        </div>
      ) : null}
    </div>
  );

  const tableHeaderTools = (
    <div className="tableHeaderTools">
      {hasFilterOrSort ? (
        <Button
          variant="native"
          className="iconActionBtn tableViewControlBtn tableResetBtn"
          type="button"
          title="Reset table filters and sorting"
          aria-label="Reset table filters and sorting"
          onClick={clearTableState}
        >
          <TableControlIcon defaultIcon={refreshIcon} hoverIcon={refreshWhiteIcon} />
        </Button>
      ) : null}
      <Button
        variant="native"
        className="iconActionBtn tableViewControlBtn"
        type="button"
        title="Fit columns to view"
        aria-label="Fit columns to view"
        onClick={fitColumnsToView}
      >
        <TableControlIcon defaultIcon={fitColumnIcon} hoverIcon={fitColumnWhiteIcon} />
      </Button>
      {columnPickerControl}
      {headerAction}
      {topbarActions}
    </div>
  );

  if (shouldDock && !activeFilterChips.length) return null;

  return (
    <div className={`tableHeader tableControlHeader${shouldDock ? ' tableControlsMovedToTopbar' : ''}`}>
      {title ? <h2 className="tableToolbarTitle">{title}</h2> : null}
      {toolbarLeft ? <div className="jmsToolbarLeft">{toolbarLeft}</div> : null}
      {tableSearchControl}
      {activeFilterChips.length ? (
        <div className="activeFilterChips" aria-label="Active filters">
          {activeFilterChips.map((chip) => (
            <Button
              variant="native"
              className="filterChip"
              type="button"
              key={chip.key}
              title={`Clear ${chip.label} filter`}
              onClick={() => updateFilter(chip.key, 'All')}
            >
              <span>{chip.label}</span>
              <strong>{chip.displayValue}</strong>
              <TableIcon name="close" />
            </Button>
          ))}
        </div>
      ) : null}
      {tableHeaderTools}
    </div>
  );
}
