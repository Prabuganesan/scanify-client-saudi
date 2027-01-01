import { useState, useEffect, useRef } from 'react';
import { createPortal } from 'react-dom';
import { ChevronDown, Plus, Search, Trash2, User } from 'lucide-react';

function MultiSelect({ options, selectedValues = [], onChange, placeholder = 'Select Users', disabled }) {
  const [isOpen, setIsOpen] = useState(false);
  const [searchTerm, setSearchTerm] = useState('');
  const containerRef = useRef(null);
  const dropdownRef = useRef(null);
  const [coords, setCoords] = useState({ top: 0, left: 0, width: 0 });

  const updateCoords = () => {
    if (containerRef.current) {
      const rect = containerRef.current.getBoundingClientRect();
      setCoords({
        top: rect.bottom,
        left: rect.left,
        width: Math.max(rect.width, 320)
      });
    }
  };

  useEffect(() => {
    function handleClickOutside(event) {
      const isOutsideContainer = containerRef.current && !containerRef.current.contains(event.target);
      const isOutsideDropdown = dropdownRef.current && !dropdownRef.current.contains(event.target);
      if (isOutsideContainer && isOutsideDropdown) {
        setIsOpen(false);
        setSearchTerm('');
      }
    }
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, []);

  useEffect(() => {
    if (isOpen) {
      updateCoords();
      window.addEventListener('resize', updateCoords);
      window.addEventListener('scroll', updateCoords, true);
    }
    return () => {
      window.removeEventListener('resize', updateCoords);
      window.removeEventListener('scroll', updateCoords, true);
    };
  }, [isOpen]);

  const toggleOption = (val) => {
    if (selectedValues.includes(val)) {
      onChange(selectedValues.filter(v => v !== val));
    } else {
      onChange([...selectedValues, val]);
    }
  };

  const handleSelectAll = () => {
    onChange(options.map(o => o.value));
  };

  const handleClearAll = () => {
    onChange([]);
  };

  // Only usernames shown on top
  const selectedUsernames = options
    .filter(opt => selectedValues.includes(opt.value))
    .map(opt => opt.username || opt.label || opt.value);

  const getDisplayText = () => {
    if (selectedUsernames.length === 0) return placeholder;
    if (selectedUsernames.length <= 2) return selectedUsernames.join(", ");
    return `${selectedUsernames.slice(0, 2).join(", ")} (+${selectedUsernames.length - 2} more)`;
  };

  const filteredOptions = options.filter(opt => {
    const term = searchTerm.toLowerCase();
    const name = (opt.username || opt.label || '').toLowerCase();
    const email = (opt.email || opt.value || '').toLowerCase();
    return name.includes(term) || email.includes(term);
  });

  return (
    <div className="relative w-full font-sans" ref={containerRef}>
      <button
        type="button"
        disabled={disabled}
        onClick={() => {
          if (isOpen) setSearchTerm('');
          setIsOpen(!isOpen);
        }}
        className={`w-full min-h-[44px] py-1.5 rounded-lg border px-3 text-sm text-left bg-white focus:outline-none focus:border-slate-900 font-semibold disabled:bg-slate-50 disabled:cursor-not-allowed flex items-center justify-between transition-all shadow-3xs ${
          selectedValues.length > 0 ? 'border-slate-300 text-slate-900' : 'border-slate-300 text-slate-400'
        }`}
        title={selectedUsernames.join(', ')}
      >
        <div className="flex items-center gap-1.5 flex-1 min-w-0 pr-2">
          <User size={14} className="text-slate-400 shrink-0" />
          <span className="truncate text-xs font-bold text-slate-800">
            {getDisplayText()}
          </span>
          {selectedValues.length > 2 && (
            <span className="shrink-0 text-[10px] font-black bg-slate-100 text-slate-700 px-1.5 py-0.5 rounded-md border border-slate-200">
              {selectedValues.length} total
            </span>
          )}
        </div>
        <ChevronDown size={14} className="text-slate-400 flex-shrink-0 ml-1" />
      </button>

      {isOpen && createPortal(
        <div
          ref={dropdownRef}
          style={{
            position: 'fixed',
            top: `${coords.top + 4}px`,
            left: `${coords.left}px`,
            width: `${coords.width}px`,
            zIndex: 99999,
          }}
          className="bg-white border border-slate-200 rounded-xl shadow-2xl max-h-72 overflow-hidden py-1 flex flex-col font-sans"
        >
          {/* Search & Actions Header */}
          <div className="p-2 border-b border-slate-100 bg-white sticky top-0 z-10 space-y-2">
            <div className="relative flex items-center">
              <Search size={13} className="absolute left-2.5 text-slate-400 pointer-events-none" />
              <input
                type="text"
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                placeholder="Search username or email..."
                className="w-full pl-8 pr-2.5 py-1.5 text-xs border border-slate-200 rounded-lg focus:outline-none focus:border-slate-900 font-semibold text-slate-800 placeholder:text-slate-400"
                onClick={(e) => e.stopPropagation()}
                autoFocus
              />
            </div>
            {/* Quick Actions Header */}
            <div className="flex items-center justify-between text-[11px] font-bold text-slate-500 px-1">
              <span>{selectedValues.length} of {options.length} selected</span>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={handleSelectAll}
                  className="text-indigo-600 hover:text-indigo-800 hover:underline cursor-pointer"
                >
                  Select All
                </button>
                <span className="text-slate-300">•</span>
                <button
                  type="button"
                  onClick={handleClearAll}
                  className="text-slate-500 hover:text-slate-700 hover:underline cursor-pointer"
                >
                  Clear
                </button>
              </div>
            </div>
          </div>

          <div className="overflow-y-auto max-h-52 py-1 divide-y divide-slate-50">
            {filteredOptions.length === 0 ? (
              <div className="px-3 py-4 text-xs font-semibold text-slate-400 text-center">
                No users found
              </div>
            ) : (
              filteredOptions.map(opt => {
                const isSelected = selectedValues.includes(opt.value);
                const uname = opt.username || opt.label || opt.value;
                const email = opt.email || opt.value;
                return (
                  <label
                    key={opt.value}
                    className={`flex items-center justify-between gap-2 px-3 py-2 hover:bg-slate-50 cursor-pointer select-none transition-colors ${
                      isSelected ? 'bg-indigo-50/50' : ''
                    }`}
                  >
                    <div className="flex items-center gap-2.5 min-w-0 flex-1">
                      <input
                        type="checkbox"
                        checked={isSelected}
                        onChange={() => toggleOption(opt.value)}
                        className="w-4 h-4 rounded border-slate-300 text-slate-900 focus:ring-slate-900 cursor-pointer shrink-0"
                      />
                      <div className="flex flex-col min-w-0">
                        <span className="text-xs font-bold text-slate-900 truncate">
                          {uname}
                        </span>
                        {email && email !== uname && (
                          <span className="text-[10px] font-medium text-slate-500 truncate">
                            {email}
                          </span>
                        )}
                      </div>
                    </div>
                    {isSelected && (
                      <span className="text-[9px] font-black text-indigo-700 bg-indigo-100/70 border border-indigo-200 px-1.5 py-0.5 rounded shrink-0">
                        Selected
                      </span>
                    )}
                  </label>
                );
              })
            )}
          </div>
        </div>,
        document.body
      )}
    </div>
  );
}

export default function ApprovalProcessBuilder({
  uiSteps = [],
  users = [],
  approvalMode,
  setApprovalMode,
  validationErrors = {},
  onAddUiStep,
  onRemoveUiStep,
  onUpdateUiStep,
  isReadOnly = false
}) {
  const userOptions = users.map(u => ({
    value: u.email,
    label: u.username || u.name || u.email?.split('@')[0] || u.email,
    username: u.username || u.name || u.email?.split('@')[0] || u.email,
    email: u.email
  }));

  return (
    <div className="space-y-5 w-full font-sans">
      <h3 className="text-xs font-bold text-slate-800 uppercase tracking-wider mb-2">Approval Configuration</h3>

      {/* Approval Mode */}
      <div className="space-y-3">
        <label className="block text-sm font-semibold text-slate-800 mb-2">Approval Mode</label>
        <div className="flex gap-6 text-sm">
          <label className={`flex items-center gap-2 font-semibold text-slate-755 ${isReadOnly ? 'cursor-not-allowed' : 'cursor-pointer'}`}>
            <input
              type="radio"
              name="approvalMode"
              checked={approvalMode === 'all'}
              onChange={() => setApprovalMode('all')}
              disabled={isReadOnly}
              className="w-4 h-4 accent-primary-600 cursor-pointer disabled:cursor-not-allowed"
            />
            All Users
          </label>
          <label className={`flex items-center gap-2 font-semibold text-slate-755 ${isReadOnly ? 'cursor-not-allowed' : 'cursor-pointer'}`}>
            <input
              type="radio"
              name="approvalMode"
              checked={approvalMode === 'any'}
              onChange={() => setApprovalMode('any')}
              disabled={isReadOnly}
              className="w-4 h-4 accent-primary-600 cursor-pointer disabled:cursor-not-allowed"
            />
            Any One User
          </label>
        </div>
      </div>

      {/* Approval Steps Timeline */}
      <div className="space-y-4 w-full">
        <label className="block text-sm font-semibold text-slate-805">Approval Steps</label>

        <div className="space-y-3.5 max-w-md">
          {uiSteps.map((step, idx) => {
            const hasError = !!validationErrors[`step_${idx}_user`];
            const isLast = idx === uiSteps.length - 1;

            return (
              <div key={step.id || idx} className="space-y-1">
                <div className="flex items-center gap-3 bg-white p-3.5 rounded-xl border border-slate-200 shadow-3xs relative w-full">
                  <span className="text-xs font-semibold text-slate-500 w-24 flex-shrink-0">
                    Approval {idx + 1}
                  </span>

                  <div className="flex-1 min-w-0">
                    <MultiSelect
                      options={userOptions}
                      selectedValues={step.userEmails || []}
                      onChange={vals => onUpdateUiStep(idx, vals)}
                      disabled={isReadOnly}
                      placeholder="▼ Select Users"
                    />
                  </div>

                  {uiSteps.length > 1 && !isReadOnly && (
                    <button
                      type="button"
                      onClick={() => onRemoveUiStep(idx)}
                      className="p-1.5 text-slate-405 hover:text-rose-600 rounded-lg hover:bg-slate-50 flex-shrink-0"
                      title="Delete Step Row"
                    >
                      <Trash2 size={14} />
                    </button>
                  )}

                  {isLast && !isReadOnly && (
                    <button
                      type="button"
                      onClick={onAddUiStep}
                      className="p-2.5 bg-primary-900 hover:bg-primary-850 text-white rounded-lg flex items-center justify-center flex-shrink-0 shadow-3xs transition-colors"
                      title="Add Approval Level"
                    >
                      <Plus size={14} />
                    </button>
                  )}
                </div>

                {hasError && (
                  <span className="text-xs font-bold text-red-500 ml-28 block">
                    {validationErrors[`step_${idx}_user`]}
                  </span>
                )}
              </div>
            );
          })}
        </div>
      </div>

      {validationErrors.steps && (
        <span className="text-xs font-bold text-red-500 block mt-1">{validationErrors.steps}</span>
      )}
    </div>
  );
}
