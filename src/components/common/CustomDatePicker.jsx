import { useState, useEffect, useRef, useMemo } from 'react';
import { Calendar, ChevronLeft, ChevronRight, X } from 'lucide-react';

const MONTH_NAMES = [
    'January', 'February', 'March', 'April', 'May', 'June',
    'July', 'August', 'September', 'October', 'November', 'December',
];
const WEEKDAYS = ['Su', 'Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa'];

const formatIsoToDDMMYYYY = (iso) => {
    if (!iso || typeof iso !== 'string') return '';
    const match = iso.match(/^(\d{4})-(\d{2})-(\d{2})/);
    if (!match) return '';
    return `${match[3]}-${match[2]}-${match[1]}`;
};

const toIsoDate = (year, monthIndex, day) => {
    const mm = String(monthIndex + 1).padStart(2, '0');
    const dd = String(day).padStart(2, '0');
    return `${year}-${mm}-${dd}`;
};

export default function CustomDatePicker({
    value = '',
    onChange,
    placeholder = 'DD-MM-YYYY',
    disabled = false,
    hasError = false,
    className = 'w-full',
    placement = 'bottom',
}) {
    const [isOpen, setIsOpen] = useState(false);
    const containerRef = useRef(null);

    const parsedSelected = useMemo(() => {
        if (!value || !/^\d{4}-\d{2}-\d{2}/.test(value)) return null;
        const [y, m, d] = value.slice(0, 10).split('-').map(Number);
        return { year: y, month: m - 1, day: d };
    }, [value]);

    const today = useMemo(() => {
        const now = new Date();
        return { year: now.getFullYear(), month: now.getMonth(), day: now.getDate() };
    }, []);

    const [viewYear, setViewYear] = useState(() => parsedSelected?.year ?? today.year);
    const [viewMonth, setViewMonth] = useState(() => parsedSelected?.month ?? today.month);

    useEffect(() => {
        const handleOutside = (e) => {
            if (containerRef.current && !containerRef.current.contains(e.target)) {
                setIsOpen(false);
            }
        };
        const handleEsc = (e) => {
            if (e.key === 'Escape') setIsOpen(false);
        };
        document.addEventListener('mousedown', handleOutside);
        document.addEventListener('keydown', handleEsc);
        return () => {
            document.removeEventListener('mousedown', handleOutside);
            document.removeEventListener('keydown', handleEsc);
        };
    }, []);

    const openCalendar = () => {
        if (disabled) return;
        setViewYear(parsedSelected?.year ?? today.year);
        setViewMonth(parsedSelected?.month ?? today.month);
        setIsOpen((prev) => !prev);
    };

    const prevMonth = () => {
        if (viewMonth === 0) {
            setViewMonth(11);
            setViewYear((y) => y - 1);
        } else {
            setViewMonth((m) => m - 1);
        }
    };

    const nextMonth = () => {
        if (viewMonth === 11) {
            setViewMonth(0);
            setViewYear((y) => y + 1);
        } else {
            setViewMonth((m) => m + 1);
        }
    };

    const daysGrid = useMemo(() => {
        const firstDayOfWeek = new Date(viewYear, viewMonth, 1).getDay();
        const daysInMonth = new Date(viewYear, viewMonth + 1, 0).getDate();
        const cells = [];
        for (let i = 0; i < firstDayOfWeek; i += 1) cells.push(null);
        for (let d = 1; d <= daysInMonth; d += 1) cells.push(d);
        return cells;
    }, [viewYear, viewMonth]);

    const displayValue = formatIsoToDDMMYYYY(value);

    let borderClass = 'border-slate-200';
    if (hasError) {
        borderClass = 'border-rose-400 ring-2 ring-rose-500/15';
    } else if (isOpen) {
        borderClass = 'border-indigo-500 ring-2 ring-indigo-500/15';
    }

    return (
        <div className={`relative ${className}`} ref={containerRef}>
            <div
                role="button"
                tabIndex={disabled ? -1 : 0}
                onClick={openCalendar}
                onKeyDown={(e) => {
                    if (!disabled && (e.key === 'Enter' || e.key === ' ')) {
                        e.preventDefault();
                        openCalendar();
                    }
                }}
                className={`flex items-center justify-between w-full h-10 px-3.5 bg-white border rounded-xl text-sm transition-all shadow-sm ${
                    disabled
                        ? 'bg-slate-100 text-slate-400 border-slate-200 cursor-not-allowed'
                        : 'cursor-pointer hover:border-slate-300'
                } ${borderClass}`}
            >
                <span className={displayValue ? 'text-slate-800 font-medium tabular-nums' : 'text-slate-400'}>
                    {displayValue || placeholder}
                </span>
                <div className="flex items-center gap-1.5 shrink-0">
                    {displayValue && !disabled && (
                        <button
                            type="button"
                            onClick={(e) => {
                                e.stopPropagation();
                                onChange?.('');
                            }}
                            className="p-0.5 rounded-md text-slate-400 hover:text-slate-700 hover:bg-slate-100"
                            aria-label="Clear date"
                        >
                            <X size={13} />
                        </button>
                    )}
                    <Calendar size={15} className="text-slate-400" />
                </div>
            </div>

            {isOpen && !disabled && (
                <div
                    className={`absolute left-0 w-72 bg-white border border-slate-200 rounded-2xl shadow-xl z-[60] p-3 ${
                        placement === 'top' ? 'bottom-full mb-1.5' : 'top-full mt-1.5'
                    }`}
                >
                    <div className="flex items-center justify-between mb-2.5">
                        <button
                            type="button"
                            onClick={prevMonth}
                            className="p-1.5 rounded-lg hover:bg-slate-100 text-slate-600"
                            aria-label="Previous month"
                        >
                            <ChevronLeft size={16} />
                        </button>
                        <span className="text-sm font-bold text-slate-800">
                            {MONTH_NAMES[viewMonth]} {viewYear}
                        </span>
                        <button
                            type="button"
                            onClick={nextMonth}
                            className="p-1.5 rounded-lg hover:bg-slate-100 text-slate-600"
                            aria-label="Next month"
                        >
                            <ChevronRight size={16} />
                        </button>
                    </div>

                    <div className="grid grid-cols-7 gap-1 text-center mb-1">
                        {WEEKDAYS.map((wd) => (
                            <div key={wd} className="text-[11px] font-bold text-slate-400 py-1">
                                {wd}
                            </div>
                        ))}
                    </div>

                    <div className="grid grid-cols-7 gap-1 text-center">
                        {daysGrid.map((day, idx) => {
                            if (!day) return <div key={`empty-${idx}`} />;
                            const iso = toIsoDate(viewYear, viewMonth, day);
                            const isSelected = value && value.slice(0, 10) === iso;
                            const isToday =
                                today.year === viewYear && today.month === viewMonth && today.day === day;

                            return (
                                <button
                                    key={iso}
                                    type="button"
                                    onClick={() => {
                                        onChange?.(iso);
                                        setIsOpen(false);
                                    }}
                                    className={`h-8 w-full rounded-lg text-xs font-semibold transition-colors ${
                                        isSelected
                                            ? 'bg-[#3e4c84] text-white shadow-sm'
                                            : isToday
                                                ? 'bg-indigo-50 text-indigo-700 border border-indigo-200'
                                                : 'text-slate-700 hover:bg-slate-100'
                                    }`}
                                >
                                    {day}
                                </button>
                            );
                        })}
                    </div>

                    <div className="flex items-center justify-between mt-2.5 pt-2 border-t border-slate-100">
                        <button
                            type="button"
                            onClick={() => {
                                onChange?.(toIsoDate(today.year, today.month, today.day));
                                setIsOpen(false);
                            }}
                            className="text-xs font-semibold text-[#3e4c84] hover:underline"
                        >
                            Today ({formatIsoToDDMMYYYY(toIsoDate(today.year, today.month, today.day))})
                        </button>
                        <button
                            type="button"
                            onClick={() => {
                                onChange?.('');
                                setIsOpen(false);
                            }}
                            className="text-xs font-medium text-slate-500 hover:text-slate-700"
                        >
                            Clear
                        </button>
                    </div>
                </div>
            )}
        </div>
    );
}
