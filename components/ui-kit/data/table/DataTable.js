// components/ui-kit/data/table/DataTable.js
'use client';

import React, { useRef } from 'react';
import { useDataTableState, ACTIONS_WIDTH, SERIAL_WIDTH, DEFAULT_WIDTH, COMPACT_WIDTH } from './useDataTableState';
import DataTableToolbar, { formatFilterChipValue } from './DataTableToolbar';
import DataTableHeader from './DataTableHeader';
import DataTableBody from './DataTableBody';
import DataTablePagination from './DataTablePagination';
import { DEFAULT_GET_ROW_ID } from './tableStateHelpers';
import './jms-table.css';

export default function DataTable(props = {}) {
  const {
    title,
    toolbarLeft,
    columns: rawColumns = [],
    renderActions,
    actions,
    headerAction,
    emptyText = 'No records found.',
    selectable = false,
    onSearchChange,
    searchPlaceholder,
    fetching = false,
    loading: explicitLoading,
    isLoading,
    topbarActions = null,
    dockControlsToWorkspace = false,
    responsiveMode = 'scroll',
    tourTarget,
    remotePagination = false,
    pageSizeOptions,
    showFooter = true,
  } = props;

  const tableResponsiveMode = ['scroll', 'collapse', 'cards'].includes(responsiveMode) ? responsiveMode : 'scroll';
  const state = useDataTableState(props);
  const tableViewportRef = useRef(null);

  const {
    columns,
    search,
    setSearch,
    filterState,
    sort,
    pageSize,
    columnWidths,
    setColumnWidths,
    fitToView,
    setFitToView,
    compactRows,
    setCompactRows,
    filterSearch,
    setFilterSearch,
    columnPickerOpen,
    setColumnPickerOpen,
    activeFilter,
    setActiveFilter,
    filterMenuPlacement,
    hiddenColumns,
    loading: stateLoading,
    columnPickerRef,
    activeFilterRef,
    visibleColumns,
    filterOptions,
    visibleRows,
    totalRowCount,
    visibleRowCount,
    currentPage,
    totalPages,
    pagedRows,
    pageStart,
    pageEnd,
    setPage,
    selectedIdSet,
    allPagedSelected,
    somePagedSelected,
    handleSort,
    updateFilter,
    clearTableState,
    updatePageSize,
    toggleColumn,
    toggleRowSelection,
    togglePageSelection,
    showAllColumns,
    hideAllColumns,
    fitColumnsToView,
    selectedCount,
    clearSelection,
  } = state;

  const loading = explicitLoading ?? isLoading ?? stateLoading ?? false;

  const activeFilterChips = Object.entries(filterState || {}).map(([key, value]) => {
    const col = columns.find((item) => (item.key || item.field) === key);
    return { key, label: col?.label || col?.headerName || key, displayValue: formatFilterChipValue(value) };
  });

  const hasVisibleColumns = visibleColumns.length > 0;
  const showActionsColumn = Boolean((renderActions || (actions && actions.length > 0)) && hasVisibleColumns);
  const showSelectionColumn = Boolean(selectable && hasVisibleColumns);
  const showSerialColumn = hasVisibleColumns;
  const totalColumnCount = visibleColumns.length + (showActionsColumn ? 1 : 0) + (showSerialColumn ? 1 : 0);
  const fitColumnWidth = totalColumnCount > 0 ? `${100 / totalColumnCount}%` : '100%';
  const distributedWidth = totalColumnCount > 0 && totalColumnCount <= 6 ? `${100 / totalColumnCount}%` : DEFAULT_WIDTH;
  const shouldFitToView = fitToView ?? totalColumnCount <= 6;

  const fixedColumnsWidth = visibleColumns.reduce((sum, col) => {
    const colKey = col.key || col.field;
    const width = columnWidths[colKey] || (typeof col.width === 'number' ? col.width : COMPACT_WIDTH);
    return sum + width;
  }, (showActionsColumn ? ACTIONS_WIDTH : 0) + (showSerialColumn ? SERIAL_WIDTH : 0));

  const tableMinWidth = hasVisibleColumns
    ? (shouldFitToView ? '100%' : `max(100%, ${Math.max(680, fixedColumnsWidth)}px)`)
    : 520;
  const emptyMessage = hasVisibleColumns ? emptyText : 'No columns selected. Use the columns button to show table fields.';

  function handlePageSizeChange(nextPageSize) {
    tableViewportRef.current?.scrollTo({ top: 0, left: 0, behavior: 'auto' });
    updatePageSize(nextPageSize);
  }

  return (
    <div
      className={`tableCard sharedDataTable tableViewportContained ${compactRows ? 'compactTableRows' : 'wrappedTableRows'}`}
      data-responsive-mode={tableResponsiveMode}
      data-tour={tourTarget}
    >
      <DataTableToolbar
        title={title}
        toolbarLeft={toolbarLeft}
        search={search}
        setSearch={setSearch}
        onSearchChange={onSearchChange}
        searchPlaceholder={searchPlaceholder}
        hasSearch={Boolean((search || '').trim())}
        setPage={setPage}
        hasFilterOrSort={Object.keys(filterState || {}).length > 0 || Boolean(sort) || hiddenColumns.length > 0}
        clearTableState={clearTableState}
        fitColumnsToView={fitColumnsToView}
        columnPickerRef={columnPickerRef}
        columnPickerOpen={columnPickerOpen}
        setColumnPickerOpen={setColumnPickerOpen}
        showAllColumns={showAllColumns}
        hideAllColumns={hideAllColumns}
        columns={columns}
        hiddenColumns={hiddenColumns}
        toggleColumn={toggleColumn}
        dockControlsToWorkspace={dockControlsToWorkspace}
        headerAction={headerAction}
        topbarActions={topbarActions}
        activeFilterChips={activeFilterChips}
        updateFilter={updateFilter}
      />

      {showSelectionColumn && selectedCount > 0 ? (
        <div className="selectionBanner" role="status">
          <span>{selectedCount} selected.</span>
          <button type="button" className="selectionBannerAction" onClick={clearSelection}>
            Clear selection
          </button>
        </div>
      ) : null}

      <div
        ref={tableViewportRef}
        className={`responsiveTable viewportTable frozenActionsTable${showActionsColumn ? ' hasActionsColumn' : ''}${showSelectionColumn ? ' hasRowSelection' : ''}`}
      >
        <table style={{ width: tableMinWidth, minWidth: tableMinWidth, maxWidth: 'none' }}>
          <DataTableHeader
            title={title}
            visibleColumns={visibleColumns}
            showSerialColumn={showSerialColumn}
            showActionsColumn={showActionsColumn}
            showSelectionColumn={showSelectionColumn}
            columnWidths={columnWidths}
            setColumnWidths={setColumnWidths}
            setFitToView={setFitToView}
            shouldFitToView={shouldFitToView}
            fitColumnWidth={fitColumnWidth}
            distributedWidth={distributedWidth}
            totalColumnCount={totalColumnCount}
            tableResponsiveMode={tableResponsiveMode}
            allPagedSelected={allPagedSelected}
            somePagedSelected={somePagedSelected}
            togglePageSelection={togglePageSelection}
            sort={sort}
            handleSort={handleSort}
            filterState={filterState}
            filterOptions={filterOptions}
            activeFilter={activeFilter}
            setActiveFilter={setActiveFilter}
            filterSearch={filterSearch}
            setFilterSearch={setFilterSearch}
            updateFilter={updateFilter}
            filterMenuPlacement={filterMenuPlacement}
            activeFilterRef={activeFilterRef}
          />
          <DataTableBody
            hasVisibleColumns={hasVisibleColumns}
            emptyMessage={emptyMessage}
            loading={loading}
            fetching={fetching}
            pageSize={pageSize}
            showSerialColumn={showSerialColumn}
            showActionsColumn={showActionsColumn}
            showSelectionColumn={showSelectionColumn}
            visibleColumns={visibleColumns}
            pagedRows={pagedRows}
            pageStart={pageStart}
            getRowId={state.getRowId || props.getRowId || DEFAULT_GET_ROW_ID}
            columns={columns}
            selectedIdSet={selectedIdSet}
            toggleRowSelection={toggleRowSelection}
            renderActions={renderActions}
            actions={actions}
            compactRows={compactRows}
            tableResponsiveMode={tableResponsiveMode}
            visibleRows={visibleRows}
            emptyText={emptyText}
            renderExpandedRow={props.renderExpandedRow}
            isRowExpanded={props.isRowExpanded}
          />
        </table>
        {hasVisibleColumns && !loading && !fetching && !visibleRows.length ? (
          <div className="emptyState">{emptyText}</div>
        ) : null}
      </div>

      {showFooter ? (
        <DataTablePagination
          compactRows={compactRows}
          setCompactRows={setCompactRows}
          remotePagination={remotePagination}
          totalRowCount={totalRowCount}
          visibleRowCount={visibleRowCount}
          pageStart={pageStart}
          pageEnd={pageEnd}
          currentPage={currentPage}
          totalPages={totalPages}
          setPage={setPage}
          pageSize={pageSize}
          updatePageSize={handlePageSizeChange}
          pageSizeOptions={pageSizeOptions}
        />
      ) : null}
    </div>
  );
}
