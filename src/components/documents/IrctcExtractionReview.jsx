
import { useState, useEffect, useRef } from 'react';
import { AlertTriangle, Zap, CheckCircle2, AlertCircle } from 'lucide-react';
import { FieldTooltip } from './EnhancedExtractionReview';
import { DESCRIPTION_OPTIONS, LOCATION_ZONE_OPTIONS, DEPARTMENT_CODE_OPTIONS, ASSET_STATUS_OPTIONS } from '../../irctcConfig';

export default function IrctcExtractionReview({
  doc, extraction, editFields, confidenceValue, confidenceReason, handleFieldChange, getFieldMetadata, saveAttempted, setEditFields
}) {
  const knownKeys = new Set(['invoice_number', 'invoice_date', 'total_amount']);
  const additionalFields = (editFields || []).filter(f => {
    const key = String(f?.key || '').toLowerCase();
    if (key.startsWith('assets.') || key.startsWith('line_items.') || key.startsWith('items.')) return false;
    if (['document_type', 'confidence_score', 'confidence_reason', 'validation_message', 'validation_status'].includes(key)) return false;
    return !knownKeys.has(key);
  });

  const [activeAssetTab, setActiveAssetTab] = useState('0');
  const [isAssetDropdownOpen, setIsAssetDropdownOpen] = useState(false);
  const [focusedOptionIndex, setFocusedOptionIndex] = useState(0);
  const assetDropdownRef = useRef(null);

  useEffect(() => {
    const handleClickOutside = (e) => {
      if (assetDropdownRef.current && !assetDropdownRef.current.contains(e.target)) {
        setIsAssetDropdownOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  return (
    <div className="flex-1 overflow-y-auto overflow-x-hidden p-6 pb-32 custom-scrollbar bg-[#f4f6fa]">
                      <div className="rounded-2xl p-5 flex items-center justify-between border border-slate-100" style={{ background: '#f4f6fa' }}>
                        <div className="flex items-center gap-4">
                          <div className="p-3 bg-white rounded-xl shadow-sm border border-slate-100"><Zap size={22} style={{ color: '#0B132B' }} /></div>
                          <div>
                            <p className="text-[10px] font-black text-slate-400 uppercase tracking-widest">Extraction Confidence</p>
                            <p className="text-xl font-black" style={{ color: '#0B132B' }}>
                              {confidenceValue != null ? Number(confidenceValue).toFixed(0) + '%' : '—'}
                              {confidenceValue != null && confidenceValue >= 90 && !confidenceReason ? (
                                <span className="text-xs font-bold text-emerald-500 ml-2 uppercase">Verified Match</span>
                              ) : (
                                <span className="text-xs font-bold text-amber-500 ml-2 uppercase">Review Recommended</span>
                              )}
                            </p>
                          </div>
                        </div>
                      </div>

                      {/* Show Reason as a Warning if score < 100 or reason exists */}
                      {confidenceReason && (confidenceValue < 100 || confidenceValue === 100) && (
                        <div className="mt-3 mb-6 p-4 rounded-xl border border-amber-100 bg-amber-50 flex items-start gap-3">
                          <AlertTriangle size={18} className="text-amber-500 mt-0.5 flex-shrink-0" />
                          <div>
                            <p className="text-xs font-bold text-amber-800 uppercase tracking-wide mb-1">AI Extraction Note</p>
                            <p className="text-sm font-semibold text-amber-700">{confidenceReason}</p>
                          </div>
                        </div>
                      )}

                      {/* Invoice Header Fields */}
                      {(() => {
                        const INVOICE_HEADER_KEYS = new Set(['invoice_number', 'invoice_date', 'total_amount']);
                        const headerFields = editFields
                          .filter(f => INVOICE_HEADER_KEYS.has(f.key))
                          .sort((a, b) => {
                            const order = ['invoice_number', 'invoice_date', 'total_amount'];
                            return order.indexOf(a.key) - order.indexOf(b.key);
                          });
                        if (!headerFields.length) return null;
                        return (
                          <div className="space-y-4">
                            <h3 className="text-xs font-black uppercase tracking-[0.2em] pb-2 border-b" style={{ color: '#0B132B', borderColor: 'rgba(11,19,43,0.12)' }}>
                              Invoice Details
                            </h3>
                            <div className="grid grid-cols-2 gap-4">
                              {headerFields.map(field => {
                                const metadata = getFieldMetadata(field.key);
                                return (
                                  <div key={field.key}>
                                    <label className="flex items-center gap-2 text-[10px] font-black text-slate-500 uppercase tracking-widest mb-1.5">
                                      {field.label}
                                      <FieldTooltip fieldKey={field.key}>
                                        {field.is_verified ? <CheckCircle2 size={10} className="text-emerald-500" /> : <AlertCircle size={10} className="text-amber-400" />}
                                      </FieldTooltip>
                                    </label>
                                    <input
                                      type="text"
                                      value={field.value || ''}
                                      onChange={e => handleFieldChange(field.key, e.target.value)}
                                      className="w-full border border-slate-200 rounded-xl px-4 py-3 text-sm font-semibold text-slate-800 outline-none transition-all"
                                      style={{ background: '#f8fafc' }}
                                      onFocus={e => { e.target.style.background = '#fff'; e.target.style.borderColor = '#0B132B'; }}
                                      onBlur={e => { e.target.style.background = '#f8fafc'; e.target.style.borderColor = '#e2e8f0'; }}
                                    />
                                  </div>
                                );
                              })}
                            </div>
                          </div>
                        );
                      })()}

                      {/* Asset Tabs */}
                      {(() => {
                        const assetFields = editFields.filter(f => f.key.startsWith('assets.'));
                        if (!assetFields.length) return null;

                        // Group by row index
                        const rows = {};
                        assetFields.forEach(field => {
                          const parts = field.key.split('.');
                          const rowIdx = parts.length >= 2 ? parts[parts.length - 2] : '0';
                          if (!rows[rowIdx]) rows[rowIdx] = [];
                          rows[rowIdx].push(field);
                        });
                        const rowEntries = Object.entries(rows);

                        const handleDropdownKeyDown = (e) => {
                          if (!isAssetDropdownOpen) {
                            if (e.key === 'ArrowDown' || e.key === 'Enter' || e.key === ' ') {
                              e.preventDefault();
                              setIsAssetDropdownOpen(true);
                              const activeIdx = rowEntries.findIndex(([rowIdx]) => rowIdx === activeAssetTab);
                              setFocusedOptionIndex(activeIdx >= 0 ? activeIdx : 0);
                            }
                            return;
                          }

                          if (e.key === 'ArrowDown') {
                            e.preventDefault();
                            setFocusedOptionIndex(prev => (prev + 1) % rowEntries.length);
                          } else if (e.key === 'ArrowUp') {
                            e.preventDefault();
                            setFocusedOptionIndex(prev => (prev - 1 + rowEntries.length) % rowEntries.length);
                          } else if (e.key === 'Enter' || e.key === ' ') {
                            e.preventDefault();
                            if (focusedOptionIndex >= 0 && focusedOptionIndex < rowEntries.length) {
                              setActiveAssetTab(rowEntries[focusedOptionIndex][0]);
                            }
                            setIsAssetDropdownOpen(false);
                          } else if (e.key === 'Escape' || e.key === 'Tab') {
                            setIsAssetDropdownOpen(false);
                          }
                        };

                        const activeRowFields = (rows[activeAssetTab] || rowEntries[0]?.[1] || []).sort((a, b) => {
                          const aCol = a.key.split('.').pop();
                          const bCol = b.key.split('.').pop();
                          const order = [
                            'item_name', 'description', 'original_cost', 'date_of_purchase',
                            'asset_number', 'region_code', 'dept_code', 'asset_code',
                            'location_zone', 'major_category', 'useful_life_years', 'expiry_date',
                            'asset_status', 'depreciation_remaining_percentage'
                          ];
                          const ai = order.indexOf(aCol), bi = order.indexOf(bCol);
                          if (ai !== -1 && bi !== -1) return ai - bi;
                          if (ai !== -1) return -1;
                          if (bi !== -1) return 1;
                          return a.key.localeCompare(b.key);
                        });

                        return (
                          <div className="space-y-4">
                            <h3 className="text-xs font-black uppercase tracking-[0.2em] pb-2 border-b" style={{ color: '#0B132B', borderColor: 'rgba(11,19,43,0.12)' }}>
                              Assets
                              <span className="ml-2 text-[9px] font-bold text-slate-400 normal-case">({rowEntries.length} item{rowEntries.length !== 1 ? 's' : ''})</span>
                            </h3>

                            {/* Asset Selector */}
                            <div className="relative" ref={assetDropdownRef}>
                              {rowEntries.length === 1 ? (
                                <div className="w-full border border-slate-200/80 rounded-xl px-4 py-2.5 text-xs sm:text-sm font-semibold text-slate-700 bg-slate-50/50 truncate whitespace-nowrap overflow-hidden text-ellipsis shadow-sm">
                                  {(() => {
                                    const nameField = rowEntries[0][1].find(f => f.key.endsWith('.item_name'));
                                    return nameField?.value || 'Asset 1';
                                  })()}
                                </div>
                              ) : (
                                <>
                                  <button
                                    type="button"
                                    onClick={() => {
                                      setIsAssetDropdownOpen(prev => !prev);
                                      if (!isAssetDropdownOpen) {
                                        const activeIdx = rowEntries.findIndex(([rowIdx]) => rowIdx === activeAssetTab);
                                        setFocusedOptionIndex(activeIdx >= 0 ? activeIdx : 0);
                                      }
                                    }}
                                    onKeyDown={handleDropdownKeyDown}
                                    className={`w-full border rounded-xl px-4 py-2.5 text-xs sm:text-sm font-semibold text-slate-700 bg-white outline-none flex items-center justify-between transition-all cursor-pointer shadow-sm select-none text-left ${isAssetDropdownOpen
                                        ? 'border-[#0B132B] ring-4 ring-[#0B132B]/5'
                                        : 'border-slate-200/80 hover:border-slate-300'
                                      }`}
                                  >
                                    <span className="truncate pr-4">
                                      {(() => {
                                        const activeEntry = rowEntries.find(([rowIdx]) => rowIdx === activeAssetTab);
                                        const nameField = activeEntry ? activeEntry[1].find(f => f.key.endsWith('.item_name')) : null;
                                        return nameField?.value || `Asset ${Number(activeAssetTab) + 1}`;
                                      })()}
                                    </span>
                                    <svg className={`h-4 w-4 text-slate-500 transition-transform flex-shrink-0 ${isAssetDropdownOpen ? 'rotate-180' : ''}`} fill="none" stroke="currentColor" viewBox="0 0 24 24">
                                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M19 9l-7 7-7-7" />
                                    </svg>
                                  </button>

                                  {isAssetDropdownOpen && (
                                    <div
                                      id="asset-dropdown-list"
                                      className="absolute left-0 right-0 mt-1.5 max-h-[240px] overflow-y-auto bg-white border border-slate-200 rounded-xl shadow-lg z-50 py-1.5 focus:outline-none"
                                    >
                                      {rowEntries.map(([rowIdx, rowFields], index) => {
                                        const nameField = rowFields.find(f => f.key.endsWith('.item_name'));
                                        const label = nameField?.value || `Asset ${Number(rowIdx) + 1}`;
                                        const isSelected = rowIdx === activeAssetTab;
                                        const isFocused = index === focusedOptionIndex;

                                        return (
                                          <button
                                            key={rowIdx}
                                            id={`asset-opt-${index}`}
                                            type="button"
                                            onClick={() => {
                                              setActiveAssetTab(rowIdx);
                                              setIsAssetDropdownOpen(false);
                                            }}
                                            className={`w-full text-left px-4 py-2 text-xs sm:text-sm font-semibold transition-all truncate block ${isSelected
                                                ? 'bg-[#0B132B] text-white'
                                                : isFocused
                                                  ? 'bg-slate-100 text-slate-800'
                                                  : 'text-slate-700 hover:bg-slate-50'
                                              }`}
                                          >
                                            {label}
                                          </button>
                                        );
                                      })}
                                    </div>
                                  )}
                                </>
                              )}
                            </div>

                            {/* Active Asset Fields */}
                            <div className="grid grid-cols-2 gap-4 bg-slate-50/50 p-5 rounded-2xl border border-slate-200/60">
                              {activeRowFields.map(field => {
                                const fieldName = field.key.split('.').pop();
                                const isFullWidth = ['item_name', 'description'].includes(fieldName);

                                const isMandatory = [
                                  'asset_number', 'region_code', 'asset_code', 'major_category',
                                  'dept_code', 'department_code', 'location_zone', 'asset_status', 'description'
                                ].includes(fieldName);
                                
                                let isEmpty = !String(field.value || '').trim();
                                if (isMandatory) {
                                  if (fieldName === 'description') {
                                    isEmpty = isEmpty || !DESCRIPTION_OPTIONS.includes(field.value);
                                  } else if (fieldName === 'location_zone') {
                                    isEmpty = isEmpty || !LOCATION_ZONE_OPTIONS.includes(field.value);
                                  } else if (fieldName === 'dept_code' || fieldName === 'department_code') {
                                    isEmpty = isEmpty || !DEPARTMENT_CODE_OPTIONS.includes(field.value);
                                  } else if (fieldName === 'asset_status') {
                                    const rawIsEmpty = isEmpty || !ASSET_STATUS_OPTIONS.includes(field.value);
                                    const originalField = extraction?.fields?.find(of => of.key === field.key);
                                    const originalValue = originalField ? originalField.value : '';
                                    const originalIsEmpty = !String(originalValue || '').trim() || !ASSET_STATUS_OPTIONS.includes(originalValue);
                                    isEmpty = rawIsEmpty || (field.is_verified === 0 && originalIsEmpty);
                                  }
                                }

                                let borderClass = "border-slate-200 focus:border-[#0B132B] focus:ring-1 focus:ring-[#0B132B]/20";
                                if (isMandatory) {
                                  if (isEmpty) {
                                    borderClass = saveAttempted
                                      ? "border-red-500 focus:border-red-600 focus:ring-2 focus:ring-red-100"
                                      : "border-blue-500 focus:border-blue-600 focus:ring-2 focus:ring-blue-100";
                                  }
                                }

                                let inputEl;
                                if (fieldName === 'description') {
                                  inputEl = (
                                    <select
                                      value={field.value || ''}
                                      onChange={e => handleFieldChange(field.key, e.target.value)}
                                      className={`w-full border rounded-xl px-3 py-2 text-sm font-semibold text-slate-800 bg-white outline-none transition-all ${borderClass}`}
                                      disabled={!isEditable}
                                    >
                                      <option value="">Select Description...</option>
                                      {DESCRIPTION_OPTIONS.map(opt => <option key={opt} value={opt}>{opt}</option>)}
                                    </select>
                                  );
                                } else if (fieldName === 'location_zone') {
                                  inputEl = (
                                    <select
                                      value={field.value || ''}
                                      onChange={e => handleFieldChange(field.key, e.target.value)}
                                      className={`w-full border rounded-xl px-3 py-2 text-sm font-semibold text-slate-800 bg-white outline-none transition-all ${borderClass}`}
                                      disabled={!isEditable}
                                    >
                                      <option value="">Select Location...</option>
                                      {LOCATION_ZONE_OPTIONS.map(opt => <option key={opt} value={opt}>{opt}</option>)}
                                    </select>
                                  );
                                } else if (fieldName === 'dept_code' || fieldName === 'department_code') {
                                  inputEl = (
                                    <select
                                      value={field.value || ''}
                                      onChange={e => handleFieldChange(field.key, e.target.value)}
                                      className={`w-full border rounded-xl px-3 py-2 text-sm font-semibold text-slate-800 bg-white outline-none transition-all ${borderClass}`}
                                      disabled={!isEditable}
                                    >
                                      <option value="">Select Department...</option>
                                      {DEPARTMENT_CODE_OPTIONS.map(opt => <option key={opt} value={opt}>{opt}</option>)}
                                    </select>
                                  );
                                } else if (fieldName === 'asset_status') {
                                  inputEl = (
                                    <select
                                      value={field.value || ''}
                                      onChange={e => handleFieldChange(field.key, e.target.value)}
                                      className={`w-full border rounded-xl px-3 py-2 text-sm font-semibold text-slate-800 bg-white outline-none transition-all ${borderClass}`}
                                      disabled={!isEditable}
                                    >
                                      <option value="">Select Status...</option>
                                      {ASSET_STATUS_OPTIONS.map(opt => <option key={opt} value={opt}>{opt}</option>)}
                                    </select>
                                  );
                                } else if (['useful_life_years', 'expiry_date', 'depreciation_remaining_percentage'].includes(fieldName)) {
                                  inputEl = (
                                    <input type="text" value={field.value || ''} readOnly
                                      className="w-full border border-slate-100 rounded-xl px-3 py-2 text-sm font-bold text-slate-500 bg-slate-100/60 outline-none cursor-not-allowed" />
                                  );
                                } else {
                                  inputEl = (
                                    <input type="text" value={field.value || ''}
                                      onChange={e => handleFieldChange(field.key, e.target.value)}
                                      className={`w-full border rounded-xl px-3 py-2 text-sm font-semibold text-slate-800 outline-none transition-all ${borderClass}`}
                                      style={{ background: '#fff' }}
                                      disabled={!isEditable}
                                    />
                                  );
                                }

                                const metadata = getFieldMetadata(field.key);
                                return (
                                  <div key={field.key} className={isFullWidth ? 'col-span-2' : 'col-span-2 sm:col-span-1'}>
                                    <label className="flex items-center gap-2 text-[10px] font-black text-slate-500 uppercase tracking-widest mb-1.5">
                                      {field.label}
                                      <FieldTooltip fieldKey={field.key}>
                                        {field.is_verified ? <CheckCircle2 size={10} className="text-emerald-500" /> : <AlertCircle size={10} className="text-amber-400" />}
                                      </FieldTooltip>
                                    </label>
                                    {inputEl}
                                  </div>
                                );
                              })}
                            </div>
                          </div>
                        );
                      })()}

                      {additionalFields.length > 0 && (
                        <div className="space-y-4">
                          <h3 className="text-xs font-black uppercase tracking-[0.2em] pb-2 border-b text-slate-700 border-primary-500/15" style={{ color: '#0B132B', borderColor: 'rgba(11,19,43,0.12)' }}>
                            Additional Extracted Fields
                          </h3>
                          <div className="grid grid-cols-2 gap-4">
                            {additionalFields.map((field) => {
                              const label = field.label || field.key.split('.').pop().replace(/_/g, ' ').replace(/\b\w/g, l => l.toUpperCase());
                              return (
                                <div key={field.key}>
                                  <label className="flex items-center gap-2 text-[10px] font-black text-slate-500 uppercase tracking-widest mb-1.5">
                                    {label}
                                    <FieldTooltip fieldKey={field.key}>
                                      {field.is_verified ? <CheckCircle2 size={10} className="text-emerald-500" /> : <AlertCircle size={10} className="text-amber-400" />}
                                    </FieldTooltip>
                                  </label>
                                  <input
                                    type="text"
                                    value={field.value || ''}
                                    onChange={e => handleFieldChange(field.key, e.target.value)}
                                    className="w-full border border-slate-200 rounded-xl px-4 py-3 text-sm font-semibold text-slate-850 outline-none transition-all"
                                    style={{ background: '#f8fafc' }}
                                    onFocus={e => { e.target.style.background = '#fff'; e.target.style.borderColor = '#0B132B'; }}
                                    onBlur={e => { e.target.style.background = '#f8fafc'; e.target.style.borderColor = '#e2e8f0'; }}
                                  />
                                </div>
                              );
                            })}
                          </div>
                        </div>
                      )}
    </div>
  );
}
