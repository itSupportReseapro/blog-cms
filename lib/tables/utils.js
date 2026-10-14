// lib/tables/utils.js
export function normalizeDateValue(value) {
  if (!value && value !== 0) return '';
  if (value instanceof Date) {
    if (Number.isNaN(value.getTime())) return '';
    const y = value.getFullYear();
    const m = String(value.getMonth() + 1).padStart(2, '0');
    const d = String(value.getDate()).padStart(2, '0');
    return `${y}-${m}-${d}`;
  }
  const text = String(value).trim();
  if (!text) return '';
  const ymd = text.match(/^(\d{4})[-/](\d{1,2})[-/](\d{1,2})/);
  if (ymd) {
    return `${ymd[1]}-${ymd[2].padStart(2, '0')}-${ymd[3].padStart(2, '0')}`;
  }
  const dmy = text.match(/^(\d{1,2})[-/](\d{1,2})[-/](\d{4})/);
  if (dmy) {
    return `${dmy[3]}-${dmy[2].padStart(2, '0')}-${dmy[1].padStart(2, '0')}`;
  }
  const dmy2 = text.match(/^(\d{1,2})[-/](\d{1,2})[-/](\d{2})$/);
  if (dmy2) {
    const yr = Number(dmy2[3]) > 50 ? `19${dmy2[3]}` : `20${dmy2[3]}`;
    return `${yr}-${dmy2[2].padStart(2, '0')}-${dmy2[1].padStart(2, '0')}`;
  }
  const num = Number(text);
  const date = !Number.isNaN(num) && text.length >= 10 ? new Date(num) : new Date(text);
  if (!Number.isNaN(date.getTime())) {
    const y = date.getFullYear();
    const m = String(date.getMonth() + 1).padStart(2, '0');
    const d = String(date.getDate()).padStart(2, '0');
    return `${y}-${m}-${d}`;
  }
  return '';
}

export function getValue(row, accessor) {
  if (typeof accessor === 'function') return accessor(row);
  return String(accessor)
    .split('.')
    .reduce((value, key) => (value && value[key] !== undefined ? value[key] : ''), row);
}

export function applyTableState(rows = [], columns = [], { search = '', filters = {}, sort = null } = {}) {
  const safeRows = Array.isArray(rows) ? rows : [];
  const safeColumns = Array.isArray(columns) ? columns : [];
  const searchableColumns = safeColumns.filter((column) => column.searchable !== false);
  const normalizedSearch = (search || '').trim().toLowerCase();

  let output = safeRows.filter((row) => {
    const matchesSearch = !normalizedSearch
      ? true
      : searchableColumns.some((column) => String(getValue(row, column.accessor || column.key || column.field)).toLowerCase().includes(normalizedSearch));

    const matchesFilters = Object.entries(filters || {}).every(([key, value]) => {
      if (!value || value === 'All') return true;
      if (Array.isArray(value)) {
        if (!value.length || value.includes('All')) return true;
      }
      const column = safeColumns.find((item) => (item.key || item.field) === key);
      if (!column) return true;
      const rawVal = getValue(row, column.accessor || column.key || column.field);
      if (Array.isArray(value)) {
        return value.some((v) => String(rawVal).toLowerCase() === String(v).toLowerCase());
      }
      if (typeof value === 'object' && value !== null) {
        if (value.type === 'single' && value.date) {
          const rowDateStr = normalizeDateValue(rawVal);
          return rowDateStr === value.date;
        }
        if (value.type === 'range') {
          const rowDateStr = normalizeDateValue(rawVal);
          if (!rowDateStr) return false;
          if (value.from && rowDateStr < value.from) return false;
          if (value.to && rowDateStr > value.to) return false;
          return true;
        }
        if (value.date) {
          const rowDateStr = normalizeDateValue(rawVal);
          return rowDateStr === value.date;
        }
      }
      return String(rawVal).toLowerCase() === String(value).toLowerCase();
    });

    return matchesSearch && matchesFilters;
  });

  if (sort?.key) {
    const column = safeColumns.find((item) => (item.key || item.field) === sort.key);
    if (column) {
      output = [...output].sort((a, b) => {
        const aValue = getValue(a, column.accessor || column.key || column.field);
        const bValue = getValue(b, column.accessor || column.key || column.field);
        const aNumber = Number(aValue);
        const bNumber = Number(bValue);
        const direction = sort.direction === 'desc' ? -1 : 1;

        if (!Number.isNaN(aNumber) && !Number.isNaN(bNumber)) {
          return (aNumber - bNumber) * direction;
        }
        return String(aValue ?? '').localeCompare(String(bValue ?? ''), undefined, {
          numeric: true,
          sensitivity: 'base',
        }) * direction;
      });
    }
  }

  return output;
}

export function uniqueOptions(rows = [], accessor) {
  const safeRows = Array.isArray(rows) ? rows : [];
  if (!accessor) return ['All'];
  return ['All', ...Array.from(new Set(safeRows.map((row) => getValue(row, accessor)).filter(Boolean))).sort((a, b) => String(a).localeCompare(String(b), undefined, { numeric: true }))];
}
