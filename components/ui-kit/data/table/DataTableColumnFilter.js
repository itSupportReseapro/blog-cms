// components/ui-kit/data/table/DataTableColumnFilter.js
import React, { useEffect, useMemo, useState } from 'react';
import { searchIcon } from '@/lib/ui/tableIcons';
import { TableDateCalendarFilter } from './TableDateCalendarFilter';

export { TableDateCalendarFilter };

export default function DataTableColumnFilter({
  column,
  isDateType,
  filterState = {},
  filterOptions = {},
  filterSearch,
  setFilterSearch,
  updateFilter,
  setActiveFilter,
  isNearRightEdge,
  filterMenuPlacement,
  activeFilterRef,
}) {
  const colKey = column.key || column.field;
  const currentValue = filterState[colKey];
  const [pendingValues, setPendingValues] = useState(() =>
    Array.isArray(currentValue) ? currentValue : currentValue && currentValue !== 'All' ? [currentValue] : []
  );

  const options = useMemo(
    () =>
      (filterOptions[colKey] || ['All']).filter((opt) =>
        String(opt).toLowerCase().includes((filterSearch || '').trim().toLowerCase())
      ),
    [colKey, filterOptions, filterSearch]
  );

  const selectableOptions = useMemo(
    () => (filterOptions[colKey] || []).filter((option) => option !== 'All'),
    [colKey, filterOptions]
  );

  const needsWideFilterCard = useMemo(
    () => selectableOptions.some((option) => String(option).length > 35),
    [selectableOptions]
  );

  const allOptionsSelected =
    selectableOptions.length > 0 &&
    selectableOptions.every((option) =>
      pendingValues.some((value) => String(value).toLowerCase() === String(option).toLowerCase())
    );

  useEffect(() => {
    setPendingValues(
      Array.isArray(currentValue) ? currentValue : currentValue && currentValue !== 'All' ? [currentValue] : []
    );
  }, [colKey, currentValue]);

  function isSelected(option) {
    return pendingValues.some((value) => String(value).toLowerCase() === String(option).toLowerCase());
  }

  function toggleOption(option) {
    if (option === 'All') {
      setPendingValues(() => (allOptionsSelected ? [] : selectableOptions));
      return;
    }
    setPendingValues((current) =>
      current.some((value) => String(value).toLowerCase() === String(option).toLowerCase())
        ? current.filter((value) => String(value).toLowerCase() !== String(option).toLowerCase())
        : [...current, option]
    );
  }

  function closeFilter() {
    setFilterSearch('');
    setActiveFilter(null);
  }

  function applyFilter() {
    updateFilter(colKey, pendingValues);
  }

  const searchIconSrc = typeof searchIcon === 'string' ? searchIcon : searchIcon?.src;

  return (
    <div
      className={`columnFilterMenu ${needsWideFilterCard ? 'wideFilterCard' : ''} ${isDateType ? 'dateFilterCalendarMenu' : ''} ${isNearRightEdge || filterMenuPlacement === 'right' ? 'rightAlignFilterMenu' : ''}`}
      ref={activeFilterRef}
    >
      {isDateType ? (
        <TableDateCalendarFilter
          column={column}
          currentValue={filterState[colKey]}
          onSelectDate={(val) => updateFilter(colKey, val)}
          onClear={() => updateFilter(colKey, 'All')}
          availableDates={filterOptions[colKey] || []}
        />
      ) : (
        <>
          <div className="filterCardHeader">
            <strong>Filter</strong>
            <button
              className="filterCardClose"
              type="button"
              aria-label="Close filter"
              onClick={closeFilter}
            >
              ✕
            </button>
          </div>
          <div className="customSelectSearch filterCardSearch">
            <input
              type="text"
              autoFocus
              value={filterSearch || ''}
              onChange={(e) => setFilterSearch(e.target.value)}
              placeholder="Search here..."
            />
            {searchIconSrc ? (
              <img src={searchIconSrc} alt="" aria-hidden="true" />
            ) : (
              <span className="searchFallbackIcon" aria-hidden="true">🔍</span>
            )}
          </div>
          <div className="filterOptionList">
            {options.map((opt, idx) => {
              const allOption = opt === 'All';
              const checked = allOption ? pendingValues.length === 0 || allOptionsSelected : isSelected(opt);
              return (
                <label className="filterCardOption" key={`${opt}-${idx}`} title={String(opt)}>
                  <input type="checkbox" checked={checked} onChange={() => toggleOption(opt)} />
                  <span className="filterOptionText">{opt}</span>
                </label>
              );
            })}
          </div>
          <div className="filterCardFooter">
            <button className="filterCardCancel" type="button" onClick={closeFilter}>
              Cancel
            </button>
            <button className="filterCardApply" type="button" onClick={applyFilter}>
              Apply
            </button>
          </div>
        </>
      )}
    </div>
  );
}
