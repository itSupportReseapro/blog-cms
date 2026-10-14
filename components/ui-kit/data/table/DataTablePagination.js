// components/ui-kit/data/table/DataTablePagination.js
import React from 'react';
import Button from '@/components/ui-kit/actions/Button';
import { footerArrow } from '@/lib/ui/tableIcons';
import { PAGE_SIZE_OPTIONS } from './useDataTableState';

export default function DataTablePagination({
  compactRows,
  setCompactRows,
  remotePagination,
  totalRowCount,
  visibleRowCount,
  pageStart,
  pageEnd,
  currentPage,
  totalPages,
  setPage,
  pageSize,
  updatePageSize,
  pageSizeOptions = PAGE_SIZE_OPTIONS,
}) {
  const arrowSrc = typeof footerArrow === 'string' ? footerArrow : footerArrow?.src;

  return (
    <div className="tableFooter">
      <div className="footerStatusControls">
        <label className="tableCompactToggle">
          <input
            type="checkbox"
            checked={compactRows}
            onChange={(e) => setCompactRows(e.target.checked)}
          />
          <span className="toggleSlider" aria-hidden="true" />
          <span className="toggleLabel">Compact</span>
        </label>
        <strong className="paginationTotal">
          {remotePagination
            ? `Total: ${totalRowCount}`
            : `Total: ${visibleRowCount}${visibleRowCount !== totalRowCount ? ` / ${totalRowCount}` : ''}`}
        </strong>
        <em className="paginationSummary">
          Showing {pageStart}-{pageEnd} of {totalRowCount} Items
        </em>
      </div>

      <div className="paginationControl">
        <div className="paginationNav">
          <Button
            variant="native"
            className="paginationIconBtn paginationPrevBtn"
            aria-label="Previous page"
            title="Previous page"
            disabled={currentPage === 1}
            onClick={() => setPage((val) => Math.max(1, val - 1))}
          >
            <i
              className="paginationDropdownArrow"
              style={{ '--pagination-arrow-image': `url(${arrowSrc})` }}
              aria-hidden="true"
            />
            <span>Prev</span>
          </Button>
          <span className="paginationCurrentPage">{currentPage}</span>
          <Button
            variant="native"
            className="paginationIconBtn paginationNextBtn"
            aria-label="Next page"
            title="Next page"
            disabled={currentPage === totalPages || totalPages === 0}
            onClick={() => setPage((val) => Math.min(totalPages, val + 1))}
          >
            <span>Next</span>
            <i
              className="paginationDropdownArrow"
              style={{ '--pagination-arrow-image': `url(${arrowSrc})` }}
              aria-hidden="true"
            />
          </Button>
        </div>
      </div>

      <div className="pageSizeControl">
        <span>Items per Page</span>
        <div className="footerPageSizeSelect">
          <select
            className="selectInput compactSelect"
            value={pageSize}
            onChange={(e) => updatePageSize(e.target.value)}
          >
            {(pageSizeOptions || PAGE_SIZE_OPTIONS).map((size) => (
              <option key={size} value={size}>
                {size}
              </option>
            ))}
          </select>
          <i
            className="footerPageSizeArrow"
            style={{ '--footer-arrow-image': `url(${arrowSrc})` }}
            aria-hidden="true"
          />
        </div>
      </div>
    </div>
  );
}
