// components/ui-kit/data/table/DataTableHeader.js
import React from 'react';
import Button from '@/components/ui-kit/actions/Button';
import { TableIcon } from '@/components/ui-kit/table/DataTableIcons';
import { normalizeDateValue } from '@/lib/tables/utils';
import DataTableColumnFilter from './DataTableColumnFilter';
import { DEFAULT_WIDTH, MIN_WIDTH, COMPACT_WIDTH, ACTIONS_WIDTH, SERIAL_WIDTH } from './useDataTableState';

export function isDateColumn(column, filterOptions = []) {
  if (column.filterType === 'date' || column.type === 'date') return true;
  const key = String(column.key || column.field || '').toLowerCase();
  const label = String(column.label || column.headerName || '').toLowerCase();
  const datePatterns = ['date', 'submitted', 'received', 'created', 'updated', 'published', 'deadline', 'due', 'schedule'];
  if (datePatterns.some((pattern) => key.includes(pattern) || label.includes(pattern))) return true;
  const sampleValues = filterOptions.filter((opt) => opt && opt !== 'All').slice(0, 5);
  return sampleValues.length > 0 && sampleValues.every((val) => Boolean(normalizeDateValue(val)));
}

export default function DataTableHeader({
  title,
  visibleColumns = [],
  showSerialColumn,
  showActionsColumn,
  showSelectionColumn,
  columnWidths = {},
  setColumnWidths,
  setFitToView,
  shouldFitToView,
  fitColumnWidth,
  distributedWidth,
  totalColumnCount,
  tableResponsiveMode,
  allPagedSelected,
  somePagedSelected,
  togglePageSelection,
  sort,
  handleSort,
  filterState = {},
  filterOptions = {},
  activeFilter,
  setActiveFilter,
  filterSearch,
  setFilterSearch,
  updateFilter,
  filterMenuPlacement,
  activeFilterRef,
}) {
  function isCollapsedColumn(column) {
    return tableResponsiveMode === 'collapse' && (column.hideOnTablet || column.priority === 'low');
  }

  function widthFor(column) {
    const colKey = column.key || column.field;
    if (columnWidths[colKey]) return columnWidths[colKey];
    if (shouldFitToView) return fitColumnWidth;
    if (column.width) return column.width;
    if (totalColumnCount <= 6) return distributedWidth;
    return Math.max(COMPACT_WIDTH, String(column.label || colKey || '').length * 8 + 58);
  }

  function beginResize(event, column) {
    event.preventDefault();
    event.stopPropagation();
    const colKey = column.key || column.field;
    const headerCell = event.currentTarget.closest('th');
    const headerRow = headerCell?.parentElement;
    const headerCells = Array.from(headerRow?.children || []);
    const currentWidths = visibleColumns.reduce((widths, item, index) => {
      const itemKey = item.key || item.field;
      const cellIndex = index + (showSelectionColumn ? 1 : 0) + (showActionsColumn ? 1 : 0) + (showSerialColumn ? 1 : 0);
      const cellWidth = headerCells[cellIndex]?.getBoundingClientRect().width;
      return {
        ...widths,
        [itemKey]: Math.max(MIN_WIDTH, Math.round(cellWidth || columnWidths[itemKey] || item.width || DEFAULT_WIDTH)),
      };
    }, {});
    const startX = event.clientX;
    const startWidth =
      currentWidths[colKey] || columnWidths[colKey] || headerCell?.getBoundingClientRect().width || column.width || DEFAULT_WIDTH;

    setFitToView(false);
    setColumnWidths((cur) => ({ ...currentWidths, ...cur, [colKey]: startWidth }));

    function resize(moveEvent) {
      setColumnWidths((cur) => ({
        ...cur,
        [colKey]: Math.max(MIN_WIDTH, startWidth + moveEvent.clientX - startX),
      }));
    }

    function stopResize() {
      window.removeEventListener('mousemove', resize);
      window.removeEventListener('mouseup', stopResize);
      document.body.classList.remove('isResizingTable');
    }

    document.body.classList.add('isResizingTable');
    window.addEventListener('mousemove', resize);
    window.addEventListener('mouseup', stopResize);
  }

  return (
    <>
      <colgroup>
        {showActionsColumn ? <col style={{ width: ACTIONS_WIDTH }} /> : null}
        {showSerialColumn ? <col style={{ width: SERIAL_WIDTH }} /> : null}
        {visibleColumns.map((col) => {
          const colKey = col.key || col.field;
          return <col key={colKey} style={{ width: widthFor(col) }} />;
        })}
      </colgroup>
      <thead>
        <tr>
          {showActionsColumn ? (
            <th className="actionsHeader">
              {showSelectionColumn ? (
                <input
                  className="serialSelectionControl"
                  type="checkbox"
                  aria-label={`Select visible ${title || 'rows'}`}
                  checked={allPagedSelected}
                  ref={(input) => {
                    if (input) input.indeterminate = somePagedSelected && !allPagedSelected;
                  }}
                  onChange={togglePageSelection}
                />
              ) : null}
              <span>Actions</span>
            </th>
          ) : null}
          {showSerialColumn ? (
            <th className="serialHeader">
              <span className="serialNumberLabel">Sl No</span>
            </th>
          ) : null}
          {visibleColumns.map((col, colIndex) => {
            const colKey = col.key || col.field;
            const canSort = col.sortable !== false;
            const canFilter = col.filterable !== false && (col.accessor || col.field || col.key);
            const isSorted = sort?.key === colKey;
            const isFiltered = Boolean(filterState[colKey]);
            const hasOpenFilter = activeFilter === colKey;
            const showTools = canSort || canFilter;
            const isDateType = isDateColumn(col, filterOptions[colKey] || []);
            const isNearRightEdge = colIndex >= Math.max(1, visibleColumns.length - 2);

            return (
              <th
                key={colKey}
                className={`${showTools || isSorted || isFiltered ? 'interactiveTh' : ''} ${hasOpenFilter ? 'hasOpenFilter' : ''} ${isCollapsedColumn(col) ? 'responsiveCollapseColumn' : ''}`.trim()}
              >
                <div className="thInner">
                  <span>{col.label || col.headerName || colKey}</span>
                  {showTools ? (
                    <div className="columnTools">
                      {canSort ? (
                        <Button
                          variant="native"
                          type="button"
                          title="Sort"
                          className={isSorted ? 'activeTool' : ''}
                          data-active={isSorted ? 'true' : undefined}
                          onClick={() => handleSort(col)}
                        >
                          <TableIcon name={isSorted && sort.direction === 'desc' ? 'sortDesc' : 'sortAsc'} />
                        </Button>
                      ) : null}
                      {canFilter ? (
                        <Button
                          variant="native"
                          type="button"
                          title={isDateType ? 'Filter by date (calendar)' : 'Filter'}
                          className={isFiltered ? 'activeTool' : ''}
                          data-active={isFiltered ? 'true' : undefined}
                          onClick={() => {
                            setFilterSearch('');
                            setActiveFilter((c) => (c === colKey ? null : colKey));
                          }}
                        >
                          <TableIcon name={isDateType ? 'calendar' : 'filter'} />
                        </Button>
                      ) : null}
                    </div>
                  ) : null}
                </div>
                {activeFilter === colKey ? (
                  <DataTableColumnFilter
                    column={col}
                    isDateType={isDateType}
                    filterState={filterState}
                    filterOptions={filterOptions}
                    filterSearch={filterSearch}
                    setFilterSearch={setFilterSearch}
                    updateFilter={updateFilter}
                    setActiveFilter={setActiveFilter}
                    isNearRightEdge={isNearRightEdge}
                    filterMenuPlacement={filterMenuPlacement}
                    activeFilterRef={activeFilterRef}
                  />
                ) : null}
                <Button
                  variant="native"
                  className="resizeHandle"
                  type="button"
                  aria-label={`Resize ${col.label || colKey}`}
                  onMouseDown={(e) => beginResize(e, col)}
                />
              </th>
            );
          })}
        </tr>
      </thead>
    </>
  );
}
