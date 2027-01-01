import React, { useMemo, useState, useEffect, useRef } from 'react';
import { Plus, X, Tag as TagIcon } from 'lucide-react';
import APIbridge from '../../services/APIbridge';

export function getExtractedVendorName(doc, editFields) {
  const isVendorKey = (k) => {
    if (!k || typeof k !== 'string') return false;
    const norm = k.toLowerCase().replace(/[^a-z0-9]/g, '');
    return (
      norm === 'vendorname' ||
      norm === 'vendor' ||
      norm === 'suppliername' ||
      norm === 'supplier' ||
      norm === 'vendordetailsname' ||
      norm === 'vendordetails' ||
      norm === 'headervendorname' ||
      norm === 'billername' ||
      norm === 'biller' ||
      norm === 'sellername' ||
      norm === 'seller' ||
      norm === 'companyname' ||
      norm === 'partyname' ||
      norm.endsWith('vendorname') ||
      norm.endsWith('suppliername')
    );
  };

  const extractVal = (obj) => {
    if (!obj) return null;
    if (typeof obj === 'string') return obj.trim();
    if (typeof obj === 'number') return String(obj).trim();
    if (typeof obj === 'object') {
      const v = obj.value ?? obj.field_value ?? obj.val ?? obj.text ?? obj.name ?? obj.v;
      if (v && (typeof v === 'string' || typeof v === 'number') && String(v).trim()) {
        return String(v).trim();
      }
    }
    return null;
  };

  const isValidName = (n) => {
    if (!n) return false;
    const norm = String(n).trim().toLowerCase();
    return !['n/a', 'na', 'null', 'undefined', 'vendor', '-', 'none', 'blank', 'empty'].includes(norm) && norm.length > 0;
  };

  if (Array.isArray(editFields)) {
    for (const f of editFields) {
      if (!f) continue;
      const keyCandidates = [f.key, f.field_key, f.label, f.name, f.field_name, f.id];
      if (keyCandidates.some(k => isVendorKey(k))) {
        const val = extractVal(f);
        if (isValidName(val)) return val;
      }
    }
  }

  if (doc) {
    if (doc.vendor_name && typeof doc.vendor_name === 'string' && isValidName(doc.vendor_name)) {
      return doc.vendor_name.trim();
    }

    const rawExt = doc.extracted_data || doc.extractedData || doc.matching_data || doc.extracted_fields || doc.raw_extraction;
    let ext = rawExt;
    if (typeof rawExt === 'string') {
      try { ext = JSON.parse(rawExt); } catch (e) {}
    }

    if (ext && typeof ext === 'object') {
      if (Array.isArray(ext)) {
        for (const f of ext) {
          if (!f) continue;
          const keyCandidates = [f.key, f.field_key, f.label, f.name, f.field_name];
          if (keyCandidates.some(k => isVendorKey(k))) {
            const val = extractVal(f);
            if (isValidName(val)) return val;
          }
        }
      } else {
        const header = ext.header || ext;
        for (const key of Object.keys(header || {})) {
          if (isVendorKey(key)) {
            const val = extractVal(header[key]);
            if (isValidName(val)) return val;
          }
        }
        if (ext.vendorDetails?.name && typeof ext.vendorDetails.name === 'string' && isValidName(ext.vendorDetails.name)) {
          return ext.vendorDetails.name.trim();
        }
        if (ext.vendor_details?.name && typeof ext.vendor_details.name === 'string' && isValidName(ext.vendor_details.name)) {
          return ext.vendor_details.name.trim();
        }
      }
    }
  }

  return null;
}

