// components/ui-kit/data/table/DataTableBody.js
import React from 'react';
import DataTableRow from './DataTableRow';
import { SKELETON_ROWS, DEFAULT_GET_ROW_ID } from './tableStateHelpers';

export default function DataTableBody({
  hasVisibleColumns,
  emptyMessage,
  loading,
  fetching,
  pageSize = 20,
  showSerialColumn,
  showActionsColumn,
  showSelectionColumn,
  visibleColumns = [],
  pagedRows = [],
  pageStart = 1,
  getRowId = DEFAULT_GET_ROW_ID,
  columns = [],
  selectedIdSet,
  toggleRowSelection,
  renderActions,
  actions,
  compactRows,
  tableResponsiveMode,
  visibleRows = [],
  emptyText = 'No records found.',
  renderExpandedRow,
  isRowExpanded,
}) {
  const resolveRowId = typeof getRowId === 'function' ? getRowId : DEFAULT_GET_ROW_ID;

  return (
    <tbody>
      {!hasVisibleColumns ? (
        <tr>
          <td className="emptyTableCell" colSpan={1}>
            {emptyMessage}
          </td>
        </tr>
      ) : loading || fetching ? (
        Array.from({ length: Math.min(SKELETON_ROWS, pageSize) }).map((_, rowIndex) => (
          <tr key={`skeleton-${rowIndex}`}>
            {showActionsColumn ? (
              <td data-label="Actions" className="actionsCell">
                <span className="skeletonDot" />
              </td>
            ) : null}
            {showSerialColumn ? (
              <td data-label="Sl No" className="serialCell">
                <span className="serialNumberLabel">
                  <span className="skeletonDot" />
                </span>
              </td>
            ) : null}
            {visibleColumns.map((column) => {
              const colKey = column.key || column.field;
              return (
                <td key={colKey} data-label={column.label || column.headerName || colKey}>
                  <span className="skeletonCell" />
                </td>
              );
            })}
          </tr>
        ))
      ) : (
        pagedRows.map((row, rowIndex) => {
          const rowKey = `${String(resolveRowId(row) || 'row')}-${pageStart + rowIndex}`;
          const isExpanded = Boolean(isRowExpanded?.(row));
          return (
            <React.Fragment key={rowKey}>
              <DataTableRow
                row={row}
                rowIndex={rowIndex}
                pageStart={pageStart}
                columns={columns}
                visibleColumns={visibleColumns}
                showSerialColumn={showSerialColumn}
                showActionsColumn={showActionsColumn}
                showSelectionColumn={showSelectionColumn}
                getRowId={resolveRowId}
                selectedIdSet={selectedIdSet}
                toggleRowSelection={toggleRowSelection}
                renderActions={renderActions}
                actions={actions}
                compactRows={compactRows}
                tableResponsiveMode={tableResponsiveMode}
              />
              {isExpanded ? (
                <tr className="dataTableExpandedRow">
                  <td
                    colSpan={
                      visibleColumns.length +
                      (showSerialColumn ? 1 : 0) +
                      (showActionsColumn ? 1 : 0) +
                      (showSelectionColumn ? 1 : 0)
                    }
                  >
                    {renderExpandedRow?.(row)}
                  </td>
                </tr>
              ) : null}
            </React.Fragment>
          );
        })
      )}
    </tbody>
  );
}
