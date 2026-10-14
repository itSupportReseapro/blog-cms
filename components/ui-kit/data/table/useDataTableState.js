// components/ui-kit/data/table/useDataTableState.js
import { useState, useRef, useEffect, useMemo } from 'react';
import { applyTableState, uniqueOptions } from '@/lib/tables/utils';
import {
  DEFAULT_WIDTH,
  MIN_WIDTH,
  COMPACT_WIDTH,
  ACTIONS_WIDTH,
  SERIAL_WIDTH,
  DEFAULT_GET_ROW_ID,
  PAGE_SIZE_OPTIONS,
  getStoredPageSize,
  computeNextFilterState,
  computeNextSort,
  computeNextRowSelection,
  computeNextPageSelection,
} from './tableStateHelpers';

function useOutsideClick(ref, handler) {
  useEffect(() => {
    function listener(event) {
      if (!ref.current || ref.current.contains(event.target)) return;
      handler(event);
    }
    document.addEventListener('mousedown', listener);
    document.addEventListener('touchstart', listener);
    return () => {
      document.removeEventListener('mousedown', listener);
      document.removeEventListener('touchstart', listener);
    };
  }, [ref, handler]);
}

export { DEFAULT_WIDTH, MIN_WIDTH, COMPACT_WIDTH, ACTIONS_WIDTH, SERIAL_WIDTH, PAGE_SIZE_OPTIONS };

