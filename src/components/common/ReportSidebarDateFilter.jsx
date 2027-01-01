import React, { useState, useEffect, useMemo, useRef } from 'react';
import { Calendar, ChevronDown, ChevronLeft, ChevronRight, ChevronsLeft, ChevronsRight, AlertCircle, X, List, LayoutDashboard, Users, Layers } from 'lucide-react';
import Tooltip from './Tooltip';

/**
 * Helper to get local date string YYYY-MM-DD
 */
export const getTodayStr = () => {
  const now = new Date();
  const yyyy = now.getFullYear();
  const mm = String(now.getMonth() + 1).padStart(2, '0');
  const dd = String(now.getDate()).padStart(2, '0');
  return `${yyyy}-${mm}-${dd}`;
};

/**
 * Custom Sidebar Single Date Picker with Inline Month Calendar
 * Renders dd-mm-yyyy format input and expands an inline month view inside the sidebar.
 * Strictly respects minDate and maxDate (defaults to today's date so future dates cannot be picked).
 */
export const SidebarDatePicker = ({ 
  label, 
  value, 
  onChange, 
  placeholder = "DD-MM-YYYY",
  minDate,
  maxDate
}) => {
  const [isOpen, setIsOpen] = useState(false);
  const [currentMonth, setCurrentMonth] = useState(() => {
    if (value) {
      const d = new Date(value);
      if (!isNaN(d.getTime())) return d;
    }
    return new Date();
  });
  const containerRef = useRef(null);

  const todayStr = useMemo(() => getTodayStr(), []);
  // By default, no date picker in reports module can ever exceed today's date
  const effectiveMaxDate = maxDate && maxDate < todayStr ? maxDate : (maxDate || todayStr);
  const effectiveMinDate = minDate || '';

  useEffect(() => {
    const handleClickOutside = (e) => {
      if (containerRef.current && !containerRef.current.contains(e.target)) {
        setIsOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  // Sync internal month view when value changes externally
  useEffect(() => {
    if (value) {
      const d = new Date(value);
      if (!isNaN(d.getTime())) {
        setCurrentMonth(d);
      }
    }
  }, [value]);

  // Format YYYY-MM-DD to DD-MM-YYYY for display
  const displayValue = useMemo(() => {
    if (!value) return '';
    const parts = String(value).split('-');
    if (parts.length === 3) {
      return `${parts[2]}-${parts[1]}-${parts[0]}`;
    }
    return value;
  }, [value]);

  const year = currentMonth.getFullYear();
  const month = currentMonth.getMonth();

  const monthNames = [
    "January", "February", "March", "April", "May", "June",
    "July", "August", "September", "October", "November", "December"
  ];

  const daysInMonth = new Date(year, month + 1, 0).getDate();
  const firstDayIndex = new Date(year, month, 1).getDay();
  const prevMonthDays = new Date(year, month, 0).getDate();

  // Check if navigating to next month would be completely beyond maxDate
  const isNextMonthDisabled = useMemo(() => {
    if (!effectiveMaxDate) return false;
    const firstOfNextMonth = new Date(year, month + 1, 1);
    const maxD = new Date(effectiveMaxDate);
    // If first of next month is after the month of maxDate
    return firstOfNextMonth.getFullYear() > maxD.getFullYear() || 
      (firstOfNextMonth.getFullYear() === maxD.getFullYear() && firstOfNextMonth.getMonth() > maxD.getMonth());
  }, [year, month, effectiveMaxDate]);

  // Check if navigating to prev month would be completely before minDate
  const isPrevMonthDisabled = useMemo(() => {
    if (!effectiveMinDate) return false;
    const lastOfPrevMonth = new Date(year, month, 0);
    const minD = new Date(effectiveMinDate);
    return lastOfPrevMonth.getFullYear() < minD.getFullYear() || 
      (lastOfPrevMonth.getFullYear() === minD.getFullYear() && lastOfPrevMonth.getMonth() < minD.getMonth());
  }, [year, month, effectiveMinDate]);

  const handlePrevMonth = (e) => {
    e.stopPropagation();
    if (isPrevMonthDisabled) return;
    setCurrentMonth(new Date(year, month - 1, 1));
  };

  const handleNextMonth = (e) => {
    e.stopPropagation();
    if (isNextMonthDisabled) return;
    setCurrentMonth(new Date(year, month + 1, 1));
  };

  const handleSelectDay = (day) => {
    const selectedDate = new Date(year, month, day);
    const yyyy = selectedDate.getFullYear();
    const mm = String(selectedDate.getMonth() + 1).padStart(2, '0');
    const dd = String(selectedDate.getDate()).padStart(2, '0');
    const dateStr = `${yyyy}-${mm}-${dd}`;

    // Extra strict guard against future or out-of-range dates
    if (dateStr > todayStr || (effectiveMaxDate && dateStr > effectiveMaxDate)) {
      return;
    }
    if (effectiveMinDate && dateStr < effectiveMinDate) {
      return;
    }

    onChange(dateStr);
    setIsOpen(false);
  };

  const handleClear = (e) => {
    e.stopPropagation();
    onChange('');
    setIsOpen(false);
  };

  const handleToday = (e) => {
    e.stopPropagation();
    if (effectiveMinDate && todayStr < effectiveMinDate) return;
    if (effectiveMaxDate && todayStr > effectiveMaxDate) return;
    onChange(todayStr);
    setCurrentMonth(new Date());
    setIsOpen(false);
  };

  return (
    <div className="relative mb-3" ref={containerRef}>
      <span className="text-[10px] text-slate-500 font-medium block mb-1">{label}</span>
      <div
        onClick={() => setIsOpen(!isOpen)}
        className="w-full bg-white border border-slate-300 rounded-md px-2.5 py-1.5 text-slate-700 text-xs shadow-2xs cursor-pointer flex justify-between items-center hover:border-primary-400 transition-colors"
      >
        <span className={displayValue ? "text-slate-800 font-medium" : "text-slate-400"}>
          {displayValue || placeholder}
        </span>
        <div className="flex items-center gap-1">
          <Calendar size={13} className="text-slate-400" />
          <ChevronDown size={13} className={`text-slate-400 transition-transform ${isOpen ? 'rotate-180' : ''}`} />
        </div>
      </div>

      {isOpen && (
        <div className="mt-1 bg-white border border-slate-200 rounded-md p-2.5 shadow-lg select-none z-50">
          <div className="flex items-center justify-between mb-2 pb-1 border-b border-slate-100">
            <span className="text-xs font-bold text-slate-800">
              {monthNames[month]}, {year}
            </span>
            <div className="flex items-center gap-1">
              <button 
                type="button" 
                onClick={handlePrevMonth} 
                disabled={isPrevMonthDisabled}
                className={`p-1 rounded ${isPrevMonthDisabled ? 'text-slate-300 opacity-40 cursor-not-allowed' : 'text-slate-500 hover:text-slate-800 hover:bg-slate-100 cursor-pointer'}`}
                title={isPrevMonthDisabled ? "Previous month unavailable" : "Previous Month"}
              >
                <ChevronLeft size={14} />
              </button>
              <button 
                type="button" 
                onClick={handleNextMonth} 
                disabled={isNextMonthDisabled}
                className={`p-1 rounded ${isNextMonthDisabled ? 'text-slate-300 opacity-40 cursor-not-allowed' : 'text-slate-500 hover:text-slate-800 hover:bg-slate-100 cursor-pointer'}`}
                title={isNextMonthDisabled ? "Future months disabled" : "Next Month"}
              >
                <ChevronRight size={14} />
              </button>
            </div>
          </div>

          <div className="grid grid-cols-7 gap-1 text-center mb-1">
            {['Su', 'Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa'].map((d, i) => (
              <span key={i} className="text-[10px] font-semibold text-slate-400">{d}</span>
            ))}
          </div>

          <div className="grid grid-cols-7 gap-1 text-center text-xs">
            {Array.from({ length: firstDayIndex }).map((_, i) => (
              <span key={`prev-${i}`} className="text-slate-300 text-[11px] py-1 select-none">
                {prevMonthDays - firstDayIndex + i + 1}
              </span>
            ))}
            {Array.from({ length: daysInMonth }).map((_, i) => {
              const dayNum = i + 1;
              const dateStr = `${year}-${String(month + 1).padStart(2, '0')}-${String(dayNum).padStart(2, '0')}`;
              const isSelected = value === dateStr;
              const isToday = todayStr === dateStr;

              // Check if date is in the future OR outside allowed min/max range
              const isFutureDate = dateStr > todayStr;
              const isBeyondMax = effectiveMaxDate ? dateStr > effectiveMaxDate : false;
              const isBeforeMin = effectiveMinDate ? dateStr < effectiveMinDate : false;
              const isDisabled = isFutureDate || isBeyondMax || isBeforeMin;

              let buttonClass = 'py-1 text-[11px] rounded transition-colors';
              if (isDisabled) {
                buttonClass += ' text-slate-300 opacity-40 cursor-not-allowed bg-slate-50/50';
              } else if (isSelected) {
                buttonClass += ' bg-blue-600 text-white font-bold cursor-pointer';
              } else if (isToday) {
                buttonClass += ' border border-blue-500 text-blue-600 font-semibold hover:bg-blue-50 cursor-pointer';
              } else {
                buttonClass += ' text-slate-700 hover:bg-slate-100 cursor-pointer';
              }

              return (
                <button
                  type="button"
                  key={dayNum}
                  disabled={isDisabled}
                  onClick={() => !isDisabled && handleSelectDay(dayNum)}
                  className={buttonClass}
                  title={
                    isFutureDate 
                      ? "Future dates are not allowed" 
                      : isBeyondMax 
                        ? "Date exceeds upper range limit" 
                        : isBeforeMin 
                          ? "Date precedes start range limit" 
                          : undefined
                  }
                >
                  {dayNum}
                </button>
              );
            })}
          </div>

          <div className="flex justify-between items-center mt-2 pt-2 border-t border-slate-100 text-[11px]">
            <button 
              type="button" 
              onClick={handleClear} 
              className="text-slate-500 hover:text-slate-800 hover:underline font-medium cursor-pointer"
            >
              Clear
            </button>
            <button 
              type="button" 
              onClick={handleToday}
              disabled={Boolean((effectiveMinDate && todayStr < effectiveMinDate) || (effectiveMaxDate && todayStr > effectiveMaxDate))}
              className={`font-medium ${
                (effectiveMinDate && todayStr < effectiveMinDate) || (effectiveMaxDate && todayStr > effectiveMaxDate)
                  ? 'text-slate-300 cursor-not-allowed'
                  : 'text-blue-600 hover:underline cursor-pointer'
              }`}
            >
              Today
            </button>
          </div>
        </div>
      )}
    </div>
  );
};

/**
 * Custom Sidebar Date Range Filter Component (From Date & To Date)
 * Validations enforced consistently across all 15 reports:
 * 1. From Date and To Date cannot allow future dates (> today).
 * 2. From Date cannot be greater than To Date.
 * 3. Calendar days outside valid range are disabled in the UI.
 * 4. Inline error feedback and reset button when dates are selected.
 */
export const SidebarDateRangeFilter = ({ 
  label = "Invoice Date Range", 
  fromDate, 
  toDate, 
  setFromDate, 
  setToDate, 
  onDateChange 
}) => {
  const todayStr = useMemo(() => getTodayStr(), []);

  // Validation status
  const isFromFuture = fromDate && fromDate > todayStr;
  const isToFuture = toDate && toDate > todayStr;
  const isFromAfterTo = fromDate && toDate && fromDate > toDate;

  const errorMessage = useMemo(() => {
    if (isFromFuture || isToFuture) return "Future dates are not allowed.";
    if (isFromAfterTo) return "From Date cannot be greater than To Date.";
    return null;
  }, [isFromFuture, isToFuture, isFromAfterTo]);

  const handleFromDateChange = (val) => {
    // If value is future, reject
    if (val && val > todayStr) return;

    // If a To Date is already chosen and the new From Date exceeds it,
    // automatically sync or adjust To Date to maintain From Date <= To Date
    if (val && toDate && val > toDate) {
      setToDate(val);
    }
    setFromDate(val);
    if (onDateChange) onDateChange();
  };

  const handleToDateChange = (val) => {
    // If value is future, reject
    if (val && val > todayStr) return;

    // If a From Date is already chosen and the new To Date is before it,
    // automatically sync or adjust From Date to maintain From Date <= To Date
    if (val && fromDate && val < fromDate) {
      setFromDate(val);
    }
    setToDate(val);
    if (onDateChange) onDateChange();
  };

  const handleClearBoth = () => {
    setFromDate('');
    setToDate('');
    if (onDateChange) onDateChange();
  };

  // From Date can never exceed toDate (if toDate exists) and can never exceed today
  const fromMaxDate = toDate && toDate < todayStr ? toDate : todayStr;
  // To Date can never precede fromDate, and can never exceed today
  const toMinDate = fromDate || undefined;
  const toMaxDate = todayStr;

  return (
    <div className="mb-6">
      <div className="flex items-center justify-between mb-2">
        <label className="block text-[11px] font-bold text-slate-500 uppercase tracking-wider">
          {label}
        </label>
        {(fromDate || toDate) && (
          <button
            type="button"
            onClick={handleClearBoth}
            className="text-[10px] text-blue-600 hover:text-blue-800 font-semibold flex items-center gap-0.5 cursor-pointer"
            title="Reset Date Range"
          >
            <X size={10} /> Reset
          </button>
        )}
      </div>

      <SidebarDatePicker 
        label="From Date" 
        value={fromDate} 
        onChange={handleFromDateChange}
        maxDate={fromMaxDate}
      />

      <SidebarDatePicker 
        label="To Date" 
        value={toDate} 
        onChange={handleToDateChange}
        minDate={toMinDate}
        maxDate={toMaxDate}
      />

      {errorMessage && (
        <div className="mt-1 p-1.5 bg-rose-50 border border-rose-200 rounded text-[10.5px] text-rose-700 font-semibold flex items-center gap-1.5">
          <AlertCircle size={12} className="shrink-0 text-rose-500" />
          <span>{errorMessage}</span>
        </div>
      )}
    </div>
  );
};

/**
 * Custom Chart Tooltip for Recharts that displays full, un-truncated company/vendor names.
 */
export const CustomChartTooltip = ({ active, payload, label }) => {
  if (!active || !payload || !payload.length) return null;
  return (
    <div className="bg-white p-3 border border-slate-200 rounded-lg shadow-xl text-xs z-50 pointer-events-none min-w-[180px] max-w-[280px]">
      <p className="font-bold text-slate-800 mb-2 border-b border-slate-100 pb-1.5 leading-snug break-words">
        {label}
      </p>
      <div className="space-y-1.5">
        {payload.map((entry, index) => (
          <div key={index} className="flex items-center justify-between gap-3">
            <span className="flex items-center gap-1.5 font-medium" style={{ color: entry.color || entry.fill }}>
              <span className="w-2 h-2 rounded-full shrink-0" style={{ backgroundColor: entry.color || entry.fill }}></span>
              {entry.name}:
            </span>
            <span className="font-bold text-slate-900 shrink-0">{entry.value}</span>
          </div>
        ))}
      </div>
    </div>
  );
};

/**
 * Helper to highlight matching text in table cells
 */
export const highlightMatch = (text, query) => {
  if (!query || text === undefined || text === null) return text ?? '-';
  const str = String(text);
  const q = String(query).trim();
  if (!q) return str;

  try {
    const escaped = q
      .replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
      .replace(/[\/\-]/g, '[\\/\\-]');
    const regex = new RegExp(`(${escaped})`, 'gi');
    const parts = str.split(regex);
    if (parts.length === 1) return str;

    return parts.map((part, idx) => 
      regex.test(part) ? (
        <mark key={idx} className="bg-amber-200 text-amber-950 font-bold px-0.5 rounded-xs">
          {part}
        </mark>
      ) : (
        part
      )
    );
  } catch (e) {
    return str;
  }
};

/**
 * Helper to style filter input boxes when active/entered
 */
export const getFilterInputClass = (value) => `w-full text-xs font-semibold px-2.5 py-1.5 rounded-md transition-all outline-none placeholder:text-slate-400 placeholder:text-xs placeholder:font-normal ${
  value && String(value).trim() !== ''
    ? 'bg-blue-50/70 border-2 border-blue-500 text-blue-950 font-bold ring-2 ring-blue-100 shadow-xs' 
    : 'bg-white border border-slate-300 text-slate-800 hover:border-slate-400 focus:border-blue-500 focus:ring-1 focus:ring-blue-100 shadow-2xs'
}`;

/**
 * Top Horizontal Dropdown Component
 */
export const TopFilterDropdown = ({ label, value, options, onChange, placeholder = "Select...", minWidth = "min-w-[170px]" }) => {
  const [isOpen, setIsOpen] = useState(false);
  const dropdownRef = useRef(null);

  useEffect(() => {
    const handleClickOutside = (event) => {
      if (dropdownRef.current && !dropdownRef.current.contains(event.target)) {
        setIsOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  const selectedOption = options.find(o => String(o.value) === String(value)) || options[0];
  const hasValue = value && value !== 'All' && value !== 'all';

  return (
    <div className={`flex flex-col flex-1 ${minWidth}`} ref={dropdownRef}>
      <label className="text-xs sm:text-[13px] font-bold text-slate-700 mb-1.5 truncate block">
        {label}
      </label>
      <div className="relative">
        <div 
          className={`w-full rounded-lg px-3.5 py-2 text-sm shadow-2xs cursor-pointer flex justify-between items-center transition-all h-[42px] ${
            hasValue 
              ? 'bg-blue-50/70 border-2 border-blue-500 text-blue-950 font-bold ring-2 ring-blue-100 shadow-xs' 
              : 'bg-white border border-slate-300 text-slate-800 hover:border-blue-400'
          }`}
          onClick={() => setIsOpen(!isOpen)}
        >
          <span className="truncate pr-2 font-medium text-sm">
            {selectedOption?.label || placeholder}
          </span>
          <ChevronDown size={16} className={`text-slate-500 shrink-0 transition-transform duration-150 ${isOpen ? 'rotate-180 text-blue-600' : ''}`} />
        </div>
        {isOpen && (
          <div className="absolute top-full left-0 mt-1 w-full min-w-[200px] bg-white border border-slate-200 rounded-lg shadow-xl max-h-60 overflow-y-auto py-1 z-50 animate-in fade-in-50 duration-100">
            {options.map((opt, i) => (
              <div 
                key={i} 
                className={`px-3.5 py-2.5 text-sm cursor-pointer transition-colors ${String(value) === String(opt.value) ? 'bg-blue-50 text-blue-700 font-semibold' : 'text-slate-700 hover:bg-slate-50'}`}
                onClick={() => { onChange(opt.value); setIsOpen(false); }}
              >
                {opt.label}
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
};

/**
 * Top Horizontal Date Picker Component with Inline Calendar Popup
 */
export const TopDatePicker = ({ 
  label, 
  value, 
  onChange, 
  placeholder = "DD-MM-YYYY",
  minDate,
  maxDate
}) => {
  const [isOpen, setIsOpen] = useState(false);
  const [currentMonth, setCurrentMonth] = useState(() => {
    if (value) {
      const d = new Date(value);
      if (!isNaN(d.getTime())) return d;
    }
    return new Date();
  });
  const containerRef = useRef(null);

  const todayStr = useMemo(() => getTodayStr(), []);
  const effectiveMaxDate = maxDate && maxDate < todayStr ? maxDate : (maxDate || todayStr);
  const effectiveMinDate = minDate || '';

  useEffect(() => {
    const handleClickOutside = (e) => {
      if (containerRef.current && !containerRef.current.contains(e.target)) {
        setIsOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  useEffect(() => {
    if (value) {
      const d = new Date(value);
      if (!isNaN(d.getTime())) {
        setCurrentMonth(d);
      }
    }
  }, [value]);

  const displayValue = useMemo(() => {
    if (!value) return '';
    const parts = String(value).split('-');
    if (parts.length === 3) {
      return `${parts[2]}-${parts[1]}-${parts[0]}`;
    }
    return value;
  }, [value]);

  const year = currentMonth.getFullYear();
  const month = currentMonth.getMonth();

  const monthNames = [
    "January", "February", "March", "April", "May", "June",
    "July", "August", "September", "October", "November", "December"
  ];

  const daysInMonth = new Date(year, month + 1, 0).getDate();
  const firstDayIndex = new Date(year, month, 1).getDay();
  const prevMonthDays = new Date(year, month, 0).getDate();

  const isNextMonthDisabled = useMemo(() => {
    if (!effectiveMaxDate) return false;
    const firstOfNextMonth = new Date(year, month + 1, 1);
    const maxD = new Date(effectiveMaxDate);
    return firstOfNextMonth.getFullYear() > maxD.getFullYear() || 
      (firstOfNextMonth.getFullYear() === maxD.getFullYear() && firstOfNextMonth.getMonth() > maxD.getMonth());
  }, [year, month, effectiveMaxDate]);

  const isPrevMonthDisabled = useMemo(() => {
    if (!effectiveMinDate) return false;
    const lastOfPrevMonth = new Date(year, month, 0);
    const minD = new Date(effectiveMinDate);
    return lastOfPrevMonth.getFullYear() < minD.getFullYear() || 
      (lastOfPrevMonth.getFullYear() === minD.getFullYear() && lastOfPrevMonth.getMonth() < minD.getMonth());
  }, [year, month, effectiveMinDate]);

  const handlePrevMonth = (e) => {
    e.stopPropagation();
    if (isPrevMonthDisabled) return;
    setCurrentMonth(new Date(year, month - 1, 1));
  };

  const handleNextMonth = (e) => {
    e.stopPropagation();
    if (isNextMonthDisabled) return;
    setCurrentMonth(new Date(year, month + 1, 1));
  };

  const handleSelectDay = (day) => {
    const selectedDate = new Date(year, month, day);
    const yyyy = selectedDate.getFullYear();
    const mm = String(selectedDate.getMonth() + 1).padStart(2, '0');
    const dd = String(selectedDate.getDate()).padStart(2, '0');
    const dateStr = `${yyyy}-${mm}-${dd}`;

    if (dateStr > todayStr || (effectiveMaxDate && dateStr > effectiveMaxDate)) return;
    if (effectiveMinDate && dateStr < effectiveMinDate) return;

    onChange(dateStr);
    setIsOpen(false);
  };

  const handleClear = (e) => {
    e.stopPropagation();
    onChange('');
    setIsOpen(false);
  };

  const handleToday = (e) => {
    e.stopPropagation();
    if (effectiveMinDate && todayStr < effectiveMinDate) return;
    if (effectiveMaxDate && todayStr > effectiveMaxDate) return;
    onChange(todayStr);
    setCurrentMonth(new Date());
    setIsOpen(false);
  };

  return (
    <div className="flex flex-col flex-1 min-w-[155px] relative" ref={containerRef}>
      <label className="text-xs sm:text-[13px] font-bold text-slate-700 mb-1.5 truncate block">
        {label}
      </label>
      <div
        onClick={() => setIsOpen(!isOpen)}
        className={`w-full rounded-lg px-3.5 py-2 text-sm shadow-2xs cursor-pointer flex justify-between items-center transition-all h-[42px] ${
          value 
            ? 'bg-blue-50/70 border-2 border-blue-500 text-blue-950 font-bold ring-2 ring-blue-100 shadow-xs' 
            : 'bg-white border border-slate-300 text-slate-800 hover:border-blue-400'
        }`}
      >
        <span className={displayValue ? "text-slate-800 font-medium text-sm truncate" : "text-slate-500 font-normal text-sm truncate"}>
          {displayValue || placeholder}
        </span>
        <div className="flex items-center gap-1 shrink-0 ml-1">
          {displayValue && (
            <button
              type="button"
              onClick={handleClear}
              className="text-slate-400 hover:text-slate-700 p-0.5 rounded transition-colors"
              title="Clear date"
            >
              <X size={14} />
            </button>
          )}
          <Calendar size={16} className="text-slate-500" />
        </div>
      </div>

      {isOpen && (
        <div className="absolute top-full left-0 mt-1.5 bg-white border border-slate-200 rounded-xl p-3 shadow-xl select-none z-50 w-64 animate-in fade-in-50 duration-100">
          <div className="flex items-center justify-between mb-2 pb-1.5 border-b border-slate-100">
            <span className="text-xs font-bold text-slate-800">
              {monthNames[month]} {year}
            </span>
            <div className="flex items-center gap-1">
              <button 
                type="button" 
                onClick={handlePrevMonth} 
                disabled={isPrevMonthDisabled}
                className={`p-1 rounded ${isPrevMonthDisabled ? 'text-slate-300 opacity-40 cursor-not-allowed' : 'text-slate-500 hover:text-slate-800 hover:bg-slate-100 cursor-pointer'}`}
                title="Previous Month"
              >
                <ChevronLeft size={14} />
              </button>
              <button 
                type="button" 
                onClick={handleNextMonth} 
                disabled={isNextMonthDisabled}
                className={`p-1 rounded ${isNextMonthDisabled ? 'text-slate-300 opacity-40 cursor-not-allowed' : 'text-slate-500 hover:text-slate-800 hover:bg-slate-100 cursor-pointer'}`}
                title="Next Month"
              >
                <ChevronRight size={14} />
              </button>
            </div>
          </div>

          <div className="grid grid-cols-7 gap-1 text-center text-xs mb-1 font-semibold text-slate-400 text-[10px]">
            {['Su', 'Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa'].map(d => (
              <span key={d}>{d}</span>
            ))}
          </div>

          <div className="grid grid-cols-7 gap-1 text-center text-xs">
            {Array.from({ length: firstDayIndex }).map((_, i) => (
              <span key={`prev-${i}`} className="text-slate-300 text-[11px] py-1 select-none">
                {prevMonthDays - firstDayIndex + i + 1}
              </span>
            ))}
            {Array.from({ length: daysInMonth }).map((_, i) => {
              const dayNum = i + 1;
              const dateStr = `${year}-${String(month + 1).padStart(2, '0')}-${String(dayNum).padStart(2, '0')}`;
              const isSelected = value === dateStr;
              const isToday = todayStr === dateStr;
              const isFutureDate = dateStr > todayStr;
              const isBeyondMax = effectiveMaxDate ? dateStr > effectiveMaxDate : false;
              const isBeforeMin = effectiveMinDate ? dateStr < effectiveMinDate : false;
              const isDisabled = isFutureDate || isBeyondMax || isBeforeMin;

              let buttonClass = 'py-1 text-[11px] rounded transition-colors';
              if (isDisabled) {
                buttonClass += ' text-slate-300 opacity-40 cursor-not-allowed bg-slate-50/50';
              } else if (isSelected) {
                buttonClass += ' bg-blue-600 text-white font-bold cursor-pointer';
              } else if (isToday) {
                buttonClass += ' border border-blue-500 text-blue-600 font-semibold hover:bg-blue-50 cursor-pointer';
              } else {
                buttonClass += ' text-slate-700 hover:bg-slate-100 cursor-pointer';
              }

              return (
                <button
                  type="button"
                  key={dayNum}
                  disabled={isDisabled}
                  onClick={() => !isDisabled && handleSelectDay(dayNum)}
                  className={buttonClass}
                >
                  {dayNum}
                </button>
              );
            })}
          </div>

          <div className="flex justify-between items-center mt-2 pt-2 border-t border-slate-100 text-[11px]">
            <button
              type="button"
              onClick={handleClear}
              className="text-slate-500 hover:text-slate-800 transition-colors cursor-pointer"
            >
              Clear
            </button>
            <button
              type="button"
              onClick={handleToday}
              className="text-blue-600 hover:text-blue-800 transition-colors font-semibold cursor-pointer"
            >
              Today
            </button>
          </div>
        </div>
      )}
    </div>
  );
};

export const STANDARD_VIEW_MODES = [
  { key: 'Table', label: 'List', icon: List, title: 'Data Table View' },
  { key: 'Chart', label: 'Dash', icon: LayoutDashboard, title: 'Dashboard View' }
];

export const SAP_VIEW_MODES = [
  { key: 'Table', label: 'List', icon: List, title: 'Data Table View' },
  { key: 'Vendor', label: 'Vendor', icon: Users, title: 'Vendor Grouped View' },
  { key: 'Chart', label: 'Dash', icon: LayoutDashboard, title: 'Dashboard Analytics View' }
];

export const AGING_VIEW_MODES = [
  { key: 'Table', label: 'List', icon: List, title: 'Data Table View' },
  { key: 'Buckets', label: 'Buckets', icon: Layers, title: 'Aging Buckets View' },
  { key: 'Analytics', label: 'Dash', icon: LayoutDashboard, title: 'Analytics Dashboard' }
];

export const VENDOR_SCORECARD_VIEW_MODES = [
  { key: 'Table', label: 'List', icon: List, title: 'Data Table View' },
  { key: 'Analytics', label: 'Dash', icon: LayoutDashboard, title: 'Analytics Dashboard' }
];

/**
 * Unified Header Segmented View Switcher (List / Dash)
 * Matches the platform standard pill design shown in the dashboard and email processor.
 */
export const ReportViewModeToggle = ({
  viewMode,
  onChange,
  modes = STANDARD_VIEW_MODES
}) => {
  return (
    <div className="flex items-center bg-slate-100 p-0.5 rounded-lg border border-slate-200/60 shadow-xs">
      {modes.map((m) => {
        const IconComponent = m.icon;
        const isActive = viewMode === m.key;
        return (
          <button
            key={m.key}
            type="button"
            onClick={() => onChange(m.key)}
            className={`px-3 py-1 text-xs font-bold rounded-md transition-all flex items-center gap-1.5 cursor-pointer ${
              isActive
                ? 'bg-white shadow-xs text-primary-700 font-bold'
                : 'text-slate-500 hover:text-slate-800 font-semibold'
            }`}
            title={m.title || `${m.label} View`}
          >
            {IconComponent && (
              <IconComponent
                size={13}
                className={isActive ? 'text-primary-700' : 'text-slate-500'}
              />
            )}
            <span>{m.label}</span>
          </button>
        );
      })}
    </div>
  );
};

/**
 * Standard Single-Page Mini Pagination Bar for Analytics Charts
 * Displays "Showing 1-X of Y [itemLabel]" and "« < [ current ] > »"
 */
export const ChartPagination = ({ currentPage, totalItems, itemsPerPage, onPageChange, itemLabel = 'items' }) => {
  const totalPages = Math.max(1, Math.ceil(totalItems / itemsPerPage));
  if (totalItems <= itemsPerPage) return null;

  const startIdx = (currentPage - 1) * itemsPerPage + 1;
  const endIdx = Math.min(currentPage * itemsPerPage, totalItems);

  return (
    <div className="pt-3 mt-2 border-t border-slate-100 flex items-center justify-between text-xs">
      <div className="text-slate-500 font-medium">
        Showing <span className="font-bold text-slate-800">{startIdx}-{endIdx}</span> of <span className="font-bold text-slate-800">{totalItems}</span> {itemLabel}
      </div>
      <div className="flex items-center gap-1">
        <button
          type="button"
          onClick={() => onPageChange(1)}
          disabled={currentPage === 1}
          className="p-1 rounded-md border border-slate-200 bg-white hover:bg-slate-50 disabled:opacity-30 disabled:cursor-not-allowed text-slate-500 cursor-pointer"
          title="First Page"
        >
          <ChevronsLeft size={13} />
        </button>
        <button
          type="button"
          onClick={() => onPageChange(Math.max(1, currentPage - 1))}
          disabled={currentPage === 1}
          className="p-1 rounded-md border border-slate-200 bg-white hover:bg-slate-50 disabled:opacity-30 disabled:cursor-not-allowed text-slate-500 cursor-pointer"
          title="Previous Page"
        >
          <ChevronLeft size={13} />
        </button>

        <div className="min-w-[26px] h-[26px] px-2 flex items-center justify-center text-xs font-bold rounded-md bg-slate-800 text-white shadow-xs select-none">
          {currentPage}
        </div>

        <button
          type="button"
          onClick={() => onPageChange(Math.min(totalPages, currentPage + 1))}
          disabled={currentPage === totalPages}
          className="p-1 rounded-md border border-slate-200 bg-white hover:bg-slate-50 disabled:opacity-30 disabled:cursor-not-allowed text-slate-500 cursor-pointer"
          title="Next Page"
        >
          <ChevronRight size={13} />
        </button>
        <button
          type="button"
          onClick={() => onPageChange(totalPages)}
          disabled={currentPage === totalPages}
          className="p-1 rounded-md border border-slate-200 bg-white hover:bg-slate-50 disabled:opacity-30 disabled:cursor-not-allowed text-slate-500 cursor-pointer"
          title="Last Page"
        >
          <ChevronsRight size={13} />
        </button>
      </div>
    </div>
  );
};

/**
 * Helper to calculate integer Y-axis ticks stepping in multiples of 3 (0, 3, 6, 9, 12...)
 */
export const getYAxisMultiplesOf3 = (data = [], keys = []) => {
  let max = 0;
  data.forEach(item => {
    keys.forEach(k => {
      const v = Number(item[k]) || 0;
      if (v > max) max = v;
    });
  });
  if (max === 0) return { domain: [0, 6], ticks: [0, 3, 6] };
  const rawStep = Math.ceil(max / 4 / 3) * 3;
  const step = Math.max(3, rawStep);
  const maxTick = Math.ceil(max / step) * step;
  const ticks = [];
  for (let t = 0; t <= maxTick; t += step) {
    ticks.push(t);
  }
  return { domain: [0, maxTick], ticks };
};

export default SidebarDateRangeFilter;


/**
 * Helper to wrap long vendor/cabinet names across multiple SVG tspan lines
 */
export const wrapText = (str, maxChars = 26) => {
  if (!str) return [''];
  if (str.length <= maxChars) return [str];
  const words = String(str).split(' ');
  const lines = [];
  let currentLine = '';

  words.forEach(w => {
    if ((currentLine + ' ' + w).trim().length <= maxChars) {
      currentLine = (currentLine + ' ' + w).trim();
    } else {
      if (currentLine) lines.push(currentLine);
      currentLine = w;
    }
  });
  if (currentLine) lines.push(currentLine);
  return lines;
};
