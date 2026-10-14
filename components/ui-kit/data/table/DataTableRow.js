// components/ui-kit/data/table/DataTableRow.js
import React, { isValidElement } from 'react';
import { getValue } from '@/lib/tables/utils';
import ActionMenu from '@/components/ui-kit/actions/ActionMenu';
import { DEFAULT_GET_ROW_ID } from './tableStateHelpers';

export function removeDashPlaceholders(value) {
  if (typeof value === 'string') return /^\s*[-–—]+\s*$/.test(value) ? '' : value;
  if (Array.isArray(value)) return React.Children.map(value, removeDashPlaceholders);
  if (isValidElement(value) && value.props?.children !== undefined) {
    return React.cloneElement(value, {}, removeDashPlaceholders(value.props.children));
  }
  return value;
}

export function renderCellValue(value, column) {
  if (value === null || value === undefined || value === '') return '-';
  const isDate =
    column?.type === 'date' ||
    (typeof value === 'string' && /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}/.test(value.trim()));

  if (isDate) {
    const d = new Date(value);
    if (!Number.isNaN(d.getTime())) {
      try {
        return d.toLocaleDateString('en-GB', {
          day: '2-digit',
          month: 'short',
          year: 'numeric',
        });
      } catch {
        return d.toDateString();
      }
    }
  }

  return String(value);
}

export default function DataTableRow({
  row,
  rowIndex,
  pageStart,
  columns = [],
  visibleColumns = [],
  showSerialColumn,
  showActionsColumn,
  showSelectionColumn,
  getRowId = DEFAULT_GET_ROW_ID,
  selectedIdSet,
  toggleRowSelection,
  renderActions,
  actions = [],
  compactRows,
  tableResponsiveMode,
}) {
  const resolveRowId = typeof getRowId === 'function' ? getRowId : DEFAULT_GET_ROW_ID;
  const rowId = String(resolveRowId(row) || '');

  function isCollapsedColumn(column) {
    return tableResponsiveMode === 'collapse' && (column.hideOnTablet || column.priority === 'low');
  }

  const actionsContent = typeof renderActions === 'function'
    ? renderActions(row)
    : actions && actions.length > 0
      ? <ActionMenu actions={actions} row={row} />
      : null;

  return (
    <tr key={`${rowId || 'row'}-${pageStart + rowIndex}`}>
      {showActionsColumn ? (
        <td data-label="Actions" className="actionsCell">
          {showSelectionColumn ? (
            <input
              className="serialSelectionControl"
              type="checkbox"
              aria-label={`Select ${getValue(row, columns[0]?.accessor || columns[0]?.key || columns[0]?.field) || row.id || rowId}`}
              checked={selectedIdSet ? selectedIdSet.has(rowId) : false}
              onPointerDown={(event) => event.stopPropagation()}
              onClick={(event) => event.stopPropagation()}
              onChange={() => toggleRowSelection && toggleRowSelection(row)}
            />
          ) : null}
          {actionsContent}
        </td>
      ) : null}
      {showSerialColumn ? (
        <td data-label="Sl No" className="serialCell">
          <span className="serialNumberLabel">{pageStart + rowIndex}</span>
        </td>
      ) : null}
      {visibleColumns.map((column) => {
        const colKey = column.key || column.field;
        const accessor = column.accessor || column.field || colKey;
        const rawVal = getValue(row, accessor);

        const renderedContent = column.render
          ? column.render(rawVal, row)
          : column.renderCell
            ? column.renderCell({ value: rawVal, row, field: colKey, column })
            : renderCellValue(rawVal, column);

        const safeCellValue =
          typeof renderedContent === 'object' && renderedContent !== null && !isValidElement(renderedContent)
            ? renderedContent.name || renderedContent.title || renderedContent.volume_no || renderedContent.issue_no || JSON.stringify(renderedContent)
            : renderedContent;
        const displayCellValue = removeDashPlaceholders(safeCellValue);
        const rawTooltipValue = typeof rawVal === 'string' ? rawVal : typeof displayCellValue === 'string' ? displayCellValue : '';

        return (
          <td
            key={colKey}
            data-label={column.label || column.headerName || colKey}
            className={isCollapsedColumn(column) ? 'responsiveCollapseColumn' : undefined}
            title={compactRows && rawTooltipValue ? rawTooltipValue : undefined}
          >
            <span className="compactCellText" title={compactRows && rawTooltipValue ? rawTooltipValue : undefined}>
              {displayCellValue}
            </span>
          </td>
        );
      })}
    </tr>
  );
}