export function useDataTableState(props = {}) {
  const {
    rows: rawRows = [],
    data: rawData,
    columns: rawColumns = [],
    filters = [],
    selectable = false,
    selectedRowIds,
    onSelectionChange,
    getRowId = DEFAULT_GET_ROW_ID,
    initialPageSize = 20,
    pageSizeStorageKey = '',
    remoteSearch = false,
    searchValue: controlledSearch,
    filterState: controlledFilterState,
    onFilterChange,
    sort: controlledSort,
    onSortChange,
    visibleColumns: controlledVisibleColumns,
    onVisibleColumnsChange,
    onResetPreferences,
    remotePagination = false,
    page: controlledPage,
    totalRowCount: remoteTotalRowCount,
    onPageChange,
    onPageSizeChange,
  } = props;

  const rows = Array.isArray(rawData) ? rawData : Array.isArray(rawRows) ? rawRows : [];

  const columns = useMemo(() => {
    return (rawColumns || []).map((col, index) => {
      const key = col.key || col.field || col.id || `col_${index}`;
      const label = col.label !== undefined ? col.label : col.headerName !== undefined ? col.headerName : key;
      const accessor = col.accessor || col.field || key;
      return {
        ...col,
        key,
        label,
        accessor,
      };
    });
  }, [rawColumns]);

  const [internalSearch, setInternalSearch] = useState('');
  const search = controlledSearch !== undefined ? controlledSearch : internalSearch;
  const setSearch = (val) => {
    setInternalSearch(val);
    props.onSearchChange?.(val);
  };

  const [internalFilterState, setInternalFilterState] = useState({});
  const filterState = controlledFilterState !== undefined ? controlledFilterState : internalFilterState;
  const setFilterState = (updater) => {
    const next = typeof updater === 'function' ? updater(filterState) : updater;
    if (onFilterChange) onFilterChange(next);
    else setInternalFilterState(next);
  };

  const [internalSort, setInternalSort] = useState(null);
  const sort = controlledSort !== undefined ? controlledSort : internalSort;
  const setSort = (updater) => {
    const next = typeof updater === 'function' ? updater(sort) : updater;
    if (onSortChange) onSortChange(next);
    else setInternalSort(next);
  };

  const [internalSelectedRowIds, setInternalSelectedRowIds] = useState([]);
  const [internalPage, setInternalPage] = useState(1);
  const [pageSize, setPageSize] = useState(() => getStoredPageSize(pageSizeStorageKey, Number(initialPageSize) || 20));
  const [columnWidths, setColumnWidths] = useState({});
  const [fitToView, setFitToView] = useState(null);
  const [compactRows, setCompactRows] = useState(true);
  const [filterSearch, setFilterSearch] = useState('');
  const [columnPickerOpen, setColumnPickerOpen] = useState(false);
  const [activeFilter, setActiveFilter] = useState(null);
  const [filterMenuPlacement, setFilterMenuPlacement] = useState('left');
  const [hiddenColumns, setHiddenColumns] = useState([]);
  const [loading, setLoading] = useState(false);

  const columnPickerRef = useRef(null);
  const activeFilterRef = useRef(null);
  const initialPageSizeRef = useRef(true);

  useEffect(() => {
    if (!activeFilter || !activeFilterRef.current) return;
    const rect = activeFilterRef.current.getBoundingClientRect();
    setFilterMenuPlacement(rect.right > (typeof window !== 'undefined' ? window.innerWidth : 1200) - 20 ? 'right' : 'left');
  }, [activeFilter]);

  useEffect(() => {
    if (initialPageSizeRef.current) {
      initialPageSizeRef.current = false;
      return;
    }
    setPageSize(Number(initialPageSize) || 20);
    setInternalPage(1);
  }, [initialPageSize]);

  useEffect(() => {
    if (pageSizeStorageKey && typeof window !== 'undefined') {
      setPageSize(getStoredPageSize(pageSizeStorageKey, Number(initialPageSize) || 20));
      setInternalPage(1);
    }
  }, [pageSizeStorageKey, initialPageSize]);

  useEffect(() => {
    if (pageSizeStorageKey && typeof window !== 'undefined') {
      window.localStorage.setItem(pageSizeStorageKey, String(pageSize));
    }
  }, [pageSize, pageSizeStorageKey]);

  useEffect(() => {
    if (remotePagination && onPageSizeChange && pageSize !== Number(initialPageSize)) {
      onPageSizeChange(pageSize);
    }
  }, [remotePagination, pageSize, initialPageSize, onPageSizeChange]);

  useOutsideClick(columnPickerRef, () => setColumnPickerOpen(false));
  useOutsideClick(activeFilterRef, () => setActiveFilter(null));

  const filterableColumns = useMemo(
    () => columns.filter((col) => col.filterable !== false && col.accessor),
    [columns]
  );

  const effectiveHiddenColumns = useMemo(() => {
    if (Array.isArray(controlledVisibleColumns) && controlledVisibleColumns.length > 0) {
      return columns.filter((col) => !controlledVisibleColumns.includes(col.key)).map((col) => col.key);
    }
    return hiddenColumns;
  }, [controlledVisibleColumns, columns, hiddenColumns]);

  const visibleColumns = useMemo(
    () => columns.filter((col) => !effectiveHiddenColumns.includes(col.key)),
    [columns, effectiveHiddenColumns]
  );

  const filterOptions = useMemo(() => {
    const map = {};
    filterableColumns.forEach((col) => {
      const explicit = filters.find((f) => f.key === col.key);
      const raw = explicit?.options || uniqueOptions(rows, explicit?.accessor || col.accessor);
      map[col.key] = Array.from(new Set(raw));
    });
    return map;
  }, [filterableColumns, filters, rows]);

  const visibleRows = useMemo(
    () =>
      applyTableState(rows, columns, {
        search: remoteSearch ? '' : search,
        filters: filterState,
        sort,
      }),
    [rows, columns, search, filterState, sort, remoteSearch]
  );

  const totalRowCount = remotePagination ? (Number(remoteTotalRowCount) || rows.length) : rows.length;
  const visibleRowCount = visibleRows.length;
  const page = remotePagination ? Math.max(1, Number(controlledPage) || 1) : internalPage;
  const totalPages = remotePagination
    ? Math.max(1, Math.ceil(totalRowCount / pageSize))
    : Math.max(1, Math.ceil(visibleRows.length / pageSize));
  const currentPage = Math.min(page, totalPages);
  const remoteReturnedFullList = remotePagination && visibleRows.length > pageSize;
  const pagedRows = remotePagination && !remoteReturnedFullList
    ? visibleRows
    : visibleRows.slice((currentPage - 1) * pageSize, currentPage * pageSize);
  const pageStart = remotePagination
    ? (pagedRows.length ? (currentPage - 1) * pageSize + 1 : 0)
    : (visibleRowCount ? (currentPage - 1) * pageSize + 1 : 0);
  const pageEnd = remotePagination
    ? (pagedRows.length ? pageStart + pagedRows.length - 1 : 0)
    : (visibleRowCount ? Math.min(currentPage * pageSize, visibleRowCount) : 0);

  function setPage(updater) {
    if (remotePagination) {
      onPageChange?.(Math.max(1, Math.min(typeof updater === 'function' ? updater(currentPage) : updater, totalPages)));
    } else {
      setInternalPage(updater);
    }
  }

  const activeSelectedRowIds = onSelectionChange ? selectedRowIds : internalSelectedRowIds;
  const selectedIdSet = useMemo(() => new Set((activeSelectedRowIds || []).map(String)), [activeSelectedRowIds]);
  const selectableRowIds = useMemo(() => pagedRows.map((row) => String(getRowId(row))).filter(Boolean), [pagedRows, getRowId]);
  const allRowIds = useMemo(() => visibleRows.map((row) => String(getRowId(row))).filter(Boolean), [visibleRows, getRowId]);
  const allPagedSelected = Boolean(selectable && selectableRowIds.length && selectableRowIds.every((id) => selectedIdSet.has(id)));
  const somePagedSelected = Boolean(selectable && selectableRowIds.some((id) => selectedIdSet.has(id)));
  const allRowsSelected = Boolean(selectable && allRowIds.length && allRowIds.every((id) => selectedIdSet.has(id)));
  const otherPagesRowCount = remotePagination ? 0 : Math.max(0, allRowIds.length - selectableRowIds.length);
  const selectedCount = selectedIdSet.size;

  const updateSelection = (nextIds) => {
    if (onSelectionChange) onSelectionChange(nextIds);
    else setInternalSelectedRowIds(nextIds);
  };

  return {
    getRowId,
    rows,
    columns,
    search,
    setSearch,
    filterState,
    setFilterState,
    sort,
    setSort,
    pageSize,
    setPageSize,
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
    setHiddenColumns,
    loading,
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
    allRowsSelected,
    otherPagesRowCount,
    selectedCount,
    selectAllRows: () => updateSelection(Array.from(new Set([...(activeSelectedRowIds || []).map(String), ...allRowIds]))),
    clearSelection: () => updateSelection([]),
    handleSort: (col) => setSort((current) => computeNextSort(current, col)),
    updateFilter: (key, val, multi = false) => {
      setPage(1);
      if (!multi) {
        setActiveFilter(null);
        setFilterSearch('');
      }
      setFilterState((cur) => computeNextFilterState(cur, key, val, multi));
    },
    clearTableState: () => {
      setSearch('');
      setFilterState({});
      setSort(null);
      setPage(1);
      setActiveFilter(null);
      onResetPreferences?.();
    },
    updatePageSize: (val) => {
      const n = Number(val);
      setPageSize(n);
      setPage(1);
      if (remotePagination) onPageSizeChange?.(n);
    },
    toggleColumn: (key) => {
      if (onVisibleColumnsChange) {
        const c = visibleColumns.map((i) => i.key);
        onVisibleColumnsChange(c.includes(key) ? c.filter((k) => k !== key) : [...c, key]);
      } else {
        setHiddenColumns((c) => (c.includes(key) ? c.filter((k) => k !== key) : [...c, key]));
      }
    },
    toggleRowSelection: (row) => {
      const id = String(getRowId(row) || '');
      if (id) updateSelection(computeNextRowSelection(activeSelectedRowIds || [], id));
    },
    togglePageSelection: () => {
      if (selectableRowIds.length) {
        updateSelection(computeNextPageSelection(activeSelectedRowIds || [], selectableRowIds, allPagedSelected));
      }
    },
    showAllColumns: () => (onVisibleColumnsChange ? onVisibleColumnsChange(columns.map((c) => c.key)) : setHiddenColumns([])),
    hideAllColumns: () => (onVisibleColumnsChange ? onVisibleColumnsChange([]) : setHiddenColumns(columns.map((c) => c.key))),
    fitColumnsToView: () => {
      setColumnWidths({});
      setFitToView(true);
    },
  };
}
