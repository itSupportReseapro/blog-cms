// components/ui-kit/data/table/TableDateCalendarFilter.js
import React, { useMemo, useState } from 'react';
import Button from '@/components/ui-kit/actions/Button';
import { normalizeDateValue } from '@/lib/tables/utils';

const MONTH_NAMES = [
  'January', 'February', 'March', 'April', 'May', 'June',
  'July', 'August', 'September', 'October', 'November', 'December'
];

export function TableDateCalendarFilter({
  column,
  currentValue,
  onSelectDate,
  onClear,
  availableDates = []
}) {
  const [filterMode, setFilterMode] = useState(() => (typeof currentValue === 'object' && currentValue?.type === 'range' ? 'range' : 'single'));

  const availableDateSet = useMemo(() => {
    const set = new Set();
    availableDates.forEach((raw) => {
      const normalized = normalizeDateValue(raw);
      if (normalized) set.add(normalized);
    });
    return set;
  }, [availableDates]);

  const initialDateObj = useMemo(() => {
    if (typeof currentValue === 'string' && currentValue !== 'All') {
      const parsed = new Date(currentValue);
      if (!Number.isNaN(parsed.getTime())) return parsed;
    }
    if (typeof currentValue === 'object' && currentValue !== null) {
      if (currentValue.date) {
        const parsed = new Date(currentValue.date);
        if (!Number.isNaN(parsed.getTime())) return parsed;
      }
      if (currentValue.from) {
        const parsed = new Date(currentValue.from);
        if (!Number.isNaN(parsed.getTime())) return parsed;
      }
    }
    if (availableDates.length > 0) {
      const valid = availableDates.find((d) => normalizeDateValue(d));
      if (valid) {
        const parsed = new Date(valid);
        if (!Number.isNaN(parsed.getTime())) return parsed;
      }
    }
    return new Date();
  }, [currentValue, availableDates]);

  const [viewYear, setViewYear] = useState(initialDateObj.getFullYear());
  const [viewMonth, setViewMonth] = useState(initialDateObj.getMonth());
  const [rangeFrom, setRangeFrom] = useState(() => (typeof currentValue === 'object' && currentValue?.type === 'range' ? currentValue.from || '' : ''));
  const [rangeTo, setRangeTo] = useState(() => (typeof currentValue === 'object' && currentValue?.type === 'range' ? currentValue.to || '' : ''));

  const selectedDateStr = useMemo(() => {
    if (typeof currentValue === 'string' && currentValue !== 'All') return normalizeDateValue(currentValue);
    if (typeof currentValue === 'object' && currentValue?.type === 'single') return currentValue.date || '';
    return '';
  }, [currentValue]);

  const prevMonth = () => (viewMonth === 0 ? (setViewMonth(11), setViewYear((y) => y - 1)) : setViewMonth((m) => m - 1));
  const nextMonth = () => (viewMonth === 11 ? (setViewMonth(0), setViewYear((y) => y + 1)) : setViewMonth((m) => m + 1));

  const daysGrid = useMemo(() => {
    const firstDayIndex = new Date(viewYear, viewMonth, 1).getDay();
    const totalDays = new Date(viewYear, viewMonth + 1, 0).getDate();
    const days = [];
    for (let i = 0; i < firstDayIndex; i++) days.push({ empty: true, key: `empty-${i}` });
    const todayStr = new Date().toISOString().slice(0, 10);
    for (let day = 1; day <= totalDays; day++) {
      const mStr = String(viewMonth + 1).padStart(2, '0');
      const dStr = String(day).padStart(2, '0');
      const dateKey = `${viewYear}-${mStr}-${dStr}`;
      days.push({
        empty: false,
        day,
        dateKey,
        isToday: dateKey === todayStr,
        isAvailable: availableDateSet.size === 0 || availableDateSet.has(dateKey),
        isSelected: filterMode === 'single' ? selectedDateStr === dateKey : false,
        isInRange: filterMode === 'range' && rangeFrom && rangeTo && dateKey >= rangeFrom && dateKey <= rangeTo,
        isRangeStart: filterMode === 'range' && dateKey === rangeFrom,
        isRangeEnd: filterMode === 'range' && dateKey === rangeTo,
      });
    }
    return days;
  }, [viewYear, viewMonth, availableDateSet, filterMode, selectedDateStr, rangeFrom, rangeTo]);

  function handleDayClick(dayObj) {
    if (dayObj.empty) return;
    const { dateKey } = dayObj;
    if (filterMode === 'single') {
      if (selectedDateStr === dateKey) {
        onClear();
      } else {
        onSelectDate({ type: 'single', date: dateKey });
      }
    } else {
      if (!rangeFrom || (rangeFrom && rangeTo)) {
        setRangeFrom(dateKey);
        setRangeTo('');
      } else {
        const from = dateKey < rangeFrom ? dateKey : rangeFrom;
        const to = dateKey < rangeFrom ? rangeFrom : dateKey;
        setRangeFrom(from);
        setRangeTo(to);
        onSelectDate({ type: 'range', from, to });
      }
    }
  }

  function applyPreset(type) {
    const now = new Date();
    const todayStr = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
    if (type === 'today') {
      setFilterMode('single');
      setViewYear(now.getFullYear());
      setViewMonth(now.getMonth());
      onSelectDate({ type: 'single', date: todayStr });
    } else if (type === 'yesterday') {
      const yDate = new Date(now);
      yDate.setDate(yDate.getDate() - 1);
      const yStr = `${yDate.getFullYear()}-${String(yDate.getMonth() + 1).padStart(2, '0')}-${String(yDate.getDate()).padStart(2, '0')}`;
      setFilterMode('single');
      setViewYear(yDate.getFullYear());
      setViewMonth(yDate.getMonth());
      onSelectDate({ type: 'single', date: yStr });
    } else if (type === 'last7') {
      const past = new Date(now);
      past.setDate(past.getDate() - 6);
      const fromStr = `${past.getFullYear()}-${String(past.getMonth() + 1).padStart(2, '0')}-${String(past.getDate()).padStart(2, '0')}`;
      setFilterMode('range');
      setRangeFrom(fromStr);
      setRangeTo(todayStr);
      onSelectDate({ type: 'range', from: fromStr, to: todayStr });
    } else if (type === 'thisMonth') {
      const fromStr = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-01`;
      const lastDay = new Date(now.getFullYear(), now.getMonth() + 1, 0).getDate();
      const toStr = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(lastDay).padStart(2, '0')}`;
      setFilterMode('range');
      setRangeFrom(fromStr);
      setRangeTo(toStr);
      setViewYear(now.getFullYear());
      setViewMonth(now.getMonth());
      onSelectDate({ type: 'range', from: fromStr, to: toStr });
    }
  }

  const currentYear = new Date().getFullYear();
  const years = Array.from({ length: 9 }, (_, i) => currentYear - 5 + i);

  return (
    <div className="tableCalendarFilter">
      <div className="calendarHeader">
        <div className="calendarNav">
          <Button variant="native" type="button" className="calendarNavBtn" onClick={prevMonth} title="Previous month" aria-label="Previous month">
            ‹
          </Button>
          <div className="calendarMonthYearSelectors">
            <select className="calendarSelect" value={viewMonth} onChange={(e) => setViewMonth(Number(e.target.value))}>
              {MONTH_NAMES.map((name, idx) => (
                <option key={name} value={idx}>{name}</option>
              ))}
            </select>
            <select className="calendarSelect" value={viewYear} onChange={(e) => setViewYear(Number(e.target.value))}>
              {years.map((y) => (
                <option key={y} value={y}>{y}</option>
              ))}
            </select>
          </div>
          <Button variant="native" type="button" className="calendarNavBtn" onClick={nextMonth} title="Next month" aria-label="Next month">
            ›
          </Button>
        </div>
        <div className="calendarModeToggle">
          <Button variant="native" type="button" className={`calendarModeBtn ${filterMode === 'single' ? 'active' : ''}`} onClick={() => setFilterMode('single')}>
            Exact Date
          </Button>
          <Button variant="native" type="button" className={`calendarModeBtn ${filterMode === 'range' ? 'active' : ''}`} onClick={() => setFilterMode('range')}>
            Date Range
          </Button>
        </div>
      </div>

      <div className="calendarQuickPresets">
        <Button variant="native" type="button" onClick={() => applyPreset('today')}>Today</Button>
        <Button variant="native" type="button" onClick={() => applyPreset('yesterday')}>Yesterday</Button>
        <Button variant="native" type="button" onClick={() => applyPreset('last7')}>Last 7 Days</Button>
        <Button variant="native" type="button" onClick={() => applyPreset('thisMonth')}>This Month</Button>
      </div>

      <div className="calendarWeekdays">
        {['Su', 'Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa'].map((d) => (
          <span key={d} className="calendarWeekday">{d}</span>
        ))}
      </div>

      <div className="calendarDaysGrid">
        {daysGrid.map((item, idx) =>
          item.empty ? (
            <div key={`empty-${idx}`} className="calendarDay empty" />
          ) : (
            <Button
              variant="native"
              key={item.dateKey}
              type="button"
              className={`calendarDay${item.isToday ? ' today' : ''}${item.isSelected || item.isRangeStart || item.isRangeEnd ? ' selected' : ''}${item.isInRange && !item.isRangeStart && !item.isRangeEnd ? ' inRange' : ''}${item.isAvailable ? ' hasData' : ''}`}
              onClick={() => handleDayClick(item)}
              title={item.dateKey + (item.isAvailable ? ' (has records)' : '')}
            >
              <span className="dayNum">{item.day}</span>
              {item.isAvailable && !item.isSelected && !item.isRangeStart && !item.isRangeEnd ? <span className="dataDot" /> : null}
            </Button>
          )
        )}
      </div>

      <div className="calendarFooterActions">
        <Button
          variant="native"
          type="button"
          className="calendarClearBtn"
          onClick={() => {
            setRangeFrom('');
            setRangeTo('');
            onClear();
          }}
        >
          Reset / Show All
        </Button>
        {filterMode === 'range' && (rangeFrom || rangeTo) ? (
          <span className="calendarRangeStatus">{rangeFrom ? rangeFrom : 'Start'} → {rangeTo ? rangeTo : 'Select end'}</span>
        ) : null}
      </div>
    </div>
  );
}

export default TableDateCalendarFilter;
