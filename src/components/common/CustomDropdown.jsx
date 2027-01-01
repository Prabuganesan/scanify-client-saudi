import { useEffect, useRef, useState } from 'react';
import { Check, ChevronDown } from 'lucide-react';

/**
 * Custom application dropdown matching the EmailProcessor / Validation dropdown UI.
 */
export default function CustomDropdown({
  options = [],
  value = '',
  onChange,
  placeholder = 'Select...',
  disabled = false,
  className = 'w-[190px]',
  buttonClassName = '',
  menuPlacement = 'bottom',
  menuClassName = '',
  optionClassName = '',
}) {
  const [isOpen, setIsOpen] = useState(false);
  const dropdownRef = useRef(null);
  const listRef = useRef(null);

  useEffect(() => {
    const handleClickOutside = (event) => {
      if (dropdownRef.current && !dropdownRef.current.contains(event.target)) {
        setIsOpen(false);
      }
    };
    const handleKeyDown = (event) => {
      if (event.key === 'Escape') {
        setIsOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, []);

  const menuOpen = isOpen && !disabled;
  const selectedOption = options.find((opt) => String(opt.value) === String(value));

  useEffect(() => {
    if (!menuOpen || !listRef.current) return;
    const activeEl = listRef.current.querySelector('[aria-selected="true"]');
    if (activeEl) {
      activeEl.scrollIntoView({ block: 'nearest' });
    }
  }, [menuOpen]);

  return (
    <div className={`relative ${className}`} ref={dropdownRef}>
      <button
        type="button"
        disabled={disabled}
        aria-haspopup="listbox"
        aria-expanded={menuOpen}
        onClick={() => !disabled && setIsOpen((open) => !open)}
        className={`flex items-center justify-between w-full h-10 px-4 bg-white border border-slate-200 rounded-xl text-sm font-semibold text-slate-700 hover:border-slate-300 focus:outline-none focus:ring-2 focus:ring-primary-500/20 focus:border-primary-500 shadow-sm transition-all cursor-pointer disabled:bg-slate-100 disabled:text-slate-400 disabled:cursor-not-allowed ${buttonClassName}`}
      >
        <span className="truncate mr-2">{selectedOption ? selectedOption.label : placeholder}</span>
        <ChevronDown
          size={16}
          className={`text-slate-400 transition-transform duration-200 shrink-0 ${menuOpen ? 'rotate-180' : ''}`}
        />
      </button>

      {menuOpen && (
        <div
          role="listbox"
          className={`absolute left-0 w-full bg-white border border-slate-200 rounded-xl shadow-lg z-50 overflow-hidden ${
            menuPlacement === 'top' ? 'bottom-full mb-1.5' : 'top-full mt-1.5'
          } ${menuClassName}`}
        >
          <div ref={listRef} className="max-h-[240px] overflow-y-auto p-1">
            {options.map((opt) => {
              const isSelected = String(value) === String(opt.value);
              return (
                <button
                  key={opt.value}
                  type="button"
                  role="option"
                  aria-selected={isSelected}
                  disabled={opt.disabled}
                  onClick={() => {
                    if (opt.disabled) return;
                    onChange?.(opt.value);
                    setIsOpen(false);
                  }}
                  className={`w-full text-left px-3 py-2.5 rounded-lg text-sm font-medium transition-colors flex items-center justify-between cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed ${
                    isSelected ? 'bg-primary-50 text-primary-700 font-semibold' : 'hover:bg-slate-50 text-slate-700'
                  } ${optionClassName}`}
                >
                  <span className="truncate whitespace-nowrap mr-2">{opt.label}</span>
                  {isSelected && <Check size={14} className="flex-shrink-0 text-primary-600" />}
                </button>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}