export default function DocumentTagsSection({
  doc,
  editFields,
  removeTag,
  newTag,
  setNewTag,
  addTag,
  themeColor = '#0B132B',
  headerBg = '#1c2d43'
}) {
  const [libraryTags, setLibraryTags] = useState([]);
  const [showDropdown, setShowDropdown] = useState(false);
  const dropdownRef = useRef(null);

  useEffect(() => {
    let isMounted = true;
    APIbridge.callMethod('tags.list')
      .then(rows => {
        if (isMounted && Array.isArray(rows)) {
          setLibraryTags(rows);
        }
      })
      .catch(err => {
        console.error('Failed to load library tags', err);
      });
    return () => { isMounted = false; };
  }, []);

  useEffect(() => {
    const handleClickOutside = (e) => {
      if (dropdownRef.current && !dropdownRef.current.contains(e.target)) {
        setShowDropdown(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  const existingTags = useMemo(() => {
    if (!doc?.tags) return [];
    let list = [];
    if (Array.isArray(doc.tags)) {
      list = doc.tags;
    } else if (typeof doc.tags === 'string') {
      list = doc.tags.split(',');
    }
    return list
      .flatMap(t => String(t).split(','))
      .map(t => t.trim())
      .filter(Boolean);
  }, [doc?.tags]);

  const extractedVendorName = useMemo(() => {
    return getExtractedVendorName(doc, editFields);
  }, [doc, editFields]);

  const isSuggestedTagAdded = useMemo(() => {
    if (!extractedVendorName) return false;
    const targetNorm = extractedVendorName.trim().toLowerCase();
    return existingTags.some(t => t.trim().toLowerCase() === targetNorm);
  }, [extractedVendorName, existingTags]);

  const matchingLibrarySuggestions = useMemo(() => {
    if (!newTag || !newTag.trim()) return [];
    const query = newTag.trim().toLowerCase();
    return libraryTags.filter(t => {
      const name = (t.tag_name || t.name || '').trim();
      if (!name) return false;
      const isAlreadyAdded = existingTags.some(ex => ex.toLowerCase() === name.toLowerCase());
      return !isAlreadyAdded && name.toLowerCase().includes(query);
    });
  }, [newTag, libraryTags, existingTags]);

  const handleManualAdd = (e) => {
    if (e) e.preventDefault();
    if (newTag && newTag.trim()) {
      addTag(newTag.trim());
      setShowDropdown(false);
    }
  };

  const handleSelectSuggestion = (tagName) => {
    addTag(tagName);
    setNewTag('');
    setShowDropdown(false);
  };

  return (
    <div className="bg-white rounded-xl shadow-sm border border-slate-200 overflow-hidden">
      <div
        className="px-4 py-2.5 text-white text-[10px] font-black uppercase tracking-widest flex items-center justify-between"
        style={{ background: headerBg }}
      >
        <span>Document Tags</span>
      </div>
      <div className="p-5">
        {/* Tag chips */}
        <div className="flex flex-wrap gap-1.5 mb-3 min-h-[24px]">
          {existingTags.map(tag => (
            <span
              key={tag}
              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[10px] font-bold border border-slate-200 bg-slate-100 text-slate-700 group"
            >
              {tag}
              <button
                type="button"
                onClick={() => removeTag(tag)}
                className="opacity-0 group-hover:opacity-100 text-slate-400 hover:text-rose-500 transition-all"
              >
                <X size={10} />
              </button>
            </span>
          ))}
          {existingTags.length === 0 && (
            <p className="text-[10px] text-slate-300 font-medium">No tags yet</p>
          )}
        </div>

        {/* Tag input with Tag Library Autocomplete suggestions */}
        <div className="relative" ref={dropdownRef}>
          <form onSubmit={handleManualAdd} className="flex gap-2">
            <input
              type="text"
              placeholder="Type a tag and press Enter…"
              value={newTag}
              onChange={e => {
                setNewTag(e.target.value);
                setShowDropdown(true);
              }}
              onFocus={() => setShowDropdown(true)}
              className="flex-1 text-xs font-bold bg-slate-50 border border-slate-200 rounded-lg px-3 py-2 outline-none focus:border-indigo-400 focus:ring-2 focus:ring-indigo-50 transition-all"
            />
            <button
              type="submit"
              className="px-3 py-2 text-white rounded-lg text-[10px] font-black flex items-center gap-1 cursor-pointer"
              style={{ background: themeColor }}
            >
              <Plus size={12} /> Add
            </button>
          </form>

          {/* Library Tag Autocomplete Dropdown */}
          {showDropdown && matchingLibrarySuggestions.length > 0 && (
            <div className="absolute left-0 right-0 top-full mt-1.5 z-30 bg-white rounded-xl border border-slate-200 shadow-xl max-h-48 overflow-y-auto py-1 text-xs animate-in fade-in duration-100">
              <div className="px-3 py-1 text-[10px] font-extrabold uppercase tracking-wider text-slate-400 border-b border-slate-100">
                Tag Library Suggestions
              </div>
              {matchingLibrarySuggestions.map(item => {
                const name = item.tag_name || item.name;
                const colour = item.colour || '#4f46e5';
                return (
                  <button
                    key={name}
                    type="button"
                    onMouseDown={(e) => {
                      e.preventDefault();
                      handleSelectSuggestion(name);
                    }}
                    className="w-full px-3 py-2 text-left hover:bg-indigo-50/70 flex items-center justify-between group transition-colors cursor-pointer"
                  >
                    <div className="flex items-center gap-2 min-w-0">
                      <span className="w-2.5 h-2.5 rounded-full flex-shrink-0" style={{ backgroundColor: colour }} />
                      <span className="font-bold text-slate-700 group-hover:text-indigo-600 truncate">#{name}</span>
                    </div>
                    <span className="text-[10px] font-semibold text-slate-400 group-hover:text-indigo-500 flex items-center gap-1">
                      <Plus size={11} /> Add
                    </span>
                  </button>
                );
              })}
            </div>
          )}
        </div>

        {/* Suggested Tag Section */}
        <div className="mt-4 pt-3 border-t border-slate-100">
          <p className="text-[10px] font-bold text-slate-400 uppercase tracking-wider mb-2">Suggested Tag</p>
          {extractedVendorName && !isSuggestedTagAdded ? (
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => addTag(extractedVendorName)}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold border border-indigo-200 bg-indigo-50 hover:bg-indigo-100 text-indigo-700 transition-all cursor-pointer shadow-sm group"
                title="Click to add as document tag"
              >
                <Plus size={12} className="text-indigo-500 group-hover:scale-110 transition-transform" />
                <span>{extractedVendorName}</span>
              </button>
            </div>
          ) : (
            <p className="text-[10px] text-slate-400 font-medium">No tag suggestions available</p>
          )}
        </div>
      </div>
    </div>
  );
}

