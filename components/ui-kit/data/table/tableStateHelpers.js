// components/ui-kit/data/table/tableStateHelpers.js

export const DEFAULT_WIDTH = 160;
export const MIN_WIDTH = 120;
export const SKELETON_ROWS = 8;
export const COMPACT_WIDTH = 130;
export const ACTIONS_WIDTH = 80;
export const SERIAL_WIDTH = 56;
export const DEFAULT_GET_ROW_ID = (row) => (row ? (row.id ?? row._id ?? row.code ?? row.key ?? row.uuid ?? '') : '');
export const PAGE_SIZE_OPTIONS = [20, 30, 50];

export function getStoredPageSize(key, fallback) {
  if (typeof window === 'undefined' || !key) return fallback;
  const value = Number(window.localStorage.getItem(key));
  return PAGE_SIZE_OPTIONS.includes(value) ? value : fallback;
}

export function computeNextFilterState(current, key, value, isMulti = false) {
  const next = { ...current };
  if (!value || value === 'All' || (typeof value === 'object' && !value.date && !value.from && !value.to)) {
    if (Array.isArray(value)) {
      if (value.length) next[key] = value;
      else delete next[key];
      return next;
    }
    delete next[key];
    return next;
  }
  if (typeof value === 'object' && (value.date || value.from || value.to)) {
    next[key] = value;
    return next;
  }
  if (isMulti) {
    const cur = Array.isArray(current[key]) ? current[key] : (current[key] && current[key] !== 'All' ? [current[key]] : []);
    const exists = cur.some((v) => String(v).toLowerCase() === String(value).toLowerCase());
    const upd = exists ? cur.filter((v) => String(v).toLowerCase() !== String(value).toLowerCase()) : [...cur, value];
    if (!upd.length) delete next[key];
    else next[key] = upd;
    return next;
  }
  next[key] = value;
  return next;
}

export function computeNextSort(current, column) {
  if (column.sortable === false) return current;
  const colKey = column.key || column.field;
  if (!current || current.key !== colKey) return { key: colKey, direction: 'asc' };
  if (current.direction === 'asc') return { key: colKey, direction: 'desc' };
  return null;
}

export function computeNextRowSelection(selectedIds = [], id) {
  const selectedSet = new Set(selectedIds.map(String));
  const next = selectedSet.has(id) ? selectedIds.filter((item) => String(item) !== id) : [...selectedIds, id];
  return Array.from(new Set(next.map(String)));
}

export function computeNextPageSelection(selectedIds = [], pagedRowIds = [], allSelected = false) {
  if (!pagedRowIds.length) return selectedIds.map(String);
  const next = allSelected
    ? selectedIds.filter((id) => !pagedRowIds.includes(String(id)))
    : [...selectedIds, ...pagedRowIds];
  return Array.from(new Set(next.map(String)));
}
