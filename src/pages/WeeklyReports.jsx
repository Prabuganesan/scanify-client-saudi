import React, { useState, useEffect, useMemo, useRef } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  ArrowLeft, ArrowRight, CalendarRange, Mail, Clock, Plus, Trash2, CheckCircle2,
  AlertCircle, RefreshCw, Send, Save, Download, FileSpreadsheet,
  Settings, History, Server, Shield, Check, X, ChevronDown, ChevronUp,
  Layers, Filter, Eye, Edit3, Lock, Unlock, HelpCircle, ExternalLink,
  Calendar, FileText, CheckSquare, Square, UserCheck, Key, Play,
  ChevronLeft, ChevronRight, ChevronsLeft, ChevronsRight, Image, Info,
  Search, Link2, Plug, XCircle, EyeOff, Paperclip, RotateCcw, RotateCw, GripVertical,
  Copy, Users
} from 'lucide-react';
import APIbridge from '../services/APIbridge';
import { useApp } from '../context/AppContext';
import * as XLSX from 'xlsx';
import gmailLogo from '../assets/logos/gmail.svg';
import outlookLogo from '../assets/logos/outlook.svg';
import zohomailLogo from '../assets/logos/zohomail.svg';

// ── Email Tag Input Component (Box chips that expand dynamically) ───────────
function EmailTagInput({ label, required, value, onChange, placeholder }) {
  const [inputValue, setInputValue] = useState('');

  const emails = useMemo(() => {
    if (!value) return [];
    if (Array.isArray(value)) return value;
    return value.split(',').map(e => e.trim()).filter(Boolean);
  }, [value]);

  const addEmail = (raw) => {
    const trimmed = raw.trim().replace(/,/g, '');
    if (!trimmed) return;
    if (!emails.includes(trimmed)) {
      const next = [...emails, trimmed];
      onChange(next.join(', '));
    }
    setInputValue('');
  };

  const removeEmail = (index) => {
    const next = emails.filter((_, idx) => idx !== index);
    onChange(next.join(', '));
  };

  const handleKeyDown = (e) => {
    if (e.key === 'Enter' || e.key === ',' || e.key === ' ') {
      e.preventDefault();
      addEmail(inputValue);
    } else if (e.key === 'Backspace' && !inputValue && emails.length > 0) {
      removeEmail(emails.length - 1);
    }
  };

  return (
    <div>
      <label className="block text-xs font-bold text-slate-800 mb-1.5">
        {label} {required && <span className="text-rose-500">*</span>}
      </label>
      <div className="flex flex-wrap items-center gap-1.5 p-2 bg-slate-50 border border-slate-200 rounded-lg min-h-[42px] focus-within:bg-white focus-within:border-slate-800 transition-colors">
        {emails.map((email, idx) => (
          <span
            key={idx}
            className="inline-flex items-center gap-1.5 px-2.5 py-1 bg-white border border-slate-300 rounded text-xs text-slate-800 font-medium shadow-2xs"
          >
            <span>{email}</span>
            <button
              type="button"
              onClick={() => removeEmail(idx)}
              className="text-slate-400 hover:text-rose-600 rounded-full p-0.5 cursor-pointer"
            >
              <X size={12} />
            </button>
          </span>
        ))}
        <input
          type="email"
          value={inputValue}
          onChange={e => setInputValue(e.target.value)}
          onKeyDown={handleKeyDown}
          onBlur={() => addEmail(inputValue)}
          placeholder=""
          className="flex-1 min-w-[150px] bg-transparent text-xs text-slate-800 outline-none p-1 font-mono"
        />
      </div>
    </div>
  );
}

// ── Filter Substring Match Highlighter ──────────────────────────────────────
function HighlightMatch({ text, query }) {
  if (!query || !text) return text || '';
  const str = String(text);
  const q = String(query).trim();
  if (!q) return str;
  try {
    const regex = new RegExp(`(${q.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')})`, 'gi');
    const parts = str.split(regex);
    return (
      <>
        {parts.map((part, i) =>
          regex.test(part) ? (
            <mark key={i} className="bg-amber-200/90 text-amber-950 rounded px-0.5 font-bold">
              {part}
            </mark>
          ) : (
            part
          )
        )}
      </>
    );
  } catch (e) {
    return str;
  }
}

// ── Custom Filter Dropdown (Replaces Browser Default Select) ──────────────────
function CustomFilterDropdown({ value, onChange, options = [], placeholder = 'All', align = 'left' }) {
  const [isOpen, setIsOpen] = useState(false);
  const containerRef = useRef(null);

  useEffect(() => {
    const handleClickOutside = (e) => {
      if (containerRef.current && !containerRef.current.contains(e.target)) {
        setIsOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  const selectedOpt = options.find(o => o.value === value);
  const displayLabel = selectedOpt?.label || placeholder;
  const isActive = Boolean(value && value !== 'all');

  return (
    <div ref={containerRef} className="relative w-full">
      <button
        type="button"
        onClick={() => setIsOpen(prev => !prev)}
        className={`w-full h-[30px] px-2.5 py-1 text-xs rounded-lg border transition-all flex items-center justify-between gap-1.5 cursor-pointer select-none text-left shadow-2xs ${
          isActive
            ? 'bg-primary-50/80 border-primary-500 text-primary-950 font-bold ring-1 ring-primary-500/30'
            : 'bg-slate-50/70 border-slate-200 text-slate-700 hover:bg-white hover:border-slate-300 font-medium'
        }`}
      >
        <span className="truncate">{displayLabel}</span>
        <ChevronDown size={12} className={`text-slate-400 transition-transform duration-150 shrink-0 ml-1 ${isOpen ? 'rotate-180' : ''}`} />
      </button>

      {isOpen && (
        <div className={`absolute ${align === 'right' ? 'right-0' : 'left-0'} top-[calc(100%+4px)] z-50 min-w-[130px] w-full bg-white border border-slate-200 rounded-xl shadow-xl py-1 overflow-hidden animate-in fade-in zoom-in-95 duration-100`}>
          <div className="max-h-56 overflow-y-auto divide-y divide-slate-50">
            {options.map((opt) => {
              const isSelected = opt.value === value;
              return (
                <button
                  key={opt.value}
                  type="button"
                  onClick={() => {
                    onChange(opt.value);
                    setIsOpen(false);
                  }}
                  className={`w-full px-3 py-1.5 text-xs text-left flex items-center justify-between gap-2 transition-colors cursor-pointer ${
                    isSelected
                      ? 'bg-primary-50 text-primary-900 font-bold'
                      : 'text-slate-700 hover:bg-slate-50 font-medium'
                  }`}
                >
                  <span className="truncate">{opt.label}</span>
                  {isSelected && <Check size={12} className="text-primary-800 shrink-0" />}
                </button>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}

// ── In-Flow Expandable Dropdown (Expands inline, pushing elements down) ───────
function InFlowDropdown({ label, value, options = [], onChange, placeholder, className = '' }) {
  const [isOpen, setIsOpen] = useState(false);
  const [search, setSearch] = useState('');
  const containerRef = useRef(null);

  useEffect(() => {
    const handleClickOutside = (e) => {
      if (containerRef.current && !containerRef.current.contains(e.target)) {
        setIsOpen(false);
        setSearch('');
      }
    };
    if (isOpen) {
      document.addEventListener('mousedown', handleClickOutside);
    }
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, [isOpen]);

  const selectedOption = (options || []).find(o => o.value === value || o.label === value);
  const displayText = selectedOption?.label || value || placeholder || 'All Cabinets';

  const filteredOptions = (options || []).filter(opt => {
    if (!search.trim()) return true;
    const labelText = String(opt.label !== undefined ? opt.label : opt).toLowerCase();
    return labelText.includes(search.trim().toLowerCase());
  });

  return (
    <div ref={containerRef} className={className}>
      {label && <label className="block text-xs font-bold text-slate-700 mb-1.5">{label}</label>}
      <div className={`border rounded-xl bg-slate-50 overflow-hidden transition-all shadow-2xs ${isOpen ? 'border-indigo-500 ring-2 ring-indigo-100 bg-white' : 'border-slate-200'}`}>
        <button
          type="button"
          onClick={() => {
            setIsOpen(prev => !prev);
            setSearch('');
          }}
          className="w-full px-3 py-2 text-xs font-semibold text-slate-700 flex items-center justify-between hover:bg-slate-100/70 transition-colors cursor-pointer select-none"
        >
          <span className="truncate">{displayText}</span>
          <ChevronDown size={14} className={`text-slate-500 transition-transform duration-200 shrink-0 ml-1.5 ${isOpen ? 'rotate-180 text-indigo-600' : ''}`} />
        </button>

        {isOpen && (
          <div className="border-t border-slate-200 bg-white animate-in fade-in duration-150">
            {options.length > 5 && (
              <div className="p-2 border-b border-slate-100 bg-slate-50/70">
                <div className="relative">
                  <Search size={12} className="absolute left-2.5 top-1/2 -translate-y-1/2 text-slate-400" />
                  <input
                    type="text"
                    value={search}
                    onChange={(e) => setSearch(e.target.value)}
                    placeholder="Search cabinet..."
                    className="w-full pl-7 pr-2 py-1 text-xs bg-white border border-slate-200 rounded-lg outline-none focus:border-indigo-500 text-slate-800"
                    onClick={(e) => e.stopPropagation()}
                  />
                </div>
              </div>
            )}
            <div className="max-h-52 overflow-y-auto divide-y divide-slate-100">
              {filteredOptions.length === 0 ? (
                <div className="p-3 text-center text-xs text-slate-400">No cabinets found</div>
              ) : (
                filteredOptions.map(opt => {
                  const optVal = opt.value !== undefined ? opt.value : opt;
                  const optLabel = opt.label !== undefined ? opt.label : opt;
                  const isSelected = optVal === value || optLabel === value;
                  return (
                    <button
                      key={optVal}
                      type="button"
                      onClick={() => {
                        onChange(optVal);
                        setIsOpen(false);
                        setSearch('');
                      }}
                      className={`w-full px-3 py-2 text-xs text-left transition-colors flex items-center justify-between cursor-pointer select-none ${
                        isSelected ? 'bg-indigo-50 font-bold text-indigo-900' : 'text-slate-700 hover:bg-slate-50 font-medium'
                      }`}
                    >
                      <span className="truncate">{optLabel}</span>
                      {isSelected && <Check size={13} className="text-indigo-600 shrink-0 ml-1.5" />}
                    </button>
                  );
                })
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

// ── Custom Toolbar Dropdown (Preserves text selection & closes cleanly) ───────
function ToolbarDropdown({ value, options, onSelect, placeholder }) {
  const [isOpen, setIsOpen] = useState(false);
  const containerRef = useRef(null);

  useEffect(() => {
    const handleOutsideClick = (e) => {
      if (containerRef.current && !containerRef.current.contains(e.target)) {
        setIsOpen(false);
      }
    };
    if (isOpen) {
      document.addEventListener('mousedown', handleOutsideClick);
    }
    return () => {
      document.removeEventListener('mousedown', handleOutsideClick);
    };
  }, [isOpen]);

  const currentLabel = options.find(o => o.value === value)?.label || placeholder;

  return (
    <div ref={containerRef} className="relative inline-block">
      <button
        type="button"
        onMouseDown={e => {
          e.preventDefault();
          setIsOpen(!isOpen);
        }}
        className="px-2 py-0.5 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded hover:bg-slate-100 flex items-center gap-1 cursor-pointer transition-colors"
      >
        <span>{currentLabel}</span>
        <ChevronDown size={11} className={`text-slate-500 transition-transform duration-200 ${isOpen ? 'rotate-180' : ''}`} />
      </button>

      {isOpen && (
        <div className="absolute top-full left-0 mt-1 bg-white border border-slate-200 rounded-lg shadow-xl py-1 z-50 min-w-[120px] max-h-48 overflow-y-auto">
          {options.map(opt => (
            <button
              key={opt.value}
              type="button"
              onMouseDown={e => {
                e.preventDefault();
                onSelect(opt.value);
                setIsOpen(false);
              }}
              className={`w-full px-3 py-1.5 text-xs text-left transition-colors flex items-center justify-between cursor-pointer ${
                opt.value === value ? 'bg-slate-100 font-bold text-slate-900' : 'text-slate-700 hover:bg-slate-50'
              }`}
            >
              <span>{opt.label}</span>
              {opt.value === value && <Check size={11} className="text-slate-900" />}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

// ── Rich Text Editor (Only selected text styled bold/italic/font/color) ───────
function RichBodyEditor({ label, required, value, onChange, placeholder, minHeight = "70px" }) {
  const editorRef = useRef(null);
  const savedRangeRef = useRef(null);
  const [currentFont, setCurrentFont] = useState('Arial, sans-serif');
  const [currentSize, setCurrentSize] = useState('3');

  useEffect(() => {
    if (editorRef.current && editorRef.current.innerHTML !== (value || '')) {
      editorRef.current.innerHTML = value || '';
    }
  }, [value]);

  const saveSelection = () => {
    const sel = window.getSelection();
    if (sel && sel.rangeCount > 0 && editorRef.current) {
      const range = sel.getRangeAt(0);
      if (editorRef.current.contains(range.commonAncestorContainer)) {
        savedRangeRef.current = range.cloneRange();
      }
    }
  };

  const restoreSelection = () => {
    if (savedRangeRef.current && editorRef.current) {
      const sel = window.getSelection();
      sel.removeAllRanges();
      sel.addRange(savedRangeRef.current);
    }
  };

  const exec = (command, val = null) => {
    if (editorRef.current) {
      editorRef.current.focus();
      restoreSelection();
    }
    document.execCommand(command, false, val);
    saveSelection();
    if (editorRef.current) {
      onChange(editorRef.current.innerHTML);
    }
  };

  const applyColor = (color) => {
    if (editorRef.current) {
      editorRef.current.focus();
      restoreSelection();
    }
    document.execCommand('foreColor', false, color);
    saveSelection();
    if (editorRef.current) {
      onChange(editorRef.current.innerHTML);
    }
  };

  const fontOptions = [
    { value: 'Arial, sans-serif', label: 'Arial' },
    { value: 'Inter, sans-serif', label: 'Inter' },
    { value: 'Georgia, serif', label: 'Georgia' },
    { value: 'monospace', label: 'Monospace' },
  ];

  const sizeOptions = [
    { value: '2', label: '10 pt' },
    { value: '3', label: '12 pt' },
    { value: '4', label: '14 pt' },
    { value: '5', label: '18 pt' },
  ];

  return (
    <div>
      {label && (
        <label className="block text-xs font-bold text-slate-800 mb-1.5">
          {label} {required && <span className="text-rose-500">*</span>}
        </label>
      )}
      <div className="border border-slate-200 rounded-lg overflow-visible focus-within:border-slate-800">
        <div className="bg-slate-50 border-b border-slate-200 px-2.5 py-1.5 flex items-center gap-2 text-xs text-slate-700 flex-wrap relative z-20">
          <button
            type="button"
            onMouseDown={e => { e.preventDefault(); exec('bold'); }}
            className="w-6 h-6 flex items-center justify-center hover:bg-slate-200 rounded font-bold cursor-pointer"
            title="Bold"
          >
            B
          </button>
          <button
            type="button"
            onMouseDown={e => { e.preventDefault(); exec('italic'); }}
            className="w-6 h-6 flex items-center justify-center hover:bg-slate-200 rounded italic cursor-pointer font-serif"
            title="Italic"
          >
            I
          </button>
          <button
            type="button"
            onMouseDown={e => { e.preventDefault(); exec('underline'); }}
            className="w-6 h-6 flex items-center justify-center hover:bg-slate-200 rounded underline cursor-pointer"
            title="Underline"
          >
            U
          </button>
          <span className="text-slate-300">|</span>

          {/* Font dropdown */}
          <ToolbarDropdown
            value={currentFont}
            options={fontOptions}
            placeholder="Font"
            onSelect={val => {
              setCurrentFont(val);
              exec('fontName', val);
            }}
          />

          {/* Size dropdown */}
          <ToolbarDropdown
            value={currentSize}
            options={sizeOptions}
            placeholder="Size"
            onSelect={val => {
              setCurrentSize(val);
              exec('fontSize', val);
            }}
          />

          <span className="text-slate-300">|</span>

          {/* Color palette icon alone */}
          <label className="w-6 h-6 flex items-center justify-center hover:bg-slate-200 rounded cursor-pointer relative" title="Text Color">
            <span className="text-sm">🎨</span>
            <input
              type="color"
              onMouseDown={() => saveSelection()}
              onInput={e => applyColor(e.target.value)}
              onChange={e => applyColor(e.target.value)}
              className="w-6 h-6 opacity-0 absolute cursor-pointer inset-0"
            />
          </label>
        </div>
        <div
          ref={editorRef}
          contentEditable
          onMouseUp={saveSelection}
          onKeyUp={saveSelection}
          onSelect={saveSelection}
          onInput={() => {
            saveSelection();
            if (editorRef.current) onChange(editorRef.current.innerHTML);
          }}
          className="p-3 bg-white text-xs text-slate-800 outline-none overflow-y-auto leading-relaxed"
          style={{ minHeight }}
        />
      </div>
    </div>
  );
}

// ── Email Validation Helper (RFC 5322 Standard Format) ───────────────────────
export const isValidEmail = (emailStr) => {
  if (!emailStr || typeof emailStr !== 'string') return false;
  const trimmed = emailStr.trim().replace(/[,;]/g, '');
  if (!trimmed) return false;
  const match = trimmed.match(/<([^>]+)>/);
  const target = match ? match[1].trim() : trimmed;
  return /^[a-zA-Z0-9.!#$%&'*+/=?^_`{|}~-]+@[a-zA-Z0-9](?:[a-zA-Z0-9-]{0,61}[a-zA-Z0-9])?(?:\.[a-zA-Z0-9](?:[a-zA-Z0-9-]{0,61}[a-zA-Z0-9])?)+$/.test(target);
};

// ── Zoho Mail Email Tag Input Row (Matching Zoho Mail Header) ────────────────
function ZohoEmailRow({ label, required, value, onChange, placeholder }) {
  const [inputValue, setInputValue] = useState('');
  const [inlineError, setInlineError] = useState('');

  const emails = useMemo(() => {
    if (!value) return [];
    if (Array.isArray(value)) return value;
    return value.split(',').map(e => e.trim().replace(/[,;]/g, '')).filter(Boolean);
  }, [value]);

  const addEmail = (raw) => {
    const trimmed = raw.trim().replace(/[,;]/g, '');
    if (!trimmed) return;
    if (!emails.includes(trimmed)) {
      if (!isValidEmail(trimmed)) {
        setInlineError(`"${trimmed}" is not a valid email address. Format: name@domain.com`);
      } else {
        setInlineError('');
      }
      const next = [...emails, trimmed];
      onChange(next.join(', '));
    }
    setInputValue('');
  };

  const removeEmail = (index) => {
    const next = emails.filter((_, idx) => idx !== index);
    onChange(next.join(', '));
    if (next.every(e => isValidEmail(e))) {
      setInlineError('');
    }
  };

  const handleKeyDown = (e) => {
    if (e.key === 'Enter' || e.key === ',' || e.key === ';' || e.key === 'Tab') {
      if (inputValue.trim()) {
        e.preventDefault();
        addEmail(inputValue);
      }
    } else if (e.key === 'Backspace' && !inputValue && emails.length > 0) {
      removeEmail(emails.length - 1);
    }
  };

  return (
    <div className="flex flex-col px-5 py-2 border-b border-slate-100 hover:bg-slate-50/40 transition-colors">
      <div className="flex items-start">
        <div className="w-16 shrink-0 flex items-center gap-1 text-slate-500 font-medium pt-1 select-none">
          <span>{label}</span>
          <ChevronDown size={11} className="text-slate-400" />
        </div>
        <div className="flex-1 flex flex-wrap items-center gap-1.5 min-h-[30px]">
          {emails.map((email, idx) => {
            const valid = isValidEmail(email);
            return (
              <span
                key={idx}
                className={`inline-flex items-center gap-1 px-2.5 py-0.5 border rounded-full text-xs transition-all ${
                  valid
                    ? 'bg-slate-100 hover:bg-slate-200 border-slate-200 text-slate-700 font-medium'
                    : 'bg-rose-50 hover:bg-rose-100 border-rose-300 text-rose-700 font-bold ring-1 ring-rose-400/40 shadow-2xs'
                }`}
                title={valid ? email : `Invalid email address format: "${email}"`}
              >
                {!valid && <AlertCircle size={11} className="text-rose-600 shrink-0" />}
                <span>{email}</span>
                {!valid && <span className="text-[10px] text-rose-500 font-normal italic">(invalid)</span>}
                <button
                  type="button"
                  onClick={() => removeEmail(idx)}
                  className={`rounded-full p-0.5 cursor-pointer ml-0.5 ${
                    valid ? 'text-slate-400 hover:text-rose-600' : 'text-rose-500 hover:text-rose-800'
                  }`}
                  title="Remove email"
                >
                  <X size={11} />
                </button>
              </span>
            );
          })}
          <input
            type="email"
            value={inputValue}
            onChange={e => {
              const val = e.target.value;
              setInlineError('');
              if (val.includes(',') || val.includes(';')) {
                val.split(/[,;]/).forEach(item => addEmail(item));
              } else {
                setInputValue(val);
              }
            }}
            onKeyDown={handleKeyDown}
            onBlur={() => {
              if (inputValue.trim()) {
                addEmail(inputValue);
              }
            }}
            placeholder={emails.length === 0 ? (placeholder || '') : ''}
            className="flex-1 min-w-[150px] bg-transparent text-xs text-slate-800 outline-none py-1 placeholder-slate-400"
          />
        </div>
      </div>
      {inlineError && (
        <div className="pl-16 pt-1 text-[11px] text-rose-600 font-medium flex items-center gap-1 animate-in fade-in">
          <AlertCircle size={12} className="shrink-0 text-rose-500" />
          <span>{inlineError}</span>
        </div>
      )}
    </div>
  );
}

// ── Zoho Mail Compose Window (Matching User's Uploaded Sample Image 1) ───────
function ZohoMailComposer({ draftConfig, setDraftConfig, fromDisplay }) {
  const editorRef = useRef(null);
  const signatureRef = useRef(null);
  const imageUploadInputRef = useRef(null);
  const signatureImageInputRef = useRef(null);
  const savedBodyRangeRef = useRef(null);
  const savedSigRangeRef = useRef(null);
  const [activeTarget, setActiveTarget] = useState('body'); // 'body' | 'signature'
  const [currentFont, setCurrentFont] = useState('Verdana, sans-serif');
  const [currentSize, setCurrentSize] = useState('2'); // '10' pt default
  const [currentColor, setCurrentColor] = useState('#000000');
  const [currentBgColor, setCurrentBgColor] = useState('#fff59d');

  const handleInsertImageFile = (file, forcedTarget = null) => {
    if (!file || !file.type.startsWith('image/')) return;
    const reader = new FileReader();
    reader.onload = (e) => {
      const dataUrl = e.target.result;
      const imgHtml = `<img src="${dataUrl}" alt="signature-logo" style="max-width: 190px; height: auto; display: inline-block; vertical-align: middle; margin: 4px 10px 4px 0;" />`;
      const target = forcedTarget || activeTarget;
      if (target === 'signature') {
        if (signatureRef.current) {
          signatureRef.current.focus();
          document.execCommand('insertHTML', false, imgHtml);
          setDraftConfig(prev => ({ ...prev, bottom_body_content: signatureRef.current.innerHTML }));
        }
      } else {
        if (editorRef.current) {
          editorRef.current.focus();
          document.execCommand('insertHTML', false, imgHtml);
          setDraftConfig(prev => ({ ...prev, top_body_content: editorRef.current.innerHTML }));
        }
      }
    };
    reader.readAsDataURL(file);
  };

  const handlePaste = (e, targetKey) => {
    const items = e.clipboardData?.items;
    if (items) {
      for (let i = 0; i < items.length; i++) {
        if (items[i].type && items[i].type.indexOf('image') !== -1) {
          const file = items[i].getAsFile();
          if (file) {
            e.preventDefault();
            handleInsertImageFile(file, targetKey);
            return;
          }
        }
      }
    }
  };


  useEffect(() => {
    if (editorRef.current && editorRef.current.innerHTML !== (draftConfig.top_body_content || '')) {
      editorRef.current.innerHTML = draftConfig.top_body_content || '';
    }
  }, [draftConfig.top_body_content]);

  useEffect(() => {
    if (signatureRef.current && signatureRef.current.innerHTML !== (draftConfig.bottom_body_content || '')) {
      signatureRef.current.innerHTML = draftConfig.bottom_body_content || '';
    }
  }, [draftConfig.bottom_body_content]);

  const saveBodySelection = () => {
    setActiveTarget('body');
    const sel = window.getSelection();
    if (sel && sel.rangeCount > 0 && editorRef.current) {
      const range = sel.getRangeAt(0);
      if (editorRef.current.contains(range.commonAncestorContainer)) {
        savedBodyRangeRef.current = range.cloneRange();
      }
    }
  };

  const saveSigSelection = () => {
    setActiveTarget('signature');
    const sel = window.getSelection();
    if (sel && sel.rangeCount > 0 && signatureRef.current) {
      const range = sel.getRangeAt(0);
      if (signatureRef.current.contains(range.commonAncestorContainer)) {
        savedSigRangeRef.current = range.cloneRange();
      }
    }
  };

  const saveCurrentSelection = () => {
    if (activeTarget === 'signature') {
      saveSigSelection();
    } else {
      saveBodySelection();
    }
  };

  const restoreActiveSelection = () => {
    const isSig = activeTarget === 'signature';
    const targetRef = isSig ? signatureRef : editorRef;
    const savedRange = isSig ? savedSigRangeRef.current : savedBodyRangeRef.current;
    if (targetRef.current) {
      targetRef.current.focus();
      if (savedRange) {
        const sel = window.getSelection();
        sel.removeAllRanges();
        sel.addRange(savedRange);
      }
    }
  };

  const exec = (command, val = null) => {
    restoreActiveSelection();
    document.execCommand(command, false, val);
    if (activeTarget === 'signature') {
      saveSigSelection();
      if (signatureRef.current) {
        setDraftConfig(prev => ({ ...prev, bottom_body_content: signatureRef.current.innerHTML }));
      }
    } else {
      saveBodySelection();
      if (editorRef.current) {
        setDraftConfig(prev => ({ ...prev, top_body_content: editorRef.current.innerHTML }));
      }
    }
  };

  const applyColor = (color) => {
    setCurrentColor(color);
    restoreActiveSelection();
    document.execCommand('foreColor', false, color);
    if (activeTarget === 'signature') {
      saveSigSelection();
      if (signatureRef.current) {
        setDraftConfig(prev => ({ ...prev, bottom_body_content: signatureRef.current.innerHTML }));
      }
    } else {
      saveBodySelection();
      if (editorRef.current) {
        setDraftConfig(prev => ({ ...prev, top_body_content: editorRef.current.innerHTML }));
      }
    }
  };

  const applyBgColor = (color) => {
    setCurrentBgColor(color);
    restoreActiveSelection();
    document.execCommand('hiliteColor', false, color);
    if (activeTarget === 'signature') {
      saveSigSelection();
      if (signatureRef.current) {
        setDraftConfig(prev => ({ ...prev, bottom_body_content: signatureRef.current.innerHTML }));
      }
    } else {
      saveBodySelection();
      if (editorRef.current) {
        setDraftConfig(prev => ({ ...prev, top_body_content: editorRef.current.innerHTML }));
      }
    }
  };

  const fontOptions = [
    { value: 'Verdana, sans-serif', label: 'Verdana' },
    { value: 'Arial, sans-serif', label: 'Arial' },
    { value: 'Inter, sans-serif', label: 'Inter' },
    { value: 'Calibri, sans-serif', label: 'Calibri' },
    { value: 'Georgia, serif', label: 'Georgia' },
    { value: 'monospace', label: 'Monospace' },
  ];

  const sizeOptions = [
    { value: '1', label: '8' },
    { value: '2', label: '10' },
    { value: '3', label: '12' },
    { value: '4', label: '14' },
    { value: '5', label: '18' },
  ];

  return (
    <div className="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden text-xs">
      {/* 1. From Row */}
      <div className="flex items-center px-5 py-2.5 border-b border-slate-100 bg-white">
        <span className="w-16 shrink-0 text-slate-500 font-medium">From</span>
        <span className="text-slate-800 font-semibold">{fromDisplay}</span>
      </div>

      {/* 2. To Row */}
      <ZohoEmailRow
        label="To"
        required={true}
        value={draftConfig.to_emails || ''}
        onChange={val => setDraftConfig(prev => ({ ...prev, to_emails: val }))}
        placeholder="Add recipient email..."
      />

      {/* 3. Cc Row */}
      <ZohoEmailRow
        label="Cc"
        value={draftConfig.cc_emails || ''}
        onChange={val => setDraftConfig(prev => ({ ...prev, cc_emails: val }))}
        placeholder="Add CC email..."
      />

      {/* 4. Subject Row */}
      <div className="flex items-center px-5 py-2.5 border-b border-slate-200 bg-white">
        <span className="w-16 shrink-0 text-slate-500 font-medium">Subject</span>
        <input
          type="text"
          value={draftConfig.subject_template || ''}
          onChange={e => setDraftConfig(prev => ({ ...prev, subject_template: e.target.value }))}
          placeholder="Subject"
          className="flex-1 bg-transparent text-xs font-semibold text-slate-800 outline-none placeholder-slate-400"
        />
        <button
          type="button"
          onClick={() => {
            const current = draftConfig.subject_template || '';
            if (!current.includes('{date_range}')) {
              setDraftConfig(prev => ({ ...prev, subject_template: current ? `${current} - {date_range}` : 'Weekly Operational Report – {date_range}' }));
            }
          }}
          className="text-[10px] font-mono bg-slate-100 hover:bg-slate-200 text-slate-600 px-2 py-0.5 rounded cursor-pointer transition-colors shrink-0 ml-2 select-none"
          title="Click to insert {date_range} variable"
        >
          {'{date_range}'}
        </button>
      </div>

      {/* 5. Zoho Mail Toolbar */}
      <div className="bg-[#f3f4f6] px-4 py-1.5 border-b border-slate-200 flex items-center gap-1.5 flex-wrap select-none">
        {/* Paperclip attachment toggle */}
        <button
          type="button"
          onMouseDown={e => {
            e.preventDefault();
            setDraftConfig(prev => ({ ...prev, attach_excel: prev.attach_excel === false ? true : false }));
          }}
          className={`p-1.5 rounded transition-all cursor-pointer flex items-center gap-1 ${
            draftConfig.attach_excel !== false
              ? 'bg-emerald-100 text-emerald-800 font-bold shadow-2xs'
              : 'text-slate-600 hover:bg-slate-200'
          }`}
          title={draftConfig.attach_excel !== false ? 'Excel workbook attached (click to toggle off)' : 'Click to attach complete Excel (.xlsx) workbook'}
        >
          <Paperclip size={14} className={draftConfig.attach_excel !== false ? 'text-emerald-700' : 'text-slate-600'} />
          {draftConfig.attach_excel !== false && (
            <span className="text-[10px] text-emerald-800 font-bold">.xlsx</span>
          )}
        </button>

        {/* Vertical divider */}
        <div className="w-px h-4 bg-slate-300 mx-1" />

        {/* Undo */}
        <button
          type="button"
          onMouseDown={e => { e.preventDefault(); exec('undo'); }}
          className="p-1.5 rounded text-slate-600 hover:bg-slate-200 cursor-pointer"
          title="Undo"
        >
          <RotateCcw size={14} />
        </button>

        {/* Redo */}
        <button
          type="button"
          onMouseDown={e => { e.preventDefault(); exec('redo'); }}
          className="p-1.5 rounded text-slate-600 hover:bg-slate-200 cursor-pointer"
          title="Redo"
        >
          <RotateCw size={14} />
        </button>

        {/* Vertical divider */}
        <div className="w-px h-4 bg-slate-300 mx-1" />

        {/* Bold */}
        <button
          type="button"
          onMouseDown={e => { e.preventDefault(); exec('bold'); }}
          className="w-6 h-6 flex items-center justify-center font-bold text-slate-700 hover:bg-slate-200 rounded text-xs cursor-pointer"
          title="Bold (Ctrl+B)"
        >
          B
        </button>

        {/* Italic */}
        <button
          type="button"
          onMouseDown={e => { e.preventDefault(); exec('italic'); }}
          className="w-6 h-6 flex items-center justify-center italic font-serif text-slate-700 hover:bg-slate-200 rounded text-xs cursor-pointer"
          title="Italic (Ctrl+I)"
        >
          I
        </button>

        {/* Underline */}
        <button
          type="button"
          onMouseDown={e => { e.preventDefault(); exec('underline'); }}
          className="w-6 h-6 flex items-center justify-center underline text-slate-700 hover:bg-slate-200 rounded text-xs cursor-pointer"
          title="Underline (Ctrl+U)"
        >
          U
        </button>

        {/* Strikethrough */}
        <button
          type="button"
          onMouseDown={e => { e.preventDefault(); exec('strikeThrough'); }}
          className="w-6 h-6 flex items-center justify-center line-through text-slate-700 hover:bg-slate-200 rounded text-xs cursor-pointer"
          title="Strikethrough"
        >
          S
        </button>

        {/* Link */}
        <button
          type="button"
          onMouseDown={e => {
            e.preventDefault();
            const url = prompt('Enter link URL:');
            if (url) exec('createLink', url);
          }}
          className="p-1.5 rounded text-slate-600 hover:bg-slate-200 cursor-pointer"
          title="Insert Link"
        >
          <Link2 size={14} />
        </button>

        {/* Insert Image */}
        <button
          type="button"
          onMouseDown={e => {
            e.preventDefault();
            imageUploadInputRef.current?.click();
          }}
          className="p-1.5 rounded text-slate-600 hover:bg-slate-200 cursor-pointer flex items-center gap-1"
          title="Insert Image / Logo"
        >
          <Image size={14} />
        </button>
        <input
          ref={imageUploadInputRef}
          type="file"
          accept="image/*"
          className="hidden"
          onChange={e => {
            const file = e.target.files?.[0];
            if (file) {
              handleInsertImageFile(file);
              e.target.value = '';
            }
          }}
        />

        {/* Vertical divider */}
        <div className="w-px h-4 bg-slate-300 mx-1" />

        {/* Font dropdown */}
        <ToolbarDropdown
          value={currentFont}
          options={fontOptions}
          placeholder="Verdana"
          onSelect={val => {
            setCurrentFont(val);
            exec('fontName', val);
          }}
        />

        {/* Vertical divider */}
        <div className="w-px h-4 bg-slate-300 mx-1" />

        {/* Size dropdown */}
        <ToolbarDropdown
          value={currentSize}
          options={sizeOptions}
          placeholder="10"
          onSelect={val => {
            setCurrentSize(val);
            exec('fontSize', val);
          }}
        />

        {/* Vertical divider */}
        <div className="w-px h-4 bg-slate-300 mx-1" />

        {/* Text color A with bar */}
        <label
          className="w-6 h-6 flex flex-col items-center justify-center hover:bg-slate-200 rounded cursor-pointer relative"
          title="Text Color"
        >
          <span className="text-xs font-black leading-none text-slate-800">A</span>
          <div
            className="w-3.5 h-1 rounded-xs mt-0.5"
            style={{ backgroundColor: currentColor }}
          />
          <input
            type="color"
            value={currentColor}
            onMouseDown={() => saveCurrentSelection()}
            onInput={e => applyColor(e.target.value)}
            onChange={e => applyColor(e.target.value)}
            className="opacity-0 absolute inset-0 cursor-pointer w-full h-full"
          />
        </label>

        {/* Highlight color A with fill box */}
        <label
          className="w-6 h-6 flex items-center justify-center hover:bg-slate-200 rounded cursor-pointer relative"
          title="Highlight Color"
        >
          <span
            className="text-xs font-black px-1 py-0.2 rounded-xs border border-slate-300 text-slate-900"
            style={{ backgroundColor: currentBgColor }}
          >
            A
          </span>
          <input
            type="color"
            value={currentBgColor}
            onMouseDown={() => saveCurrentSelection()}
            onInput={e => applyBgColor(e.target.value)}
            onChange={e => applyBgColor(e.target.value)}
            className="opacity-0 absolute inset-0 cursor-pointer w-full h-full"
          />
        </label>
      </div>

      {/* 6. Email Body Editor (Auto-expanding compact writing area) */}
      <div className="p-5 bg-white flex flex-col space-y-3">
        <div
          ref={editorRef}
          contentEditable
          onPaste={e => handlePaste(e, 'body')}
          onMouseUp={saveBodySelection}
          onKeyUp={saveBodySelection}
          onSelect={saveBodySelection}
          onFocus={() => {
            setActiveTarget('body');
            saveBodySelection();
          }}
          onInput={() => {
            saveBodySelection();
            if (editorRef.current) {
              setDraftConfig(prev => ({ ...prev, top_body_content: editorRef.current.innerHTML }));
            }
          }}
          style={{ fontFamily: currentFont, minHeight: '52px' }}
          className="text-slate-800 text-[13px] outline-none leading-relaxed break-words transition-all"
        />

        {/* Screen-Split Divider and Mail Signature */}
        <div className="pt-3 border-t border-slate-200">
          <div className="flex flex-wrap items-center justify-between gap-2 mb-2 select-none">
            <span className="text-[11px] font-bold text-slate-500 uppercase tracking-wider">
              Mail Signature
            </span>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => signatureImageInputRef.current?.click()}
                className="inline-flex items-center gap-1.5 px-2.5 py-1 text-xs font-semibold text-blue-700 bg-blue-50 hover:bg-blue-100 rounded-lg border border-blue-200 transition-colors cursor-pointer"
                title="Add Image"
              >
                <Image size={13} />
                <span>Add Image</span>
              </button>
              <input
                ref={signatureImageInputRef}
                type="file"
                accept="image/*"
                className="hidden"
                onChange={e => {
                  const file = e.target.files?.[0];
                  if (file) {
                    handleInsertImageFile(file, 'signature');
                    e.target.value = '';
                  }
                }}
              />
            </div>
          </div>
          <div
            ref={signatureRef}
            contentEditable
            onPaste={e => handlePaste(e, 'signature')}
            onMouseUp={saveSigSelection}
            onKeyUp={saveSigSelection}
            onSelect={saveSigSelection}
            onFocus={() => {
              setActiveTarget('signature');
              saveSigSelection();
            }}
            onInput={() => {
              saveSigSelection();
              if (signatureRef.current) {
                setDraftConfig(prev => ({ ...prev, bottom_body_content: signatureRef.current.innerHTML }));
              }
            }}
            style={{ fontFamily: currentFont, minHeight: '48px' }}
            className="text-slate-800 text-[13px] outline-none leading-relaxed break-words transition-all"
          />
        </div>
      </div>

      {/* Attached Excel Workbook Chip */}
      {draftConfig.attach_excel !== false && (
        <div className="px-5 py-3 bg-slate-50 border-t border-slate-200 flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <div className="w-7 h-7 rounded-lg bg-emerald-100 text-emerald-700 flex items-center justify-center shrink-0">
              <FileSpreadsheet size={16} />
            </div>
            <div>
              <p className="text-xs font-bold text-slate-800">
                Scanify_Weekly_Operational_Report_{draftConfig.schedule_day || 'Friday'}.xlsx
              </p>
              <p className="text-[10px] text-slate-400">
                Multi-sheet workbook with {draftConfig.report_items?.length || 0} configured reports
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <span className="px-2 py-0.5 bg-emerald-50 text-emerald-700 border border-emerald-200 rounded-full text-[10px] font-bold">
              ✓ Attached
            </span>
            <button
              type="button"
              onClick={() => setDraftConfig(prev => ({ ...prev, attach_excel: false }))}
              className="text-xs text-rose-500 hover:text-rose-700 font-bold hover:underline cursor-pointer"
            >
              Remove
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

const isProviderActive = (provId, host) => {
  if (!host) return false;
  const h = host.toLowerCase();
  if (provId === 'google') return h.includes('gmail') || h.includes('google');
  if (provId === 'outlook') return h.includes('office') || h.includes('outlook');
  if (provId === 'zoho') return h.includes('zoho');
  if (provId === 'other') return !h.includes('gmail') && !h.includes('google') && !h.includes('office') && !h.includes('outlook') && !h.includes('zoho');
  return false;
};

const getProviderDefaults = (provId) => {
  switch (provId) {
    case 'zoho':
      return { smtp_host: 'smtp.zoho.com', smtp_port: 465, smtp_secure: true };
    case 'google':
      return { smtp_host: 'smtp.gmail.com', smtp_port: 587, smtp_secure: false };
    case 'outlook':
      return { smtp_host: 'smtp.office365.com', smtp_port: 587, smtp_secure: false };
    case 'other':
    default:
      return { smtp_host: '', smtp_port: 587, smtp_secure: false };
  }
};

// ── Default 16-Report Unified Registry (Guarantees Report Names Always Show in Dropdown) ───
const DEFAULT_REPORT_REGISTRY = [
  {
    id: 'po-availability-report',
    title: 'PO Availability Report',
    category: 'SAP Reports',
    dateField: 'invoice_date',
    mainColumn: 'PO Status',
    defaultColumns: [
      'Cabinet', 'File Name', 'Invoice Number', 'Invoice Date', 'Vendor Name',
      'Extracted PO Number', 'SAP PO Number', 'PO Status', 'Upload Time'
    ]
  },
  {
    id: 'po-difference-report',
    title: 'PO Difference Report',
    category: 'SAP Reports',
    dateField: 'invoice_date',
    mainColumn: 'Variance Status',
    defaultColumns: [
      'Cabinet', 'File Name', 'Invoice Number', 'Invoice Date', 'Vendor Name',
      'PO Number', 'Invoice Amount', 'PO Amount', 'Net Variance', 'Variance Status', 'Upload Time'
    ]
  },
  {
    id: 'grn-availability-report',
    title: 'GRN Availability Report',
    category: 'SAP Reports',
    dateField: 'invoice_date',
    mainColumn: 'GRN Status',
    defaultColumns: [
      'Cabinet', 'File Name', 'Invoice Number', 'Invoice Date', 'Vendor Name',
      'Extracted GRN Number', 'SAP GRN Number', 'GRN Status', 'Upload Time'
    ]
  },
  {
    id: 'grn-difference-report',
    title: 'GRN Difference Report',
    category: 'SAP Reports',
    dateField: 'invoice_date',
    mainColumn: 'Delivery Status',
    defaultColumns: [
      'Cabinet', 'File Name', 'Invoice Number', 'Invoice Date', 'Vendor Name',
      'GRN Number', 'Invoice Amount', 'GRN Amount', 'Net Variance', 'Delivery Status', 'Upload Time'
    ]
  },
  {
    id: 'three-way-matching-report',
    title: 'Three-Way Matching Report',
    category: 'SAP Reports',
    dateField: 'invoice_date',
    mainColumn: 'Matching Status',
    defaultColumns: [
      'Cabinet', 'Invoice Name', 'Vendor Name', 'Invoice Number', 'Invoice Date',
      'PO Number', 'GRN Number', 'Matching Status', 'Upload Time'
    ]
  },
  {
    id: 'erp-api-logs-report',
    title: 'ERP API Logs Report',
    category: 'SAP Reports',
    dateField: 'requested_at',
    mainColumn: 'Status',
    defaultColumns: [
      'Cabinet Name', 'Document Name', 'Invoice Number', 'Status Code', 'Type',
      'Status', 'Execution Time', 'Requested At'
    ]
  },
  {
    id: 'outgoing-push-report',
    title: 'Outgoing Push Report',
    category: 'SAP Reports',
    dateField: 'created_at',
    mainColumn: 'Push Status',
    defaultColumns: [
      'Cabinet', 'File Name', 'Invoice Number', 'Invoice Date', 'Vendor Name',
      'Invoice Amount', 'Push Status', 'SAP Doc Num', 'Pushed Time'
    ]
  },
  {
    id: 'incoming-pull-report',
    title: 'Incoming Pull Report',
    category: 'SAP Reports',
    dateField: 'created_at',
    mainColumn: 'Sync Status',
    defaultColumns: [
      'Cabinet', 'Invoice Number', 'Entity Type', 'Reference', 'Vendor Name',
      'Records', 'Sync Status', 'Pulled Time'
    ]
  },
  {
    id: 'vendor-scorecard-report',
    title: 'Vendor Matching Scorecard',
    category: 'SAP Reports',
    dateField: 'created_at',
    mainColumn: 'Vendor Name',
    defaultColumns: [
      'Vendor Name', 'Total Invoices', 'Total Spend', 'Clean Matches',
      'Discrepancies', 'Auto match Rate'
    ]
  },
  {
    id: 'blocked-aging-report',
    title: 'Blocked Invoices & AP Aging',
    category: 'SAP Reports',
    dateField: 'invoice_date',
    mainColumn: 'Aging Bucket',
    defaultColumns: [
      'Cabinet Name', 'File Name', 'Invoice Number', 'Invoice Date', 'Vendor Name',
      'Amount', 'Pipeline days', 'Aging Bucket', 'Blocking Reason'
    ]
  },
  {
    id: 'tolerance-variance-report',
    title: 'SAP Tolerance Variance & Compliance',
    category: 'SAP Reports',
    dateField: 'invoice_date',
    mainColumn: 'Compliance Status',
    defaultColumns: [
      'Cabinet', 'Invoice Number', 'Vendor Name', 'PO Link', 'GRN Link',
      'Invoice Amount', 'Price Var%', 'Quantity Var%', 'Compliance Status'
    ]
  },
  {
    id: 'workflow-report',
    title: 'Workflow Execution Report',
    category: 'System Reports',
    dateField: 'trigger_date',
    mainColumn: 'Status',
    defaultColumns: [
      'Cabinet Name', 'Document Name', 'Triggered From', 'Workflow Name',
      'Status', 'Comments', 'Approver / Action By', 'Triggered Date', 'Action Date'
    ]
  },
  {
    id: 'shared-documents',
    title: 'Shared Documents',
    category: 'System Reports',
    dateField: 'created_at',
    mainColumn: 'Status',
    defaultColumns: [
      'Workspace', 'Cabinet', 'Document', 'Shared To', 'File Type', 'Shared By', 'Status', 'Shared At'
    ]
  },
  {
    id: 'access-logs',
    title: 'Access Logs',
    category: 'Audit Logs',
    dateField: 'created_at',
    mainColumn: 'Role',
    defaultColumns: [
      'Workspace', 'Cabinet', 'Document Name', 'Version', 'Accessed By', 'Role', 'IP Address', 'Accessed At'
    ]
  },
  {
    id: 'invoice-logs',
    title: 'Invoice Logs',
    category: 'Audit Logs',
    dateField: 'created_at',
    mainColumn: 'Action',
    defaultColumns: [
      'Workspace', 'Cabinet', 'Document Name', 'Action', 'Field Name', 'Performed By', 'Performed At'
    ]
  },
  {
    id: 'status-report',
    title: 'Document Status Report',
    category: 'System Reports',
    dateField: 'created_at',
    mainColumn: 'Status',
    defaultColumns: [
      'Cabinet', 'Document Name', 'Document Type', 'Document Source', 'Status', 'File Size (MB)', 'Uploaded At'
    ]
  }
];

export const getFriendlyErrorInfo = (errorMsg = '') => {
  const msg = String(errorMsg || '').toLowerCase();
  if (msg.includes('invalid login') || msg.includes('password not accepted') || msg.includes('535') || msg.includes('badcredentials') || msg.includes('auth')) {
    return {
      title: 'Authentication Failed (Invalid SMTP Password)',
      explanation: 'The mail server rejected your login credentials. Your email address or App Password is incorrect or expired.',
      fix: 'Go to the SMTP Settings tab, re-enter your App Password, and click Test Connection to confirm it turns green.'
    };
  }
  if (msg.includes('econnrefused') || msg.includes('etimedout') || msg.includes('enotfound') || msg.includes('connect')) {
    return {
      title: 'Connection to Mail Server Failed',
      explanation: 'Could not connect to your SMTP mail server. The host or port might be wrong or blocked by firewall.',
      fix: 'Check your SMTP Host and Port (e.g. 587 or 465) in the SMTP Settings tab.'
    };
  }
  if (msg.includes('550') || msg.includes('recipient') || msg.includes('unknown user') || msg.includes('mailbox')) {
    return {
      title: 'Recipient Address Rejected',
      explanation: 'The mail server refused delivery because one or more recipient email addresses could not be found.',
      fix: 'Check the recipient email addresses (To / Cc) in this template and ensure they are active.'
    };
  }
  if (msg.includes('password is empty') || msg.includes('no smtp')) {
    return {
      title: 'SMTP Password Missing',
      explanation: 'No SMTP password was found for dispatching weekly reports.',
      fix: 'Open the SMTP Settings tab, enter your SMTP password, and click Save Configuration.'
    };
  }
  return {
    title: 'Email Delivery Failed',
    explanation: errorMsg || 'The report could not be sent due to a mail server error.',
    fix: 'Please verify your SMTP settings in the SMTP Settings tab and try again.'
  };
};

export const getShortNote = (item) => {
  if (!item) return '';
  if (item.status === 'success') {
    return item.notes || 'Completed successfully';
  }
  const raw = String(item.error_detail || item.notes || '').trim();
  if (!raw) return item.status === 'failed' ? 'Delivery failed' : 'Warning';

  // Specific match for Google/SMTP 535-5.7.8 invalid login code
  const match535 = raw.match(/Invalid\s+login:\s*535[-\s]5\.7\.8/i);
  if (match535) return 'Invalid login: 535-5.7.8';

  const smtpCodeMatch = raw.match(/^(?:.*?:)?\s*(\d{3}[-\s]\d\.\d\.\d)/i);
  if (smtpCodeMatch) {
    const prefix = raw.split(':')[0];
    return `${prefix ? prefix.trim() + ': ' : ''}${smtpCodeMatch[1]}`;
  }

  // Common network/server errors
  if (raw.toLowerCase().includes('econnrefused')) return 'Connection refused (ECONNREFUSED)';
  if (raw.toLowerCase().includes('etimedout')) return 'Connection timed out (ETIMEDOUT)';
  if (raw.toLowerCase().includes('enotfound')) return 'Server not found (ENOTFOUND)';

  // Short prefix if contains colon
  const colonParts = raw.split(':');
  if (colonParts.length > 1 && colonParts[0].length < 25) {
    const prefix = colonParts[0].trim();
    const rest = colonParts.slice(1).join(':').trim();
    const shortRest = rest.split(/[.\n]/)[0].trim();
    const combined = `${prefix}: ${shortRest}`;
    return combined.length > 28 ? combined.substring(0, 28) + '...' : combined;
  }

  const firstSentence = raw.split(/[.\n]/)[0].trim();
  return firstSentence.length > 28 ? firstSentence.substring(0, 28) + '...' : firstSentence;
};

export default function WeeklyReports() {
  const navigate = useNavigate();
  const { user } = useApp();

  // Navigation tabs: 'overview' | 'smtp' | 'history'
  const [activeTab, setActiveTab] = useState('overview');

  // Loading & Action states
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [testingSmtp, setTestingSmtp] = useState(false);
  const [smtpStatusMessage, setSmtpStatusMessage] = useState(null);
  const [isExecuting, setIsExecuting] = useState(false);
  const [executionMessage, setExecutionMessage] = useState('');

  // Lock / Edit states
  const [isTemplateModalOpen, setIsTemplateModalOpen] = useState(false);
  const [currentTemplateStep, setCurrentTemplateStep] = useState(1); // 1: Schedule & Title, 2: Email & Recipients, 3: Worksheets & Columns
  const [isSmtpEditing, setIsSmtpEditing] = useState(false);
  const [showRunConfirmModal, setShowRunConfirmModal] = useState(false);
  const [sendToMeOnly, setSendToMeOnly] = useState(false);
  const [smtpGuideTab, setSmtpGuideTab] = useState('zoho'); // 'zoho' | 'google' | 'outlook' | 'other'
  const [smtpProvider, setSmtpProvider] = useState('google'); // 'zoho' | 'google' | 'outlook' | 'other'
  const [showSmtpPassword, setShowSmtpPassword] = useState(false);

  // Data states — initialized with DEFAULT_REPORT_REGISTRY so reports never fail to display
  const [reportRegistry, setReportRegistry] = useState(DEFAULT_REPORT_REGISTRY);
  const [availableCabinets, setAvailableCabinets] = useState([]);
  const [historyList, setHistoryList] = useState([]);
  const [historyTotal, setHistoryTotal] = useState(0);
  const [templates, setTemplates] = useState([]);
  const [selectedEmailHistory, setSelectedEmailHistory] = useState(null);
  const [selectedRecipientsRecord, setSelectedRecipientsRecord] = useState(null);
  const [recipientsSearchQuery, setRecipientsSearchQuery] = useState('');
  const [copiedType, setCopiedType] = useState(null);
  const [showTechnicalLog, setShowTechnicalLog] = useState(false);

  const fallbackCopyText = (text) => {
    try {
      const el = document.createElement('textarea');
      el.value = text;
      el.setAttribute('readonly', '');
      el.style.position = 'absolute';
      el.style.left = '-9999px';
      document.body.appendChild(el);
      el.select();
      document.execCommand('copy');
      document.body.removeChild(el);
    } catch (err) {
      console.warn('Fallback copy failed', err);
    }
  };

  const handleCopyText = (text, type) => {
    if (!text) return;
    try {
      if (navigator?.clipboard?.writeText) {
        navigator.clipboard.writeText(text).catch(() => {
          fallbackCopyText(text);
        });
      } else {
        fallbackCopyText(text);
      }
    } catch {
      fallbackCopyText(text);
    }
    setCopiedType(type);
    setTimeout(() => {
      setCopiedType(null);
    }, 2000);
  };

  // Shared Outgoing SMTP Config State (Starts Completely Empty — No Hardcoded Defaults)
  const [config, setConfig] = useState({
    is_enabled: true,
    smtp_host: '',
    smtp_port: 587,
    smtp_secure: false,
    smtp_user: '',
    smtp_pass: '',
    smtp_from: '',
    is_verified: false,
  });
  const [savedConfig, setSavedConfig] = useState(null);

  // Working template draft state when editing inside modal / full-page view
  const [draftConfig, setDraftConfig] = useState(null);
  const [selectedReportToAdd, setSelectedReportToAdd] = useState(DEFAULT_REPORT_REGISTRY[0].id);
  const [testRecipient, setTestRecipient] = useState('');
  const [openWorksheets, setOpenWorksheets] = useState({});
  const [reportSearchQuery, setReportSearchQuery] = useState('');
  const [reportCategoryFilter, setReportCategoryFilter] = useState('All');
  const [draggedCatalogId, setDraggedCatalogId] = useState(null);
  const [draggingWorksheetIndex, setDraggingWorksheetIndex] = useState(null);
  const [dragOverWorksheetIndex, setDragOverWorksheetIndex] = useState(null);
  const [isCatalogDropping, setIsCatalogDropping] = useState(false);
  const [isCatalogPaneDropTarget, setIsCatalogPaneDropTarget] = useState(false);
  const lastAddReportTimestampRef = useRef(0);

  const filteredCatalogReports = useMemo(() => {
    const registry = reportRegistry.length > 0 ? reportRegistry : DEFAULT_REPORT_REGISTRY;
    return registry.filter(r => {
      if (reportCategoryFilter !== 'All' && (r.category || 'General') !== reportCategoryFilter) {
        return false;
      }
      if (reportSearchQuery.trim()) {
        const q = reportSearchQuery.toLowerCase();
        const matchTitle = (r.title || r.name || '').toLowerCase().includes(q);
        const matchCat = (r.category || '').toLowerCase().includes(q);
        const matchCol = (r.defaultColumns || []).some(c => c.toLowerCase().includes(q));
        if (!matchTitle && !matchCat && !matchCol) return false;
      }
      return true;
    });
  }, [reportRegistry, reportCategoryFilter, reportSearchQuery]);

  // Custom Dark Notice & Confirmation Modals (Replacing browser alert/confirm)
  const [noticeModal, setNoticeModal] = useState({
    isOpen: false,
    type: 'info', // 'error' | 'success' | 'info'
    title: '',
    message: '',
    items: []
  });
  const [deleteModal, setDeleteModal] = useState({
    isOpen: false,
    templateId: null,
    templateName: ''
  });

  // Bottom Notification Popup state
  const [bottomToast, setBottomToast] = useState({
    show: false,
    status: 'processing', // 'processing' | 'success' | 'error'
    title: '',
    message: ''
  });

  // Filters & Pagination for templates list
  const [templateFilterName, setTemplateFilterName] = useState('');
  const [templateFilterReport, setTemplateFilterReport] = useState('');
  const [templateFilterDay, setTemplateFilterDay] = useState('all');
  const [templateFilterDateWindow, setTemplateFilterDateWindow] = useState('');
  const [templateFilterStatus, setTemplateFilterStatus] = useState('all');
  const [templatePage, setTemplatePage] = useState(1);
  const templatesPerPage = 10;
  const [showFilterRow, setShowFilterRow] = useState(true);

  const hasActiveTemplateFilters = useMemo(() => {
    return Boolean(
      templateFilterName.trim() ||
      templateFilterReport.trim() ||
      (templateFilterDay && templateFilterDay !== 'all') ||
      templateFilterDateWindow.trim() ||
      (templateFilterStatus && templateFilterStatus !== 'all')
    );
  }, [templateFilterName, templateFilterReport, templateFilterDay, templateFilterDateWindow, templateFilterStatus]);

  const handleClearTemplateFilters = () => {
    setTemplateFilterName('');
    setTemplateFilterReport('');
    setTemplateFilterDay('all');
    setTemplateFilterDateWindow('');
    setTemplateFilterStatus('all');
    setTemplatePage(1);
  };

  // Real Database Templates List (Starts empty if no template created yet)
  const currentTemplatesList = useMemo(() => {
    return Array.isArray(templates) ? templates : [];
  }, [templates]);

  const filteredTemplates = useMemo(() => {
    return currentTemplatesList.filter(tpl => {
      if (templateFilterName && !(tpl.template_name || '').toLowerCase().includes(templateFilterName.toLowerCase())) {
        return false;
      }
      if (templateFilterReport) {
        const hasReport = (tpl.report_items || []).some(item =>
          (item.report_name || '').toLowerCase().includes(templateFilterReport.toLowerCase())
        );
        if (!hasReport) return false;
      }
      if (templateFilterDay && templateFilterDay !== 'all') {
        const schedDay = String(tpl.schedule_day || 'Friday').toLowerCase();
        if (schedDay !== templateFilterDay.toLowerCase()) return false;
      }
      if (templateFilterDateWindow) {
        const winStr = `${tpl.calculated_from_date || ''} ${tpl.calculated_to_date || ''}`.toLowerCase();
        if (!winStr.includes(templateFilterDateWindow.toLowerCase())) return false;
      }
      if (templateFilterStatus !== 'all') {
        const isActive = tpl.is_enabled !== false;
        if (templateFilterStatus === 'active' && !isActive) return false;
        if ((templateFilterStatus === 'disabled' || templateFilterStatus === 'inactive') && isActive) return false;
      }
      return true;
    });
  }, [currentTemplatesList, templateFilterName, templateFilterReport, templateFilterDay, templateFilterDateWindow, templateFilterStatus]);

  const totalTemplatePages = Math.max(1, Math.ceil(filteredTemplates.length / templatesPerPage));
  const paginatedTemplates = useMemo(() => {
    return filteredTemplates.slice(
      (templatePage - 1) * templatesPerPage,
      templatePage * templatesPerPage
    );
  }, [filteredTemplates, templatePage, templatesPerPage]);

  // Filters & Pagination for execution history list
  const [historyFilterDate, setHistoryFilterDate] = useState('');
  const [historyFilterTemplateName, setHistoryFilterTemplateName] = useState('');
  const [historyFilterCadence, setHistoryFilterCadence] = useState('');
  const [historyFilterPeriod, setHistoryFilterPeriod] = useState('');
  const [historyFilterType, setHistoryFilterType] = useState('all');
  const [historyFilterRecipient, setHistoryFilterRecipient] = useState('');
  const [historyFilterStatus, setHistoryFilterStatus] = useState('all');
  const [historyFilterNotes, setHistoryFilterNotes] = useState('');
  const [historyPage, setHistoryPage] = useState(1);
  const historyPerPage = 10;

  const filteredHistory = useMemo(() => {
    return historyList.filter(h => {
      if (historyFilterDate) {
        const dStr = h.created_at ? new Date(h.created_at).toLocaleString('en-IN', { timeZone: 'Asia/Kolkata' }).toLowerCase() : '';
        if (!dStr.includes(historyFilterDate.toLowerCase())) return false;
      }
      if (historyFilterTemplateName) {
        const tName = (h.template_name || '').toLowerCase();
        if (!tName.includes(historyFilterTemplateName.toLowerCase())) return false;
      }
      if (historyFilterCadence) {
        const cStr = `${h.schedule_cadence || ''} ${h.schedule_day || ''} ${h.dispatch_time || ''}`.toLowerCase();
        if (!cStr.includes(historyFilterCadence.toLowerCase())) return false;
      }
      if (historyFilterPeriod) {
        const pStr = `${h.date_from || ''} to ${h.date_to || ''}`.toLowerCase();
        if (!pStr.includes(historyFilterPeriod.toLowerCase())) return false;
      }
      if (historyFilterType !== 'all') {
        if ((h.execution_type || '').toLowerCase() !== historyFilterType.toLowerCase()) return false;
      }
      if (historyFilterRecipient) {
        const query = historyFilterRecipient.toLowerCase();
        const combined = `${h.sent_to || ''} ${h.to_emails || ''} ${h.cc_emails || ''} ${h.sent_cc || ''}`.toLowerCase();
        if (!combined.includes(query)) return false;
      }
      if (historyFilterStatus !== 'all') {
        if ((h.status || '').toLowerCase() !== historyFilterStatus.toLowerCase()) return false;
      }
      if (historyFilterNotes) {
        const notesStr = `${getShortNote(h)} ${h.error_detail || ''} ${h.notes || ''}`.toLowerCase();
        if (!notesStr.includes(historyFilterNotes.toLowerCase())) return false;
      }
      return true;
    });
  }, [historyList, historyFilterDate, historyFilterTemplateName, historyFilterCadence, historyFilterPeriod, historyFilterType, historyFilterRecipient, historyFilterStatus, historyFilterNotes]);

  const totalHistoryPages = Math.max(1, Math.ceil(filteredHistory.length / historyPerPage));
  const paginatedHistory = useMemo(() => {
    return filteredHistory.slice(
      (historyPage - 1) * historyPerPage,
      historyPage * historyPerPage
    );
  }, [filteredHistory, historyPage, historyPerPage]);

  const hasActiveHistoryFilters = useMemo(() => {
    return Boolean(
      historyFilterDate.trim() ||
      historyFilterTemplateName.trim() ||
      historyFilterCadence.trim() ||
      historyFilterPeriod.trim() ||
      (historyFilterType && historyFilterType !== 'all') ||
      historyFilterRecipient.trim() ||
      (historyFilterStatus && historyFilterStatus !== 'all') ||
      historyFilterNotes.trim()
    );
  }, [historyFilterDate, historyFilterTemplateName, historyFilterCadence, historyFilterPeriod, historyFilterType, historyFilterRecipient, historyFilterStatus, historyFilterNotes]);

  const handleClearHistoryFilters = () => {
    setHistoryFilterDate('');
    setHistoryFilterTemplateName('');
    setHistoryFilterCadence('');
    setHistoryFilterPeriod('');
    setHistoryFilterType('all');
    setHistoryFilterRecipient('');
    setHistoryFilterStatus('all');
    setHistoryFilterNotes('');
    setHistoryPage(1);
  };

  // Remove padding from main.scanify-content on this page to prevent green margins
  useEffect(() => {
    const main = document.querySelector('.scanify-content');
    if (main) {
      const originalPadding = main.style.padding;
      main.style.padding = '0';
      return () => {
        main.style.padding = originalPadding;
      };
    }
  }, []);

  // ── 1. Initial Data Fetch ──────────────────────────────────────────────────
  useEffect(() => {
    loadAllData();
  }, []);

  const loadAllData = async () => {
    setLoading(true);
    try {
      // A. Fetch Registry from backend single source of truth
      try {
        const regRes = await APIbridge.client.get('/org/reports/weekly/registry');
        const regList = Array.isArray(regRes.data?.data) ? regRes.data.data : (Array.isArray(regRes.data) ? regRes.data : null);
        if (regList && regList.length > 0) {
          setReportRegistry(regList);
          setSelectedReportToAdd(prev => prev || regList[0].id);
        }
      } catch (err) {
        console.warn('Could not fetch registry from backend, using default registry:', err);
      }

      // B. Fetch Cabinets list
      try {
        const cabRes = await APIbridge.getCabinets();
        const cabs = (cabRes || []).map(c => c.cabinet_name || c.name).filter(Boolean);
        setAvailableCabinets(Array.from(new Set(cabs)));
      } catch (err) {
        console.warn('Could not load cabinets list:', err);
      }

      // C. Fetch Shared SMTP Config (Starts Empty by default)
      try {
        const confRes = await APIbridge.client.get('/org/reports/weekly/config');
        if (confRes.data?.data) {
          const d = confRes.data.data;
          const loaded = {
            is_enabled: d.is_enabled !== undefined ? Boolean(d.is_enabled) : true,
            smtp_host: d.smtp_host || '',
            smtp_port: d.smtp_port || 587,
            smtp_secure: Boolean(d.smtp_secure),
            smtp_user: d.smtp_user || '',
            smtp_pass: d.smtp_pass || '',
            smtp_from: d.smtp_from || '',
            is_verified: Boolean(d.is_verified),
          };
          setConfig(loaded);
          setSavedConfig(loaded.smtp_host ? loaded : null);
          setIsSmtpEditing(!loaded.smtp_host);

          // Initialize SMTP provider from host if already configured
          const host = (d.smtp_host || '').toLowerCase();
          if (host.includes('gmail') || host.includes('google')) {
            setSmtpProvider('google');
            setSmtpGuideTab('google');
          } else if (host.includes('outlook') || host.includes('office365') || host.includes('office')) {
            setSmtpProvider('outlook');
            setSmtpGuideTab('outlook');
          } else if (host.includes('zoho')) {
            setSmtpProvider('zoho');
            setSmtpGuideTab('zoho');
          } else if (host) {
            setSmtpProvider('other');
            setSmtpGuideTab('other');
          }
        }
      } catch (err) {
        console.warn('Could not load SMTP config:', err);
      }

      // D. Fetch Templates directly from Database (Shared for all logins under this organization)
      await loadTemplates();

      // E. Fetch Execution History
      await loadHistory();
    } catch (err) {
      console.error('Failed to load weekly report data:', err);
    } finally {
      setLoading(false);
    }
  };

  const sanitizeReportItems = (items, registryList) => {
    if (!Array.isArray(items)) return [];
    const regList = (registryList && registryList.length > 0) ? registryList : (reportRegistry.length > 0 ? reportRegistry : DEFAULT_REPORT_REGISTRY);
    return items.map(item => {
      const reg = regList.find(r => r.id === item.report_key || r.title === item.report_name);
      if (!reg) return item;
      const rawCols = Array.isArray(item.enabled_columns) && item.enabled_columns.length > 0
        ? item.enabled_columns
        : reg.defaultColumns;
      // Filter out obsolete/removed columns (e.g. 'Workflow Status', 'Last Updated') and sort strictly by reg.defaultColumns order
      const validCols = (reg.defaultColumns || []).filter(c => rawCols.includes(c));
      return {
        ...item,
        enabled_columns: validCols.length > 0 ? validCols : [...(reg.defaultColumns || [])]
      };
    });
  };

  const loadTemplates = async () => {
    try {
      const res = await APIbridge.client.get('/org/reports/weekly/templates');
      if (res.data?.success && Array.isArray(res.data.data)) {
        const sanitized = res.data.data.map(tpl => ({
          ...tpl,
          report_items: sanitizeReportItems(tpl.report_items)
        }));
        setTemplates(sanitized);
      } else {
        setTemplates([]);
      }
    } catch (err) {
      console.warn('Could not load weekly templates:', err);
      setTemplates([]);
    }
  };

  const loadHistory = async () => {
    try {
      const hRes = await APIbridge.client.get('/org/reports/weekly/history?page=1&page_size=20');
      if (hRes.data?.history) {
        setHistoryList(hRes.data.history);
        setHistoryTotal(hRes.data.total || 0);
      }
    } catch (err) {
      console.warn('Could not load execution history:', err);
    }
  };

  // ── 2. Universal Rolling 7-Day Window (Ends Day Before D at 23:59:59 IST) ──
  const rollingDateRange = useMemo(() => {
    const pad = n => String(n).padStart(2, '0');
    const now = new Date(); // local IST

    // End date is always the day before today (D - 1)
    const endDate = new Date(now);
    endDate.setDate(now.getDate() - 1);

    // Start date is 7 full calendar days prior
    const startDate = new Date(endDate);
    startDate.setDate(endDate.getDate() - 6);

    const formatYMD = d => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
    const formatDMY = d => `${pad(d.getDate())}-${pad(d.getMonth() + 1)}-${d.getFullYear()}`;

    return {
      fromDateISO: formatYMD(startDate),
      toDateISO: formatYMD(endDate),
      fromDateDisplay: formatDMY(startDate),
      toDateDisplay: formatDMY(endDate),
      label: `${formatDMY(startDate)} to ${formatDMY(endDate)}`
    };
  }, []);

  // ── 3. Save Configuration & Template Handlers ──────────────────────────────
  const handleSaveConfig = async (updatedObj = config) => {
    setSaving(true);
    try {
      const res = await APIbridge.client.post('/org/reports/weekly/config', updatedObj);
      if (res.data?.success) {
        const saved = {
          ...res.data.data,
          is_verified: false,
        };
        setConfig(saved);
        setSavedConfig(saved);
        setIsSmtpEditing(false);
        setSmtpStatusMessage(null);
        setBottomToast({
          show: true,
          status: 'warning',
          title: 'Configuration Saved',
          message: 'Settings saved! Please click "Test Mail Server Connection" below to verify handshake and connect.'
        });
        setTimeout(() => {
          setBottomToast(prev => ({ ...prev, show: false }));
        }, 5000);
      }
    } catch (err) {
      setNoticeModal({
        isOpen: true,
        type: 'error',
        title: 'Save Failed',
        message: err.response?.data?.message || err.message || 'Failed to save configuration.'
      });
    } finally {
      setSaving(false);
    }
  };

  const handleSaveTemplate = async () => {
    const missing = [];
    if (!draftConfig?.template_name?.trim()) {
      missing.push('Template Title is required');
    }
    if (!draftConfig?.to_emails?.trim()) {
      missing.push('To Recipients email is required');
    }
    if (!draftConfig?.report_items || draftConfig.report_items.length === 0) {
      missing.push('At least one Report must be added');
    }

    if (missing.length > 0) {
      setNoticeModal({
        isOpen: true,
        type: 'error',
        title: 'Mandatory Fields Missing',
        message: 'Please complete the following mandatory fields before saving:',
        items: missing
      });
      return;
    }

    // ── Email Format Validation for To and Cc ──
    const toList = (draftConfig?.to_emails || '')
      .split(',')
      .map(e => e.trim().replace(/[,;]/g, ''))
      .filter(Boolean);
    const ccList = (draftConfig?.cc_emails || '')
      .split(',')
      .map(e => e.trim().replace(/[,;]/g, ''))
      .filter(Boolean);

    const invalidEmails = [];
    if (toList.length === 0) {
      invalidEmails.push('To: At least one recipient email address is required.');
    } else {
      toList.forEach(email => {
        if (!isValidEmail(email)) {
          invalidEmails.push(`To: "${email}" is not a valid email address.`);
        }
      });
    }

    ccList.forEach(email => {
      if (!isValidEmail(email)) {
        invalidEmails.push(`Cc: "${email}" is not a valid email address.`);
      }
    });

    if (invalidEmails.length > 0) {
      setNoticeModal({
        isOpen: true,
        type: 'error',
        title: 'Invalid Email Address',
        message: 'Cannot save template because invalid email address format was entered. Please correct or remove:',
        items: invalidEmails
      });
      return;
    }

    // Check for duplicate template name
    const currentName = draftConfig.template_name.trim().toLowerCase();
    const isDuplicate = templates.some(t => {
      if (draftConfig.id && t.id === draftConfig.id) return false;
      return (t.template_name || '').trim().toLowerCase() === currentName;
    });

    if (isDuplicate) {
      setNoticeModal({
        isOpen: true,
        type: 'error',
        title: 'Duplicate Template Name',
        message: `A template with the name "${draftConfig.template_name.trim()}" already exists. Please choose a unique name.`
      });
      return;
    }

    setSaving(true);
    try {
      if (draftConfig.id) {
        await APIbridge.client.put(`/org/reports/weekly/templates/${draftConfig.id}`, draftConfig);
      } else {
        await APIbridge.client.post('/org/reports/weekly/templates', draftConfig);
      }
      await loadTemplates();
      setIsTemplateModalOpen(false);
      setNoticeModal({
        isOpen: true,
        type: 'success',
        title: 'Template Saved',
        message: `Template "${draftConfig.template_name.trim()}" has been saved successfully.`
      });
    } catch (err) {
      setNoticeModal({
        isOpen: true,
        type: 'error',
        title: 'Save Failed',
        message: err.response?.data?.message || err.message || 'Failed to save template.'
      });
    } finally {
      setSaving(false);
    }
  };

  const handleAddNewTemplate = () => {
    const registry = reportRegistry.length > 0 ? reportRegistry : DEFAULT_REPORT_REGISTRY;
    const defaultItem = registry[0];
    setSelectedReportToAdd(defaultItem?.id || '');
    setDraftConfig({
      template_name: `Weekly Operations Digest ${templates.length + 1}`,
      schedule_day: 'Friday',
      dispatch_time: '18:00',
      timezone: 'Asia/Kolkata',
      to_emails: '',
      cc_emails: '',
      bcc_emails: '',
      subject_template: 'Weekly Operational Report – {date_range}',
      top_body_content: 'Dear Team,\n\nPlease find attached the Weekly Operational & Audit digest for the last 7-day period. Summary tables for selected reports are embedded below.',
      bottom_body_content: 'This report was generated automatically by Kodivian Scanify. For discrepancies, please refer to the attached Excel workbook.',
      attach_excel: true,
      report_items: []
    });
    setOpenWorksheets({});
    setReportSearchQuery('');
    setReportCategoryFilter('All');
    setCurrentTemplateStep(1);
    setIsTemplateModalOpen(true);
  };

  const handleEditTemplate = (tpl) => {
    const draft = JSON.parse(JSON.stringify(tpl));
    if (!draft.bcc_emails) draft.bcc_emails = '';
    const registry = reportRegistry.length > 0 ? reportRegistry : DEFAULT_REPORT_REGISTRY;
    draft.report_items = sanitizeReportItems(draft.report_items, registry);
    setSelectedReportToAdd(registry[0]?.id || 'po-availability-report');
    setDraftConfig(draft);
    const initialOpen = {};
    (draft.report_items || []).forEach((_, idx) => {
      initialOpen[idx] = idx === 0;
    });
    setOpenWorksheets(initialOpen);
    setReportSearchQuery('');
    setReportCategoryFilter('All');
    setCurrentTemplateStep(1);
    setIsTemplateModalOpen(true);
  };

  const handleRunTemplate = async (tpl) => {
    if (!tpl) return;

    setBottomToast({
      show: true,
      status: 'processing',
      title: 'Processing Weekly Report',
      message: `Compiling data & generating report for "${tpl.template_name}"...`
    });

    try {
      const res = await APIbridge.client.post('/org/reports/weekly/trigger-now', {
        templateId: tpl.id
      });

      if (res.data?.success) {
        setBottomToast({
          show: true,
          status: 'success',
          title: 'Report Dispatched',
          message: `Weekly report for "${tpl.template_name}" successfully dispatched to ${tpl.to_emails || 'configured recipients'}.`
        });
        loadHistory();
        setTimeout(() => {
          setBottomToast(prev => ({ ...prev, show: false }));
        }, 4000);
      } else {
        setBottomToast({
          show: true,
          status: 'error',
          title: 'Dispatch Failed',
          message: res.data?.message || 'Weekly report execution failed.'
        });
        setTimeout(() => {
          setBottomToast(prev => ({ ...prev, show: false }));
        }, 4000);
      }
    } catch (err) {
      console.error('Run Now failed:', err);
      setBottomToast({
        show: true,
        status: 'error',
        title: 'Dispatch Failed',
        message: err.response?.data?.message || err.message || 'Execution error.'
      });
      setTimeout(() => {
        setBottomToast(prev => ({ ...prev, show: false }));
      }, 4000);
    }
  };

  const handleToggleTemplateStatus = async (tpl) => {
    if (!tpl || !tpl.id) return;
    const newStatus = tpl.is_enabled === false ? true : false;
    
    // Optimistic UI update
    setTemplates(prev => prev.map(t => t.id === tpl.id ? { ...t, is_enabled: newStatus } : t));

    try {
      const payload = {
        ...tpl,
        is_enabled: newStatus
      };
      await APIbridge.client.put(`/org/reports/weekly/templates/${tpl.id}`, payload);
      
      setBottomToast({
        show: true,
        status: newStatus ? 'success' : 'processing',
        title: newStatus ? 'Template Activated' : 'Template Inactive',
        message: newStatus 
          ? `Template "${tpl.template_name}" is now Active. Automatic weekly scheduling is running.`
          : `Template "${tpl.template_name}" is now Inactive. Automatic scheduling is paused (Manual "Run Now" is still available).`
      });
      setTimeout(() => {
        setBottomToast(prev => ({ ...prev, show: false }));
      }, 4000);
      loadTemplates();
    } catch (err) {
      console.error('Failed to toggle template status:', err);
      // Revert optimistic update
      setTemplates(prev => prev.map(t => t.id === tpl.id ? { ...t, is_enabled: !newStatus } : t));
      setNoticeModal({
        isOpen: true,
        type: 'error',
        title: 'Status Update Failed',
        message: err.response?.data?.message || err.message || 'Failed to update template status.'
      });
    }
  };

  const handleDeleteTemplate = (tpl) => {
    if (!tpl) return;
    setDeleteModal({
      isOpen: true,
      templateId: tpl.id,
      templateName: tpl.template_name
    });
  };

  const confirmDeleteTemplate = async () => {
    if (!deleteModal.templateId) return;
    try {
      await APIbridge.client.delete(`/org/reports/weekly/templates/${deleteModal.templateId}`);
      setDeleteModal({ isOpen: false, templateId: null, templateName: '' });
      await loadTemplates();
      setBottomToast({
        show: true,
        status: 'success',
        title: 'Template Deleted',
        message: `Template "${deleteModal.templateName}" has been removed.`
      });
      setTimeout(() => {
        setBottomToast(prev => ({ ...prev, show: false }));
      }, 4000);
    } catch (err) {
      setNoticeModal({
        isOpen: true,
        type: 'error',
        title: 'Delete Failed',
        message: err.response?.data?.message || err.message || 'Could not delete template.'
      });
    }
  };

  const handleSelectProvider = (prov) => {
    if (!isSmtpEditing) return;
    setSmtpProvider(prov);
    setSmtpGuideTab(prov);
    setSmtpStatusMessage(null);

    const isThisSaved = isProviderActive(prov, savedConfig?.smtp_host);
    if (isThisSaved && savedConfig) {
      // Restore saved configuration for this provider
      setConfig({ ...savedConfig });
      setIsSmtpEditing(false);
    } else {
      // Switched to another provider: clear credentials so they do not leak across providers
      const defs = getProviderDefaults(prov);
      setConfig({
        is_enabled: true,
        smtp_host: defs.smtp_host,
        smtp_port: defs.smtp_port,
        smtp_secure: defs.smtp_secure,
        smtp_user: '',
        smtp_pass: '',
        smtp_from: '',
        is_verified: false,
      });
      setIsSmtpEditing(true);
    }
  };

  const currentGuide = useMemo(() => {
    const guides = {
      zoho: {
        title: 'How to get Zoho App Password',
        subtitle: 'Step-by-step instructions for 2-Factor Authentication (2FA)',
        badge: 'Required for 2FA',
        steps: [
          <>Go to your Zoho Account at <a href="https://mail.zoho.com" target="_blank" rel="noreferrer" className="font-bold text-slate-800 underline hover:text-indigo-600 inline-flex items-center gap-0.5">mail.zoho.com <ExternalLink size={11} /></a> and open <strong>Profile &rarr; My Account</strong>.</>,
          <>Select <strong>Security</strong> on the left navigation bar.</>,
          <>Ensure <strong>Two-Factor Authentication (2FA)</strong> is turned <strong>ON</strong>.</>,
          <>Navigate to <strong>Application-Specific Passwords</strong> and click <strong>Generate New Password</strong>.</>,
          <>Enter app name (e.g. <strong>Scanify Weekly</strong>), copy the generated <strong>16-character code</strong>, and paste it into the <strong>SMTP Password</strong> field.</>
        ]
      },
      google: {
        title: 'How to get Google / Gmail App Password',
        subtitle: 'Step-by-step instructions for 2-Factor Authentication (2FA)',
        badge: 'Required for 2FA',
        steps: [
          <>Go to your Google Account at <a href="https://myaccount.google.com" target="_blank" rel="noreferrer" className="font-bold text-slate-800 underline hover:text-indigo-600 inline-flex items-center gap-0.5">myaccount.google.com <ExternalLink size={11} /></a>.</>,
          <>Select <strong>Security</strong> on the left navigation bar.</>,
          <>Ensure <strong>2-Step Verification</strong> is turned <strong>ON</strong>.</>,
          <>Search for <strong>App Passwords</strong> and enter an app name (e.g. <strong>Scanify</strong>).</>,
          <>Copy the generated <strong>16-character code</strong> and paste it into the <strong>App Password</strong> field.</>
        ]
      },
      outlook: {
        title: 'How to get Microsoft Outlook App Password',
        subtitle: 'Step-by-step instructions for 2-Factor Authentication (2FA)',
        badge: 'Required for 2FA',
        steps: [
          <>Log in to your Microsoft Account at <a href="https://account.microsoft.com/security" target="_blank" rel="noreferrer" className="font-bold text-slate-800 underline hover:text-indigo-600 inline-flex items-center gap-0.5">account.microsoft.com/security <ExternalLink size={11} /></a>.</>,
          <>In Microsoft 365 Admin Center, ensure <strong>Authenticated SMTP</strong> is enabled for the sender mailbox.</>,
          <>Navigate to <strong>Advanced Security Options</strong> under Additional security.</>,
          <>Under <strong>App passwords</strong>, click <strong>Create a new app password</strong>.</>,
          <>Copy the generated <strong>app password</strong> and paste it into the <strong>SMTP Password</strong> field.</>
        ]
      },
      other: {
        title: 'How to configure Custom SMTP Server',
        subtitle: 'Step-by-step instructions for Outgoing Mail Relay',
        badge: 'Standard Relay',
        steps: [
          <>Obtain your outgoing SMTP host hostname and port from your mail administrator or cloud provider.</>,
          <>Select Port <strong>465</strong> for SSL or Port <strong>587</strong> for STARTTLS encryption.</>,
          <>Enter your SMTP username (typically your authenticated email address or API Key ID).</>,
          <>Provide the SMTP password or API token generated by your relay service.</>,
          <>Ensure that the Sender From domain has authorized SPF/DKIM records to guarantee inbox delivery.</>
        ]
      }
    };
    return guides[smtpProvider] || guides.zoho;
  }, [smtpProvider]);

  // ── 4. SMTP Handshake Test ────────────────────────────────────────────────
  const handleTestSmtp = async () => {
    setTestingSmtp(true);
    setSmtpStatusMessage(null);
    try {
      const res = await APIbridge.client.post('/org/reports/weekly/test-smtp', {
        smtp_host: config.smtp_host,
        smtp_port: config.smtp_port,
        smtp_secure: config.smtp_secure,
        smtp_user: config.smtp_user,
        smtp_pass: config.smtp_pass,
        smtp_from: config.smtp_from,
        test_recipient: testRecipient?.trim() || config.smtp_user?.trim()
      });

      if (res.data?.ok) {
        setConfig(prev => ({ ...prev, is_verified: true }));
        setSavedConfig(prev => prev ? ({ ...prev, is_verified: true }) : ({ ...config, is_verified: true }));
        setSmtpStatusMessage({ success: true, message: res.data.message });
        setBottomToast({
          show: true,
          status: 'success',
          title: 'Connection Verified',
          message: 'Server handshake successful. Provider is now verified and connected!'
        });
        setTimeout(() => {
          setBottomToast(prev => ({ ...prev, show: false }));
        }, 5000);
        setTimeout(() => {
          setSmtpStatusMessage(null);
        }, 5000);
      } else {
        setConfig(prev => ({ ...prev, is_verified: false }));
        setSavedConfig(prev => prev ? ({ ...prev, is_verified: false }) : null);
        setSmtpStatusMessage({ success: false, message: res.data?.message || 'SMTP verification failed.' });
      }
    } catch (err) {
      const errMsg = err.response?.data?.message || err.message;
      setConfig(prev => ({ ...prev, is_verified: false }));
      setSavedConfig(prev => prev ? ({ ...prev, is_verified: false }) : null);
      setSmtpStatusMessage({ success: false, message: errMsg });
    } finally {
      setTestingSmtp(false);
    }
  };

  // ── 5. Trigger Shared Backend "Run Now" ────────────────────────────────────
  const handleTriggerRunNow = async () => {
    setShowRunConfirmModal(false);
    setIsExecuting(true);
    setExecutionMessage('Executing server extraction & multi-sheet Excel generation...');

    try {
      const myEmail = user?.email || user?.username;
      const res = await APIbridge.client.post('/org/reports/weekly/trigger-now', {
        customDateRange: {
          fromDate: rollingDateRange.fromDateISO,
          toDate: rollingDateRange.toDateISO
        },
        overrideRecipient: sendToMeOnly ? myEmail : undefined
      });

      if (res.data?.success) {
        setNoticeModal({
          isOpen: true,
          type: 'success',
          title: 'Report Dispatched',
          message: `Success! Weekly Report generated and dispatched.\n\nPeriod: ${res.data.summary?.period || ''}\nReports Processed: ${res.data.summary?.reportsProcessed || ''}`
        });
        loadHistory();
      }
    } catch (err) {
      console.error('Run Now failed:', err);
      setNoticeModal({
        isOpen: true,
        type: 'error',
        title: 'Execution Failed',
        message: `Weekly report execution failed: ${err.response?.data?.message || err.message}`
      });
    } finally {
      setIsExecuting(false);
      setExecutionMessage('');
    }
  };

  // ── 6. Export Execution History to Excel ──────────────────────────────────
  const handleExportHistory = async () => {
    try {
      let itemsToExport = historyList;
      try {
        const fullRes = await APIbridge.client.get('/org/reports/weekly/history?page=1&page_size=1000');
        if (fullRes.data?.history && fullRes.data.history.length > 0) {
          itemsToExport = fullRes.data.history;
        }
      } catch (e) {
        console.warn('Fallback to local history list for export:', e);
      }

      if (!itemsToExport || itemsToExport.length === 0) {
        setNoticeModal({
          isOpen: true,
          type: 'info',
          title: 'No Data to Export',
          message: 'No execution history records are available to export.'
        });
        return;
      }

      const exportData = itemsToExport.map(h => ({
        'Execution ID': h.id,
        'Dispatched At (IST)': h.created_at ? new Date(h.created_at).toLocaleString('en-IN', { timeZone: 'Asia/Kolkata' }) : '',
        'Template Name': h.template_name || 'Weekly Operations Digest',
        'Schedule Cadence': h.schedule_cadence || `Every ${h.schedule_day || 'Friday'} at ${h.dispatch_time || '18:00'} (${h.timezone || 'Asia/Kolkata'})`,
        'Reporting Period From': h.date_from || '',
        'Reporting Period To': h.date_to || '',
        'Execution Mode': (h.execution_type || '').toUpperCase(),
        'Recipient Emails': h.sent_to || '',
        'Status': (h.status || '').toUpperCase(),
        'Execution Notes / Log': h.notes || h.error_detail || 'Completed cleanly'
      }));

      const ws = XLSX.utils.json_to_sheet(exportData);
      const wb = XLSX.utils.book_new();
      XLSX.utils.book_append_sheet(wb, ws, 'Execution History');
      XLSX.writeFile(wb, `Scanify_Weekly_Execution_History_${new Date().toISOString().slice(0, 10)}.xlsx`);
    } catch (err) {
      setNoticeModal({
        isOpen: true,
        type: 'error',
        title: 'Export Failed',
        message: `Export history failed: ${err.message}`
      });
    }
  };

  // ── 7. Client Direct Excel Download ───────────────────────────────────────
  const handleDirectExcelDownload = async () => {
    if (!config.report_items || config.report_items.length === 0) {
      setNoticeModal({
        isOpen: true,
        type: 'error',
        title: 'No Reports Configured',
        message: 'No reports are configured in the template to export.'
      });
      return;
    }

    setIsExecuting(true);
    setExecutionMessage('Building multi-sheet Excel file for direct browser download...');

    try {
      const workbook = XLSX.utils.book_new();
      const usedSheetNames = new Set();

      for (let i = 0; i < config.report_items.length; i++) {
        const item = config.report_items[i];
        const registry = reportRegistry.length > 0 ? reportRegistry : DEFAULT_REPORT_REGISTRY;
        const reg = registry.find(r => r.id === item.report_key || r.title === item.report_name);
        if (!reg) continue;

        setExecutionMessage(`Fetching ${item.report_name || reg.title} (${i + 1}/${config.report_items.length})...`);

        // Fetch using APIbridge
        let rawRows = [];
        let sheetFetchError = null;

        try {
          const params = {
            fromDate: `${rollingDateRange.fromDateISO} 00:00:00+05:30`,
            toDate: `${rollingDateRange.toDateISO} 23:59:59+05:30`,
            cabinetFilter: item.cabinet_name === 'All Cabinets' ? 'All' : item.cabinet_name
          };

          if (reg.id === 'po-availability-report') {
            const res = await APIbridge.getPoAvailabilityReport(params);
            rawRows = (res?.raw_orders || []).map(reg.formatRow);
          } else if (reg.id === 'three-way-matching-report') {
            const res = await APIbridge.getThreeWayMatchingReport(params);
            rawRows = (res?.raw_orders || []).map(reg.formatRow);
          } else if (reg.id === 'po-difference-report') {
            const res = await APIbridge.getPoDifferenceReport(params);
            rawRows = (res?.raw_orders || []).map(reg.formatRow);
          } else if (reg.id === 'grn-availability-report') {
            const res = await APIbridge.getGrnAvailabilityReport(params);
            rawRows = (res?.raw_orders || []).map(reg.formatRow);
          } else if (reg.id === 'grn-difference-report') {
            const res = await APIbridge.getGrnDifferenceReport(params);
            rawRows = (res?.raw_orders || []).map(reg.formatRow);
          } else if (reg.id === 'erp-api-logs-report') {
            const res = await APIbridge.getErpApiLogsReport(params);
            rawRows = (res?.logs || []).map(reg.formatRow);
          } else if (reg.id === 'outgoing-push-report') {
            const res = await APIbridge.getOutgoingPushReport(params);
            rawRows = (res?.items || res?.raw_orders || []).map(reg.formatRow);
          } else if (reg.id === 'incoming-pull-report') {
            const res = await APIbridge.getIncomingPullReport(params);
            rawRows = (res?.raw_events || res?.items || []).map(reg.formatRow);
          } else if (reg.id === 'vendor-scorecard-report') {
            const res = await APIbridge.getVendorScorecardReport(params);
            rawRows = (res?.scorecard || res?.vendors || []).map(reg.formatRow);
          } else if (reg.id === 'blocked-aging-report') {
            const res = await APIbridge.getBlockedAgingReport(params);
            rawRows = (res?.invoices || res?.raw_orders || []).map(reg.formatRow);
          } else if (reg.id === 'tolerance-variance-report') {
            const res = await APIbridge.getToleranceVarianceReport(params);
            rawRows = (res?.invoices || res?.raw_orders || []).map(reg.formatRow);
          } else if (reg.id === 'workflow-report') {
            const res = await APIbridge.getAllWorkflowDetails(params);
            rawRows = (Array.isArray(res) ? res : res?.data || []).map(reg.formatRow);
          } else if (reg.id === 'shared-documents') {
            const res = await APIbridge.getSharedDocumentsReport({
              limit: 1000,
              fromDate: params.fromDate,
              toDate: params.toDate,
              cabinetFilter: params.cabinetFilter !== 'All' ? params.cabinetFilter : undefined
            });
            rawRows = (res?.data || []).map(reg.formatRow);
          } else if (reg.id === 'access-logs') {
            const res = await APIbridge.getLogs({
              page: 1,
              limit: 1000,
              type: 'access',
              fromDate: params.fromDate,
              toDate: params.toDate,
              cabinetFilter: params.cabinetFilter !== 'All' ? params.cabinetFilter : undefined
            });
            rawRows = (res?.data || []).map(reg.formatRow);
          } else if (reg.id === 'invoice-logs') {
            const res = await APIbridge.getInvoiceLogs({
              page: 1,
              limit: 1000,
              fromDate: params.fromDate,
              toDate: params.toDate,
              cabinetFilter: params.cabinetFilter !== 'All' ? params.cabinetFilter : undefined
            });
            rawRows = (res?.data || []).map(reg.formatRow);
          } else if (reg.id === 'status-report') {
            const res = await APIbridge.getStatusReport({
              fromDate: params.fromDate,
              toDate: params.toDate,
              cabinetId: params.cabinetFilter !== 'All' ? params.cabinetFilter : undefined
            });
            rawRows = (res?.data || []).map(reg.formatRow);
          }
        } catch (e) {
          console.warn(`Could not load rows for ${reg.title}:`, e);
          sheetFetchError = e.message || 'Failed to fetch report data';
        }

        if (sheetFetchError) {
          let errorBase = `${(item.report_name || reg.title).replace(/[*?:/\\\[\]]/g, '').slice(0, 23).trim()} - ERROR`;
          let safeSheetName = errorBase;
          let counter = 2;
          while (usedSheetNames.has(safeSheetName.toLowerCase())) {
            safeSheetName = `${errorBase.slice(0, 28)}_${counter}`;
            counter++;
          }
          usedSheetNames.add(safeSheetName.toLowerCase());

          const errorWs = XLSX.utils.json_to_sheet([{ 'Error': `Failed to extract report data: ${sheetFetchError}` }]);
          XLSX.utils.book_append_sheet(workbook, errorWs, safeSheetName);
          continue;
        }

        // Filter columns
        const enabledCols = Array.isArray(item.enabled_columns) && item.enabled_columns.length > 0
          ? item.enabled_columns
          : reg.defaultColumns;

        const cleanedRows = rawRows.map(row => {
          const clean = {};
          enabledCols.forEach(col => {
            if (row[col] !== undefined) clean[col] = row[col];
          });
          return clean;
        });

        let baseSheetName = (item.report_name || reg.title).replace(/[*?:/\\\[\]]/g, '').slice(0, 31).trim();
        let safeSheetName = baseSheetName;
        let counter = 2;
        while (usedSheetNames.has(safeSheetName.toLowerCase())) {
          safeSheetName = `${baseSheetName.slice(0, 28)}_${counter}`;
          counter++;
        }
        usedSheetNames.add(safeSheetName.toLowerCase());

        const ws = XLSX.utils.json_to_sheet(cleanedRows);
        XLSX.utils.book_append_sheet(workbook, ws, safeSheetName);
      }

      const fileName = `Weekly_Consolidated_Report_${rollingDateRange.fromDateDisplay}_to_${rollingDateRange.toDateDisplay}.xlsx`;
      XLSX.writeFile(workbook, fileName);
    } catch (err) {
      alert(`Excel export failed: ${err.message}`);
    } finally {
      setIsExecuting(false);
      setExecutionMessage('');
    }
  };

  // ── 7. Draft Modal Helpers ────────────────────────────────────────────────
  const openEditModal = () => {
    setDraftConfig(JSON.parse(JSON.stringify(config)));
    setIsTemplateModalOpen(true);
  };

  const handleAddReportToDraft = (reportId = selectedReportToAdd, insertIndex = null) => {
    const now = Date.now();
    if (now - lastAddReportTimestampRef.current < 250) {
      return; // Prevent duplicate drop event trigger
    }
    lastAddReportTimestampRef.current = now;

    const registry = reportRegistry.length > 0 ? reportRegistry : DEFAULT_REPORT_REGISTRY;
    const reg = registry.find(r => r.id === reportId || r.report_key === reportId || r.title === reportId)
      || registry[0];
    if (!reg || !draftConfig) return;

    const newItem = {
      report_key: reg.id || reg.report_key,
      report_name: reg.title || reg.name || reg.report_name,
      cabinet_name: 'All Cabinets',
      enabled_columns: [...(reg.defaultColumns || [])],
      main_metric_column: reg.mainColumn || ''
    };

    setDraftConfig(prev => {
      const items = [...(prev.report_items || [])];
      let targetIdx = items.length;
      if (typeof insertIndex === 'number' && insertIndex >= 0 && insertIndex <= items.length) {
        items.splice(insertIndex, 0, newItem);
        targetIdx = insertIndex;
      } else {
        items.push(newItem);
      }
      setOpenWorksheets({ [targetIdx]: true });
      return {
        ...prev,
        report_items: items
      };
    });
  };

  const handleRemoveReportFromDraft = (index) => {
    setDraftConfig(prev => {
      const next = [...prev.report_items];
      next.splice(index, 1);
      return { ...prev, report_items: next };
    });
    setOpenWorksheets(prev => {
      const next = {};
      Object.keys(prev).forEach(k => {
        const num = Number(k);
        if (num < index) next[num] = prev[num];
        else if (num > index) next[num - 1] = prev[num];
      });
      return next;
    });
  };

  const handleMoveReportItem = (fromIndex, toIndex) => {
    if (fromIndex === toIndex || fromIndex < 0 || toIndex < 0) return;
    setDraftConfig(prev => {
      const items = [...(prev.report_items || [])];
      if (fromIndex >= items.length || toIndex >= items.length) return prev;
      const [moved] = items.splice(fromIndex, 1);
      items.splice(toIndex, 0, moved);
      return { ...prev, report_items: items };
    });
    setOpenWorksheets({});
  };

  const toggleWorksheetOpen = (idx) => {
    setOpenWorksheets(prev => ({
      ...prev,
      [idx]: !prev[idx]
    }));
  };

  const handleToggleColumnInDraft = (itemIndex, colName) => {
    setDraftConfig(prev => {
      const next = [...prev.report_items];
      const item = { ...next[itemIndex] };
      const cols = Array.isArray(item.enabled_columns) ? [...item.enabled_columns] : [];
      let nextCols;
      if (cols.includes(colName)) {
        nextCols = cols.filter(c => c !== colName);
      } else {
        nextCols = [...cols, colName];
      }
      const registry = reportRegistry.length > 0 ? reportRegistry : DEFAULT_REPORT_REGISTRY;
      const reg = registry.find(r => r.id === item.report_key || r.title === item.report_name);
      const allCols = reg?.defaultColumns || [];
      // Keep strictly in canonical definition order of allCols
      item.enabled_columns = allCols.filter(c => nextCols.includes(c));
      next[itemIndex] = item;
      return { ...prev, report_items: next };
    });
  };

  const handleToggleAllColumnsInDraft = (itemIndex, enableAll) => {
    setDraftConfig(prev => {
      const next = [...prev.report_items];
      const item = { ...next[itemIndex] };
      const registry = reportRegistry.length > 0 ? reportRegistry : DEFAULT_REPORT_REGISTRY;
      const reg = registry.find(r => r.id === item.report_key || r.title === item.report_name);
      item.enabled_columns = enableAll ? [...(reg?.defaultColumns || [])] : [];
      next[itemIndex] = item;
      return { ...prev, report_items: next };
    });
  };

  const handleCabinetChangeInDraft = (itemIndex, cabName) => {
    setDraftConfig(prev => {
      const next = [...prev.report_items];
      next[itemIndex] = { ...next[itemIndex], cabinet_name: cabName };
      return { ...prev, report_items: next };
    });
  };

  const daysOfWeek = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];

  if (loading) {
    return (
      <div className="min-h-screen bg-slate-50 flex flex-col items-center justify-center gap-3">
        <RefreshCw size={28} className="animate-spin text-indigo-600" />
        <p className="text-xs font-bold text-slate-500 uppercase tracking-wider">Loading Weekly Reports...</p>
      </div>
    );
  }

  // ── 8. DARK THEMED APPLICATION POPUPS (NO BLUE, APPLICATION BLACK) ────────
  const renderDarkModals = () => (
    <>
      {/* White Theme Notice / Validation Modal */}
      {noticeModal.isOpen && (
        <div className="fixed inset-0 z-50 bg-black/40 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white text-slate-800 rounded-xl max-w-md w-full p-6 shadow-2xl border border-slate-200">
            <div className="flex items-start gap-3">
              <div className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 ${
                noticeModal.type === 'error' ? 'bg-rose-50 text-rose-600 border border-rose-200' :
                noticeModal.type === 'success' ? 'bg-emerald-50 text-emerald-600 border border-emerald-200' :
                'bg-slate-100 text-slate-600 border border-slate-200'
              }`}>
                {noticeModal.type === 'error' ? (
                  <AlertCircle size={20} className="text-rose-600" />
                ) : noticeModal.type === 'success' ? (
                  <CheckCircle2 size={20} className="text-emerald-600" />
                ) : (
                  <Info size={20} className="text-slate-600" />
                )}
              </div>
              <div className="flex-1 min-w-0">
                <h3 className="font-bold text-base text-slate-900">{noticeModal.title}</h3>
                <p className="text-xs text-slate-600 mt-1 whitespace-pre-line leading-relaxed">
                  {noticeModal.message}
                </p>
                {noticeModal.items && noticeModal.items.length > 0 && (
                  <ul className="mt-3 space-y-1.5 text-xs text-rose-800 bg-rose-50/70 p-3 rounded-lg border border-rose-200">
                    {noticeModal.items.map((item, idx) => (
                      <li key={idx} className="flex items-center gap-2">
                        <span className="w-1.5 h-1.5 rounded-full bg-rose-500 shrink-0"></span>
                        <span className="font-semibold">{item}</span>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            </div>
            <div className="mt-6 flex justify-end">
              <button
                type="button"
                onClick={() => setNoticeModal({ isOpen: false, type: 'info', title: '', message: '', items: [] })}
                className="px-4 py-2 bg-slate-900 hover:bg-slate-800 text-white rounded-lg text-xs font-bold transition-colors cursor-pointer"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}

      {/* White Theme Delete Confirmation Modal */}
      {deleteModal.isOpen && (
        <div className="fixed inset-0 z-50 bg-black/40 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white text-slate-800 rounded-xl max-w-md w-full p-6 shadow-2xl border border-slate-200">
            <div className="flex items-start gap-3">
              <div className="w-10 h-10 rounded-xl bg-rose-50 border border-rose-200 flex items-center justify-center shrink-0">
                <Trash2 size={20} className="text-rose-600" />
              </div>
              <div className="flex-1 min-w-0">
                <h3 className="font-bold text-base text-slate-900">Delete Template</h3>
                <p className="text-xs text-slate-600 mt-1">
                  Are you sure you want to delete template <strong className="text-slate-900">"{deleteModal.templateName}"</strong>? This action cannot be undone.
                </p>
              </div>
            </div>
            <div className="mt-6 flex justify-end gap-2.5">
              <button
                type="button"
                onClick={() => setDeleteModal({ isOpen: false, templateName: '' })}
                className="px-4 py-2 bg-white hover:bg-slate-50 text-slate-700 border border-slate-300 rounded-lg text-xs font-bold transition-colors cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={confirmDeleteTemplate}
                className="px-4 py-2 bg-rose-600 hover:bg-rose-700 text-white rounded-lg text-xs font-bold transition-colors cursor-pointer"
              >
                Delete
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ── BOTTOM NOTIFICATION POPUP (PROCESSING & REPORT DISPATCHED) ── */}
      {bottomToast.show && (
        <div className="fixed bottom-6 right-6 z-50 max-w-md w-full bg-white text-slate-800 rounded-xl shadow-2xl border border-slate-200 p-4 animate-in slide-in-from-bottom duration-200">
          <div className="flex items-start gap-3">
            <div className={`w-9 h-9 rounded-lg flex items-center justify-center shrink-0 mt-0.5 ${
              bottomToast.status === 'processing' ? 'bg-slate-100 border border-slate-200 text-slate-700' :
              bottomToast.status === 'success' ? 'bg-emerald-50 border border-emerald-200 text-emerald-600' :
              bottomToast.status === 'warning' ? 'bg-amber-50 border border-amber-200 text-amber-600' :
              'bg-rose-50 border border-rose-200 text-rose-600'
            }`}>
              {bottomToast.status === 'processing' ? (
                <RefreshCw size={17} className="animate-spin text-slate-800" />
              ) : bottomToast.status === 'success' ? (
                <CheckCircle2 size={17} className="text-emerald-600" />
              ) : bottomToast.status === 'warning' ? (
                <AlertCircle size={17} className="text-amber-600" />
              ) : (
                <AlertCircle size={17} className="text-rose-600" />
              )}
            </div>
            <div className="flex-1 min-w-0">
              <h4 className="text-xs font-bold text-slate-900 leading-tight">
                {bottomToast.title}
              </h4>
              <p className="text-[11px] text-slate-600 mt-0.5 leading-snug">
                {bottomToast.message}
              </p>
            </div>
            <button
              type="button"
              onClick={() => setBottomToast(prev => ({ ...prev, show: false }))}
              className="text-slate-400 hover:text-slate-700 p-1 rounded-md transition-colors cursor-pointer"
            >
              <X size={14} />
            </button>
          </div>
        </div>
      )}

      {/* ── EMAIL BODY / FAILURE LOG MODAL (SIMPLE & EASY TO UNDERSTAND) ── */}
      {selectedEmailHistory && (
        <div 
          className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-sm flex items-center justify-center p-4 sm:p-6 animate-in fade-in duration-150"
          onClick={() => setSelectedEmailHistory(null)}
        >
          <div 
            className="w-full max-w-4xl max-h-[90vh] bg-white rounded-2xl shadow-2xl border border-slate-200/90 flex flex-col overflow-hidden animate-in zoom-in-95 duration-150"
            onClick={(e) => e.stopPropagation()}
          >
            {/* Header Bar */}
            <div className="px-5 py-4 bg-slate-900 text-white flex items-center justify-between shrink-0">
              <div className="flex items-center gap-3 min-w-0">
                <div className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 ${
                  selectedEmailHistory.status === 'failed' ? 'bg-rose-500/20 text-rose-300' : 'bg-white/10 text-white'
                }`}>
                  {selectedEmailHistory.status === 'failed' ? <AlertCircle size={20} /> : <Mail size={18} />}
                </div>
                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    <h3 className="text-sm font-bold text-white truncate">
                      {selectedEmailHistory.template_name || selectedEmailHistory.subject || 'Weekly Operations Digest'}
                    </h3>
                    <span className={`text-[10px] font-black px-2 py-0.5 rounded-full shrink-0 ${
                      selectedEmailHistory.status === 'success' ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/30' :
                      selectedEmailHistory.status === 'warning' ? 'bg-amber-500/20 text-amber-300 border border-amber-500/30' :
                      'bg-rose-500/20 text-rose-300 border border-rose-500/30'
                    }`}>
                      {selectedEmailHistory.status?.toUpperCase() || 'FAILED'}
                    </span>
                  </div>
                  <p className="text-[11px] text-slate-300 truncate mt-0.5">
                    Dispatched to: <span className="text-white font-medium">{selectedEmailHistory.to_emails || selectedEmailHistory.sent_to || 'Recipients'}</span> • {selectedEmailHistory.created_at ? new Date(selectedEmailHistory.created_at).toLocaleString('en-IN', { timeZone: 'Asia/Kolkata' }) : '—'}
                  </p>
                </div>
              </div>

              {/* Top Close Button 'X' */}
              <button
                type="button"
                onClick={() => setSelectedEmailHistory(null)}
                className="w-8 h-8 rounded-lg bg-white/10 hover:bg-white/20 text-white flex items-center justify-center transition-colors cursor-pointer shrink-0 ml-3"
                title="Close"
              >
                <X size={18} />
              </button>
            </div>

            {/* If FAILED: Render Clean, Easy-to-Understand Diagnostic Card */}
            {selectedEmailHistory.status === 'failed' ? (() => {
              const friendly = getFriendlyErrorInfo(selectedEmailHistory.error_detail);
              return (
                <div className="p-6 bg-slate-50/60 space-y-4 overflow-y-auto max-h-[75vh]">
                  {/* 1. What Happened (Plain English) */}
                  <div className="p-4 rounded-xl bg-white border border-rose-200 shadow-2xs flex items-start gap-3.5">
                    <div className="w-9 h-9 rounded-lg bg-rose-100 text-rose-600 flex items-center justify-center shrink-0">
                      <XCircle size={20} />
                    </div>
                    <div className="flex-1 min-w-0">
                      <h4 className="text-sm font-bold text-rose-900">
                        {friendly.title}
                      </h4>
                      <p className="text-xs text-slate-600 mt-1 leading-relaxed">
                        {friendly.explanation}
                      </p>
                    </div>
                  </div>

                  {/* 2. How to Fix (Clear Solution + Direct Action Button) */}
                  <div className="p-4 rounded-xl bg-amber-50/90 border border-amber-200/90 flex items-start gap-3.5 text-xs">
                    <div className="w-9 h-9 rounded-lg bg-amber-100 text-amber-700 flex items-center justify-center shrink-0">
                      <AlertCircle size={18} />
                    </div>
                    <div className="flex-1 min-w-0">
                      <h5 className="font-bold text-amber-950 text-xs">
                        Recommended Solution:
                      </h5>
                      <p className="text-amber-900 mt-1 leading-relaxed font-medium">
                        {friendly.fix}
                      </p>
                      <button
                        type="button"
                        onClick={() => {
                          setSelectedEmailHistory(null);
                          setActiveTab('smtp');
                        }}
                        className="mt-3 inline-flex items-center gap-1.5 px-3 py-1.5 bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold rounded-lg shadow-2xs transition-colors cursor-pointer"
                      >
                        <Settings size={13} />
                        <span>Go to SMTP Settings</span>
                      </button>
                    </div>
                  </div>

                  {/* 3. Execution Summary Grid */}
                  <div className="p-4 rounded-xl bg-white border border-slate-200 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 text-xs text-slate-600">
                    <div>
                      <span className="text-slate-400 font-medium block text-[11px]">Sent To:</span>
                      <span className="font-bold text-slate-800 break-all font-mono">
                        {selectedEmailHistory.to_emails || selectedEmailHistory.sent_to || 'None'}
                      </span>
                    </div>
                    <div>
                      <span className="text-slate-400 font-medium block text-[11px]">Cc:</span>
                      <span className="font-bold text-slate-800 break-all font-mono">
                        {selectedEmailHistory.cc_emails || selectedEmailHistory.sent_cc || 'None'}
                      </span>
                    </div>
                    <div>
                      <span className="text-slate-400 font-medium block text-[11px]">Report Period:</span>
                      <span className="font-bold text-slate-800">
                        {selectedEmailHistory.date_from} to {selectedEmailHistory.date_to}
                      </span>
                    </div>
                    <div>
                      <span className="text-slate-400 font-medium block text-[11px]">Schedule Cadence:</span>
                      <span className="font-bold text-slate-800">
                        {selectedEmailHistory.schedule_cadence || `Every ${selectedEmailHistory.schedule_day || 'Friday'}`}
                      </span>
                    </div>
                  </div>

                  {/* 4. Collapsible Technical Log (For IT / Admin only, collapsed by default) */}
                  <div className="pt-1">
                    <button
                      type="button"
                      onClick={() => setShowTechnicalLog(prev => !prev)}
                      className="text-xs font-bold text-slate-500 hover:text-slate-800 flex items-center gap-1.5 transition-colors cursor-pointer"
                    >
                      <Server size={13} className="text-slate-400" />
                      <span>{showTechnicalLog ? 'Hide Technical Server Log ▲' : 'View Technical Server Log (Raw Error) ▼'}</span>
                    </button>

                    {showTechnicalLog && (
                      <div className="mt-2.5 p-3.5 bg-slate-900 border border-slate-800 rounded-xl text-rose-300 font-mono text-[11px] leading-relaxed break-words select-all">
                        <p>{selectedEmailHistory.error_detail || 'No raw error details recorded.'}</p>
                        <button
                          type="button"
                          onClick={() => handleCopyText(selectedEmailHistory.error_detail, 'err-copy')}
                          className="mt-2.5 px-3 py-1 rounded-lg bg-white/10 hover:bg-white/20 text-white text-xs font-bold transition-all inline-flex items-center gap-1.5 cursor-pointer"
                        >
                          {copiedType === 'err-copy' ? <Check size={12} className="text-emerald-400" /> : <Copy size={12} />}
                          <span>{copiedType === 'err-copy' ? 'Copied' : 'Copy Log'}</span>
                        </button>
                      </div>
                    )}
                  </div>
                </div>
              );
            })() : (
              /* If SUCCESS or has email_content: Normal Preview */
              <>
                <div className="bg-slate-50 border-b border-slate-200 px-6 py-2.5 flex flex-wrap items-center justify-between gap-3 text-xs shrink-0">
                  <div className="flex items-center gap-4 text-slate-600">
                    <div>
                      <span className="text-slate-400 font-medium">Period: </span>
                      <span className="font-semibold text-slate-800">{selectedEmailHistory.date_from} to {selectedEmailHistory.date_to}</span>
                    </div>
                    <div>
                      <span className="text-slate-400 font-medium">Cadence: </span>
                      <span className="font-semibold text-slate-800">{selectedEmailHistory.schedule_cadence || `Every ${selectedEmailHistory.schedule_day || 'Friday'} at ${selectedEmailHistory.dispatch_time || '18:00'}`}</span>
                    </div>
                    <div>
                      <span className="text-slate-400 font-medium">Mode: </span>
                      <span className="font-semibold text-slate-800 uppercase text-[11px]">{selectedEmailHistory.execution_type || 'Manual'}</span>
                    </div>
                  </div>
                </div>

                <div className="flex-1 bg-slate-100 p-4 min-h-[420px] max-h-[70vh] overflow-hidden flex flex-col">
                  {selectedEmailHistory.email_content ? (
                    <div className="flex-1 bg-white rounded-xl shadow-xs border border-slate-200 overflow-hidden flex flex-col">
                      <iframe
                        title="Email Preview"
                        srcDoc={selectedEmailHistory.email_content}
                        className="w-full h-full border-none min-h-[400px]"
                        sandbox="allow-same-origin allow-popups"
                      />
                    </div>
                  ) : (
                    <div className="flex-1 bg-white rounded-xl shadow-xs border border-slate-200 p-8 flex flex-col items-center justify-center text-center">
                      <div className="w-12 h-12 rounded-2xl bg-slate-100 flex items-center justify-center mb-3 text-slate-400">
                        <Mail size={24} />
                      </div>
                      <h4 className="text-sm font-bold text-slate-800">HTML Body Not Cached</h4>
                      <p className="text-xs text-slate-500 max-w-md mt-1 leading-relaxed">
                        This execution was recorded prior to HTML body caching.
                      </p>
                      <div className="mt-4 p-4 rounded-xl bg-slate-50 border border-slate-200 text-left w-full max-w-lg text-xs space-y-1.5 font-mono text-slate-700">
                        <div><strong>Subject:</strong> {selectedEmailHistory.subject}</div>
                        <div><strong>Sent To:</strong> {selectedEmailHistory.sent_to}</div>
                        <div><strong>Status:</strong> {selectedEmailHistory.status}</div>
                        <div><strong>Window:</strong> {selectedEmailHistory.date_from} — {selectedEmailHistory.date_to}</div>
                      </div>
                    </div>
                  )}
                </div>
              </>
            )}
          </div>
        </div>
      )}
      {/* ── DISPATCHED EMAIL RECIPIENTS POPUP MODAL (CROPPED SCREENSHOT DESIGN: CENTER ALONE + TOP X CLOSE) ── */}
      {selectedRecipientsRecord && (() => {
        const toList = (selectedRecipientsRecord.to_emails || selectedRecipientsRecord.sent_to || '')
          .split(/[,;\n]+/)
          .map(e => e.trim().replace(/^['"]|['"]$/g, ''))
          .filter(Boolean);
        const ccList = (selectedRecipientsRecord.cc_emails || selectedRecipientsRecord.sent_cc || '')
          .split(/[,;\n]+/)
          .map(e => e.trim().replace(/^['"]|['"]$/g, ''))
          .filter(Boolean);

        return (
          <div
            className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4 sm:p-6 animate-in fade-in duration-150"
            onClick={() => setSelectedRecipientsRecord(null)}
          >
            <div
              className="w-full max-w-2xl max-h-[85vh] bg-white rounded-3xl shadow-2xl border border-slate-200/90 flex flex-col overflow-hidden relative animate-in zoom-in-95 duration-150"
              onClick={(e) => e.stopPropagation()}
            >
              {/* Top Right 'X' Close Button */}
              <button
                type="button"
                onClick={() => setSelectedRecipientsRecord(null)}
                className="absolute top-4 right-4 z-10 w-8 h-8 rounded-full bg-slate-100 hover:bg-slate-200 text-slate-500 hover:text-slate-900 flex items-center justify-center transition-colors cursor-pointer shadow-2xs"
                title="Close"
              >
                <X size={16} />
              </button>

              {/* Center Content Matching Cropped Screenshot */}
              <div className="flex-1 overflow-y-auto p-6 pt-5 space-y-6 bg-white">
                {/* TO RECIPIENTS SECTION */}
                <div>
                  <div className="flex items-center gap-2 mb-3">
                    <span className="w-2.5 h-2.5 rounded-full bg-slate-900 shrink-0" />
                    <h4 className="text-xs font-black uppercase tracking-wider text-slate-900">
                      TO RECIPIENTS
                    </h4>
                    <span className="px-2.5 py-0.5 rounded-full text-xs font-extrabold bg-slate-100 text-slate-800 border border-slate-200/80">
                      {toList.length}
                    </span>
                  </div>

                  {toList.length === 0 ? (
                    <div className="p-4 rounded-xl bg-slate-50 border border-dashed border-slate-200 text-center text-xs text-slate-400">
                      No To recipients configured.
                    </div>
                  ) : (
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      {toList.map((email, idx) => {
                        const initial = email.charAt(0).toUpperCase();
                        const isCopied = copiedType === `email-to-${idx}`;
                        return (
                          <div
                            key={`to-${idx}-${email}`}
                            className="flex items-center justify-between gap-3 p-3 rounded-2xl border border-slate-200/90 bg-white shadow-2xs hover:border-slate-300 hover:shadow-xs transition-all"
                          >
                            <div className="flex items-center gap-3 min-w-0">
                              <div className="w-8 h-8 rounded-xl bg-slate-950 text-white flex items-center justify-center text-xs font-bold shrink-0">
                                {initial}
                              </div>
                              <span className="text-xs font-bold text-slate-800 truncate" title={email}>
                                {email}
                              </span>
                            </div>
                            <button
                              type="button"
                              onClick={() => handleCopyText(email, `email-to-${idx}`)}
                              className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100 transition-colors shrink-0 cursor-pointer"
                              title="Copy email"
                            >
                              {isCopied ? <Check size={14} className="text-emerald-600" /> : <Copy size={14} className="text-slate-400" />}
                            </button>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>

                {/* CC RECIPIENTS SECTION */}
                {ccList.length > 0 && (
                  <div>
                    <div className="flex items-center gap-2 mb-3">
                      <span className="w-2.5 h-2.5 rounded-full bg-purple-600 shrink-0" />
                      <h4 className="text-xs font-black uppercase tracking-wider text-slate-900">
                        CC RECIPIENTS
                      </h4>
                      <span className="px-2.5 py-0.5 rounded-full text-xs font-extrabold bg-purple-50 text-purple-700 border border-purple-200/80">
                        {ccList.length}
                      </span>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      {ccList.map((email, idx) => {
                        const initial = email.charAt(0).toUpperCase();
                        const isCopied = copiedType === `email-cc-${idx}`;
                        return (
                          <div
                            key={`cc-${idx}-${email}`}
                            className="flex items-center justify-between gap-3 p-3 rounded-2xl border border-purple-100 bg-white shadow-2xs hover:border-purple-200 hover:shadow-xs transition-all"
                          >
                            <div className="flex items-center gap-3 min-w-0">
                              <div className="w-8 h-8 rounded-xl bg-purple-700 text-white flex items-center justify-center text-xs font-bold shrink-0">
                                {initial}
                              </div>
                              <span className="text-xs font-bold text-slate-800 truncate" title={email}>
                                {email}
                              </span>
                            </div>
                            <button
                              type="button"
                              onClick={() => handleCopyText(email, `email-cc-${idx}`)}
                              className="p-1.5 rounded-lg text-slate-400 hover:text-purple-700 hover:bg-purple-50 transition-colors shrink-0 cursor-pointer"
                              title="Copy email"
                            >
                              {isCopied ? <Check size={14} className="text-emerald-600" /> : <Copy size={14} className="text-slate-400" />}
                            </button>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                )}
              </div>
            </div>
          </div>
        );
      })()}
    </>
  );

  // ── FULL-PAGE TEMPLATE CONFIGURATION EDITOR (APPLICATION PAGE, NOT POPUP) ─
  if (isTemplateModalOpen && draftConfig) {
    const isStep1Filled = Boolean(draftConfig?.template_name?.trim());
    const isStep2Filled = (() => {
      const toList = (draftConfig?.to_emails || '').split(',').map(e => e.trim().replace(/[,;]/g, '')).filter(Boolean);
      const ccList = (draftConfig?.cc_emails || '').split(',').map(e => e.trim().replace(/[,;]/g, '')).filter(Boolean);
      if (toList.length === 0) return false;
      return toList.every(isValidEmail) && ccList.every(isValidEmail);
    })();
    const isStep3Filled = Boolean(draftConfig?.report_items && draftConfig.report_items.length > 0);

    const validateStep2Emails = () => {
      const toList = (draftConfig?.to_emails || '').split(',').map(e => e.trim().replace(/[,;]/g, '')).filter(Boolean);
      const ccList = (draftConfig?.cc_emails || '').split(',').map(e => e.trim().replace(/[,;]/g, '')).filter(Boolean);
      const invalidEmails = [];
      if (toList.length === 0) {
        invalidEmails.push('To: At least one recipient email address is required.');
      } else {
        toList.forEach(email => {
          if (!isValidEmail(email)) invalidEmails.push(`To: "${email}" is not a valid email address.`);
        });
      }
      ccList.forEach(email => {
        if (!isValidEmail(email)) invalidEmails.push(`Cc: "${email}" is not a valid email address.`);
      });
      if (invalidEmails.length > 0) {
        setNoticeModal({
          isOpen: true,
          type: 'error',
          title: 'Invalid Email Address',
          message: 'Cannot proceed to next step because invalid email address(es) were entered in To / Cc:',
          items: invalidEmails
        });
        return false;
      }
      return true;
    };

    return (
      <div className="flex-1 w-full bg-slate-50 flex flex-col font-sans text-sm h-full overflow-hidden">
        {/* Top Header Command Bar: Title + 1 --- 2 --- 3 Stepper + Cancel & Save Buttons */}
        <div className="bg-white border-b border-slate-200 px-6 py-3 flex flex-wrap items-center justify-between gap-4 shrink-0 shadow-xs sticky top-0 z-30">
          <div className="flex items-center gap-3">
            <button
              onClick={() => setIsTemplateModalOpen(false)}
              className="p-1.5 hover:bg-slate-100 rounded-lg text-slate-500 transition-colors cursor-pointer"
              title="Back to Templates"
            >
              <ArrowLeft size={18} />
            </button>
            <div className="flex items-center gap-2">
              <div className="w-8 h-8 rounded-lg bg-gradient-to-br from-indigo-500 to-purple-600 flex items-center justify-center text-white shadow-xs">
                <FileSpreadsheet size={16} />
              </div>
              <div>
                <h1 className="text-base font-bold text-slate-900 leading-tight">
                  {draftConfig.id ? 'Edit Weekly Template' : 'Configure Weekly Template'}
                </h1>
                <p className="text-[11px] text-slate-500 font-medium">Step {currentTemplateStep} of 3</p>
              </div>
            </div>
          </div>

          {/* Stepper: 1 --- 2 --- 3 (Touching 1, 2, or 3 jumps directly to that step) */}
          <div className="flex items-center bg-slate-100/90 p-1.5 rounded-2xl border border-slate-200 shadow-2xs">
            {/* Step 1 Pill */}
            <button
              type="button"
              onClick={() => setCurrentTemplateStep(1)}
              className={`flex items-center gap-2 px-3.5 py-1.5 rounded-xl text-xs font-bold transition-all cursor-pointer ${
                currentTemplateStep === 1
                  ? 'bg-gradient-to-r from-indigo-600 to-violet-600 text-white shadow-sm shadow-indigo-200'
                  : isStep1Filled
                    ? 'bg-white text-emerald-700 shadow-2xs hover:bg-slate-50'
                    : 'text-slate-600 hover:text-slate-900 hover:bg-white/60'
              }`}
              title="Step 1: General & Schedule"
            >
              <span className={`w-5 h-5 rounded-full flex items-center justify-center text-[10px] font-black ${
                currentTemplateStep === 1
                  ? 'bg-white/20 text-white'
                  : isStep1Filled
                    ? 'bg-emerald-100 text-emerald-700'
                    : 'bg-slate-200 text-slate-700'
              }`}>
                {currentTemplateStep === 1 ? '1' : isStep1Filled ? '✓' : '1'}
              </span>
              <span>Schedule</span>
            </button>

            {/* Connecting line 1 -> 2 */}
            <div className={`w-6 sm:w-8 h-0.5 mx-1 rounded-full transition-colors ${isStep1Filled ? 'bg-emerald-500' : (currentTemplateStep >= 2 ? 'bg-indigo-500' : 'bg-slate-300')}`} />

            {/* Step 2 Pill */}
            <button
              type="button"
              onClick={() => setCurrentTemplateStep(2)}
              className={`flex items-center gap-2 px-3.5 py-1.5 rounded-xl text-xs font-bold transition-all cursor-pointer ${
                currentTemplateStep === 2
                  ? 'bg-gradient-to-r from-indigo-600 to-violet-600 text-white shadow-sm shadow-indigo-200'
                  : isStep2Filled
                    ? 'bg-white text-emerald-700 shadow-2xs hover:bg-slate-50'
                    : 'text-slate-600 hover:text-slate-900 hover:bg-white/60'
              }`}
              title="Step 2: Email & Recipients"
            >
              <span className={`w-5 h-5 rounded-full flex items-center justify-center text-[10px] font-black ${
                currentTemplateStep === 2
                  ? 'bg-white/20 text-white'
                  : isStep2Filled
                    ? 'bg-emerald-100 text-emerald-700'
                    : 'bg-slate-200 text-slate-700'
              }`}>
                {currentTemplateStep === 2 ? '2' : isStep2Filled ? '✓' : '2'}
              </span>
              <span>Email Setup</span>
            </button>

            {/* Connecting line 2 -> 3 */}
            <div className={`w-6 sm:w-8 h-0.5 mx-1 rounded-full transition-colors ${isStep2Filled ? 'bg-emerald-500' : (currentTemplateStep >= 3 ? 'bg-indigo-500' : 'bg-slate-300')}`} />

            {/* Step 3 Pill */}
            <button
              type="button"
              onClick={() => {
                if (currentTemplateStep === 2 && !validateStep2Emails()) return;
                setCurrentTemplateStep(3);
              }}
              className={`flex items-center gap-2 px-3.5 py-1.5 rounded-xl text-xs font-bold transition-all cursor-pointer ${
                currentTemplateStep === 3
                  ? 'bg-gradient-to-r from-indigo-600 to-violet-600 text-white shadow-sm shadow-indigo-200'
                  : isStep3Filled
                    ? 'bg-white text-emerald-700 shadow-2xs hover:bg-slate-50'
                    : 'text-slate-600 hover:text-slate-900 hover:bg-white/60'
              }`}
              title="Step 3: Reports & Columns"
            >
              <span className={`w-5 h-5 rounded-full flex items-center justify-center text-[10px] font-black ${
                currentTemplateStep === 3
                  ? 'bg-white/20 text-white'
                  : isStep3Filled
                    ? 'bg-emerald-100 text-emerald-700'
                    : 'bg-slate-200 text-slate-700'
              }`}>
                {currentTemplateStep === 3 ? '3' : isStep3Filled ? '✓' : '3'}
              </span>
              <span>Reports</span>
            </button>
          </div>

          {/* Action Buttons: Cancel and Save (Always visible near the stepper) */}
          <div className="flex items-center gap-2.5">
            <button
              type="button"
              onClick={() => setIsTemplateModalOpen(false)}
              className="px-4 py-2 bg-white border border-slate-300 hover:bg-slate-100 text-slate-700 font-bold rounded-xl text-xs transition-colors cursor-pointer shadow-2xs"
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={handleSaveTemplate}
              disabled={saving}
              className="flex items-center gap-1.5 px-5 py-2 bg-slate-900 hover:bg-slate-800 text-white font-bold rounded-xl text-xs shadow-sm transition-all cursor-pointer disabled:opacity-50"
            >
              <Save size={14} />
              <span>{saving ? 'Saving...' : 'Save Template'}</span>
            </button>
          </div>
        </div>

        {/* Scrollable Form Body */}
        <div className="flex-1 overflow-y-auto p-6 min-h-0">

          {/* ══════════════════════════════════════════════════════════════════════
              STEP 1: GENERAL & SCHEDULE (UNIFIED CURVED OVERALL BOX)
          ══════════════════════════════════════════════════════════════════════ */}
          {currentTemplateStep === 1 && (
            <div className="max-w-3xl mx-auto w-full py-4 animate-in fade-in duration-200">
              {/* Overall Curved Box matching Modal Curved Architecture */}
              <div className="bg-white rounded-3xl border border-slate-200/90 shadow-md p-6 sm:p-8 space-y-6">
                {/* 1. Template Title Card Section */}
                <div className="space-y-2">
                  <label className="block text-xs font-bold text-slate-800">
                    Template Title <span className="text-rose-500">*</span>
                  </label>
                  <input
                    type="text"
                    maxLength={50}
                    value={draftConfig.template_name || ''}
                    onChange={e => setDraftConfig(prev => ({ ...prev, template_name: e.target.value }))}
                    placeholder="e.g. Weekly Operations Digest"
                    className="w-full bg-slate-50 border border-slate-200 rounded-xl px-4 py-2.5 text-xs font-semibold text-slate-800 focus:bg-white focus:border-indigo-500 focus:ring-2 focus:ring-indigo-100 outline-none transition-all"
                  />
                  <p className="text-[11px] text-slate-400">Give your template a descriptive name to identify it in execution logs and emails.</p>
                </div>

                {/* 2. Schedule Section */}
                <div className="pt-4 border-t border-slate-100 space-y-4">
                  <div className="flex items-center justify-between pb-2">
                    <div className="flex items-center gap-2">
                      <Clock size={16} className="text-indigo-600" />
                      <span className="text-xs font-bold uppercase tracking-wider text-slate-800">
                        Weekly 7-Day Rolling Schedule
                      </span>
                    </div>
                    <span className="px-2.5 py-0.5 bg-emerald-50 text-emerald-700 border border-emerald-200 rounded-full text-[10px] font-bold">
                      Auto Weekly Trigger
                    </span>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div>
                      <InFlowDropdown
                        label="Schedule Day"
                        value={draftConfig.schedule_day || 'Friday'}
                        options={daysOfWeek.map(d => ({ value: d, label: `Every ${d} ${d === 'Friday' ? '(Default)' : ''}` }))}
                        onChange={val => setDraftConfig(prev => ({ ...prev, schedule_day: val }))}
                      />
                    </div>

                    <div>
                      <label className="block text-xs font-bold text-slate-700 mb-1.5">Dispatch Time</label>
                      <input
                        type="time"
                        value={draftConfig.dispatch_time || '18:00'}
                        onChange={e => setDraftConfig(prev => ({ ...prev, dispatch_time: e.target.value }))}
                        className="w-full bg-slate-50 border border-slate-200 rounded-xl px-4 py-2.5 text-xs font-bold text-slate-800 focus:bg-white focus:border-indigo-500 focus:ring-2 focus:ring-indigo-100 outline-none transition-all"
                      />
                    </div>
                  </div>

                  {/* 7-Day Rolling Data Window */}
                  <div className="p-3.5 bg-gradient-to-r from-slate-50 to-indigo-50/30 rounded-xl border border-indigo-100/60 flex items-center justify-between">
                    <div className="flex items-center gap-2">
                      <CalendarRange size={16} className="text-indigo-600 shrink-0" />
                      <span className="text-xs font-semibold text-slate-700">7-Day Rolling Data Window:</span>
                    </div>
                    <span className="font-mono text-xs font-bold text-indigo-900 bg-white px-2.5 py-1 rounded-lg border border-indigo-200 shadow-2xs">
                      {rollingDateRange.label} (IST)
                    </span>
                  </div>
                </div>

                {/* Bottom Step Navigation Bar INSIDE the overall box */}
                <div className="pt-4 border-t border-slate-100 flex items-center justify-end">
                  <button
                    type="button"
                    onClick={() => setCurrentTemplateStep(2)}
                    className="flex items-center gap-2 px-6 py-2.5 bg-gradient-to-r from-indigo-600 to-violet-600 hover:from-indigo-700 hover:to-violet-700 text-white font-bold rounded-xl text-xs shadow-md shadow-indigo-200 transition-all cursor-pointer"
                  >
                    <span>Next: Email Setup</span>
                    <ArrowRight size={14} />
                  </button>
                </div>
              </div>
            </div>
          )}

          {/* ══════════════════════════════════════════════════════════════════════
              STEP 2: EMAIL SETUP (OVERALL CURVED BOX WITH HEADING & EMBEDDED BUTTONS)
          ══════════════════════════════════════════════════════════════════════ */}
          {currentTemplateStep === 2 && (
            <div className="max-w-4xl mx-auto w-full py-2 animate-in fade-in duration-200">
              {/* Overall Curved Box */}
              <div className="bg-white rounded-3xl border border-slate-200/90 shadow-md p-6 sm:p-7 space-y-4">
                
                {/* Heading at the top */}
                <div className="flex items-center justify-between pb-3 border-b border-slate-100">
                  <div className="flex items-center gap-2.5">
                    <div className="w-8 h-8 rounded-xl bg-violet-50 text-violet-600 flex items-center justify-center font-bold">
                      <Mail size={16} />
                    </div>
                    <div>
                      <h2 className="text-sm font-bold text-slate-800 uppercase tracking-wider">Email Template</h2>
                      <p className="text-[11px] text-slate-400">Configure email recipient routing, body message, and signature logo.</p>
                    </div>
                  </div>
                </div>

                <ZohoMailComposer
                  draftConfig={draftConfig}
                  setDraftConfig={setDraftConfig}
                  fromDisplay={
                    savedConfig?.smtp_from
                      ? (user?.name ? `${user.name} <${savedConfig.smtp_from}>` : savedConfig.smtp_from)
                      : (user?.email ? `${user.name || 'Preethi JB'} <${user.email}>` : 'Preethi JB <preethi.jb@kodivian.com>')
                  }
                />

                {/* Bottom Step Navigation Bar INSIDE the overall box */}
                <div className="pt-3 border-t border-slate-100 flex items-center justify-between">
                  <button
                    type="button"
                    onClick={() => setCurrentTemplateStep(1)}
                    className="flex items-center gap-2 px-5 py-2.5 bg-white border border-slate-300 hover:bg-slate-100 text-slate-700 font-bold rounded-xl text-xs transition-colors cursor-pointer shadow-2xs"
                  >
                    <ArrowLeft size={14} />
                    <span>Back to Schedule</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      if (!validateStep2Emails()) return;
                      setCurrentTemplateStep(3);
                    }}
                    className="flex items-center gap-2 px-6 py-2.5 bg-gradient-to-r from-indigo-600 to-violet-600 hover:from-indigo-700 hover:to-violet-700 text-white font-bold rounded-xl text-xs shadow-md shadow-indigo-200 transition-all cursor-pointer"
                  >
                    <span>Next: Reports & Columns</span>
                    <ArrowRight size={14} />
                  </button>
                </div>
              </div>
            </div>
          )}

          {/* ══════════════════════════════════════════════════════════════════════
              STEP 3: REPORTS & COLUMNS (TWO-COLUMN SPLIT WITH COLLAPSIBLE CARDS)
          ══════════════════════════════════════════════════════════════════════ */}
          {currentTemplateStep === 3 && (
            <div className="max-w-7xl mx-auto w-full space-y-4 py-2 animate-in fade-in duration-200">
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
                
                {/* ── LEFT SIDE: Add Report Catalog Overall Curved Box ── */}
                <div 
                  onDragOver={(e) => {
                    e.preventDefault();
                    if (draggingWorksheetIndex !== null) {
                      e.dataTransfer.dropEffect = 'move';
                      setIsCatalogPaneDropTarget(true);
                    }
                  }}
                  onDragLeave={() => setIsCatalogPaneDropTarget(false)}
                  onDrop={(e) => {
                    e.preventDefault();
                    e.stopPropagation();
                    setIsCatalogPaneDropTarget(false);
                    try {
                      const raw = e.dataTransfer.getData('application/json');
                      if (raw) {
                        const data = JSON.parse(raw);
                        if (data?.type === 'REORDER_WORKSHEET' && typeof data.index === 'number') {
                          handleRemoveReportFromDraft(data.index);
                        }
                      }
                    } catch (err) {}
                  }}
                  className={`lg:col-span-5 xl:col-span-4 bg-white rounded-3xl border border-slate-200/90 shadow-md p-5 flex flex-col h-[calc(100vh-230px)] min-h-[540px] overflow-hidden transition-all relative ${
                    isCatalogPaneDropTarget ? 'border-2 border-dashed border-rose-400 bg-rose-50/20 ring-2 ring-rose-200' : ''
                  }`}
                >
                  {/* Drop hint overlay when dragging a report to unbundle */}
                  {isCatalogPaneDropTarget && (
                    <div className="absolute inset-0 z-20 bg-rose-50/90 backdrop-blur-2xs rounded-3xl flex flex-col items-center justify-center p-6 text-center border-2 border-dashed border-rose-400 pointer-events-none animate-in fade-in duration-100">
                      <div className="w-10 h-10 rounded-full bg-rose-100 text-rose-600 flex items-center justify-center mb-2 shadow-xs">
                        <Trash2 size={20} />
                      </div>
                      <p className="text-xs font-bold text-rose-800">Drop here to remove from bundle</p>
                      <p className="text-[11px] text-rose-500 mt-0.5">Returns report to available catalog</p>
                    </div>
                  )}

                  {/* Header */}
                  <div className="pb-3 border-b border-slate-100 flex items-center justify-between shrink-0">
                    <div className="flex items-center gap-2.5">
                      <div className="w-8 h-8 rounded-xl bg-emerald-50 text-emerald-600 flex items-center justify-center shadow-2xs">
                        <FileSpreadsheet size={16} />
                      </div>
                      <div>
                        <h3 className="text-xs font-bold text-slate-800 uppercase tracking-wider">
                          Add Report
                        </h3>
                        <p className="text-[11px] text-slate-400">Available reports catalog</p>
                      </div>
                    </div>
                    <span className="px-2.5 py-0.5 bg-blue-50 text-blue-700 border border-blue-200 rounded-full text-xs font-bold">
                      {draftConfig.report_items?.length || 0} Bundled
                    </span>
                  </div>

                  {/* Search Bar */}
                  <div className="my-3 relative shrink-0">
                    <Search size={14} className="absolute left-3 top-2.5 text-slate-400" />
                    <input
                      type="text"
                      value={reportSearchQuery}
                      onChange={e => setReportSearchQuery(e.target.value)}
                      placeholder="Filter available reports..."
                      className="w-full pl-8 pr-3 py-1.5 bg-slate-50 border border-slate-200 rounded-xl text-xs text-slate-800 placeholder-slate-400 focus:bg-white focus:border-blue-500 outline-none transition-all"
                    />
                    {reportSearchQuery && (
                      <button
                        onClick={() => setReportSearchQuery('')}
                        className="absolute right-2.5 top-2 text-slate-400 hover:text-slate-600 cursor-pointer"
                      >
                        <X size={12} />
                      </button>
                    )}
                  </div>

                  {/* Category Filter Pills (Blue when selected, grey other times) */}
                  <div className="flex items-center gap-1.5 overflow-x-auto pb-2 scrollbar-none text-[11px] shrink-0">
                    {['All', 'SAP Reports', 'Audit Logs', 'System Reports'].map(cat => {
                      const isSelected = reportCategoryFilter === cat;
                      return (
                        <button
                          key={cat}
                          type="button"
                          onClick={() => setReportCategoryFilter(cat)}
                          className={`px-3 py-1 rounded-lg font-bold shrink-0 transition-all cursor-pointer text-xs ${
                            isSelected
                              ? 'bg-blue-600 text-white shadow-xs border border-blue-600'
                              : 'bg-slate-100 text-slate-600 hover:bg-slate-200 hover:text-slate-900 border border-slate-200/80'
                          }`}
                        >
                          {cat}
                        </button>
                      );
                    })}
                  </div>

                  {/* Available Reports Scrollable List (Draggable cards + grey/blue Add button) */}
                  <div className="flex-1 overflow-y-auto divide-y divide-slate-100 pr-1 space-y-1">
                    {filteredCatalogReports.length === 0 ? (
                      <div className="p-8 text-center text-slate-400 text-xs">
                        No reports matching "{reportSearchQuery}"
                      </div>
                    ) : (
                      filteredCatalogReports.map(report => {
                        const addedSheets = (draftConfig.report_items || [])
                          .map((it, idx) => (it.report_key === report.id || it.report_name === report.title ? idx + 1 : null))
                          .filter(Boolean);
                        const isAdded = addedSheets.length > 0;

                        return (
                          <div
                            key={report.id}
                            draggable={true}
                            onDragStart={(e) => {
                              e.dataTransfer.setData('application/json', JSON.stringify({ type: 'CATALOG_REPORT', reportId: report.id }));
                              setDraggedCatalogId(report.id);
                            }}
                            onDragEnd={() => setDraggedCatalogId(null)}
                            className={`py-2 px-2 rounded-xl border border-transparent hover:border-slate-200 hover:bg-slate-50 flex items-center justify-between gap-2 transition-all group cursor-grab active:cursor-grabbing select-none ${
                              draggedCatalogId === report.id ? 'opacity-40 ring-2 ring-blue-400 bg-blue-50/50' : ''
                            }`}
                            title="Drag and drop onto Selected Reports or click '+ Add'"
                          >
                            <div className="flex items-center gap-2 min-w-0 flex-1">
                              <GripVertical
                                size={14}
                                className="text-slate-300 group-hover:text-blue-500 transition-colors shrink-0"
                              />
                              <div className="min-w-0 flex-1">
                                <span className="text-xs font-bold text-slate-800 truncate block group-hover:text-blue-600 transition-colors">
                                  {report.title}
                                </span>
                                <div className="flex items-center gap-2 mt-0.5 text-[10px] text-slate-400 font-medium">
                                  <span className="px-1.5 py-0.2 bg-slate-100 rounded text-slate-600 font-semibold">{report.category}</span>
                                  <span>{report.defaultColumns?.length || 0} cols</span>
                                  {isAdded && (
                                    <span className="text-emerald-600 font-bold">
                                      • Report {addedSheets.join(', ')}
                                    </span>
                                  )}
                                </div>
                              </div>
                            </div>

                            {/* + Add Button: Grey normally, Blue on touch/hover, never black */}
                            <button
                              type="button"
                              onClick={() => handleAddReportToDraft(report.id)}
                              className={`px-3 py-1.5 rounded-lg text-xs font-bold shrink-0 flex items-center gap-1 transition-all cursor-pointer ${
                                isAdded
                                  ? 'bg-emerald-50 text-emerald-700 hover:bg-blue-600 hover:text-white border border-emerald-300 hover:border-blue-600 shadow-2xs'
                                  : 'bg-slate-100 text-slate-700 border border-slate-300/80 hover:bg-blue-600 hover:text-white hover:border-blue-600 active:bg-blue-700 shadow-2xs'
                              }`}
                              title={isAdded ? `Already added as Report ${addedSheets.join(', ')}. Click to add another.` : 'Add to Reports'}
                            >
                              <Plus size={13} className="shrink-0" />
                              <span>Add</span>
                            </button>
                          </div>
                        );
                      })
                    )}
                  </div>
                </div>

                {/* ── RIGHT SIDE: Selected Reports Overall Curved Box ── */}
                <div 
                  onDragOver={(e) => {
                    e.preventDefault();
                    if (draggedCatalogId) {
                      e.dataTransfer.dropEffect = 'copy';
                      setIsCatalogDropping(true);
                    }
                  }}
                  onDragLeave={() => setIsCatalogDropping(false)}
                  onDrop={(e) => {
                    e.preventDefault();
                    e.stopPropagation();
                    setIsCatalogDropping(false);
                    try {
                      const raw = e.dataTransfer.getData('application/json');
                      if (raw) {
                        const data = JSON.parse(raw);
                        if (data?.type === 'CATALOG_REPORT' && data.reportId) {
                          handleAddReportToDraft(data.reportId);
                        }
                      }
                    } catch (err) {}
                  }}
                  className={`lg:col-span-7 xl:col-span-8 bg-white rounded-3xl border border-slate-200/90 shadow-md flex flex-col h-[calc(100vh-230px)] min-h-[540px] overflow-hidden transition-all relative ${
                    isCatalogDropping ? 'ring-2 ring-blue-500 ring-dashed bg-blue-50/20' : ''
                  }`}
                >
                  {/* Top Header Bar: Fixed / Non-Moving ("as oper repoort not movable") */}
                  <div className="flex items-center justify-between px-6 py-3.5 border-b border-slate-100 bg-white shrink-0">
                    <div className="flex items-center gap-2.5">
                      <div className="w-8 h-8 rounded-xl bg-blue-50 text-blue-600 flex items-center justify-center shadow-2xs">
                        <Layers size={16} />
                      </div>
                      <div>
                        <h3 className="text-xs font-bold uppercase tracking-wider text-slate-800">
                          Selected Reports ({draftConfig.report_items?.length || 0})
                        </h3>
                        <p className="text-[11px] text-slate-400">Reports bundled in weekly export workbook</p>
                      </div>
                    </div>
                    {draftConfig.report_items?.length > 1 && (
                      <span className="text-[11px] text-slate-400 font-medium">
                        Drag handle ⠿ on left to reorder
                      </span>
                    )}
                  </div>

                  {/* Bundled Report Cards Scrollable Area: Scrollable alone inside the box ("right side alone overall box scrobel neded") */}
                  <div className="flex-1 overflow-y-auto p-5 space-y-4">
                    {(!draftConfig.report_items || draftConfig.report_items.length === 0) ? (
                      <div 
                        onDragOver={(e) => {
                          e.preventDefault();
                          if (draggedCatalogId) {
                            e.dataTransfer.dropEffect = 'copy';
                            setIsCatalogDropping(true);
                          }
                        }}
                        onDrop={(e) => {
                          e.preventDefault();
                          e.stopPropagation();
                          setIsCatalogDropping(false);
                          try {
                            const raw = e.dataTransfer.getData('application/json');
                            if (raw) {
                              const data = JSON.parse(raw);
                              if (data?.type === 'CATALOG_REPORT' && data.reportId) {
                                handleAddReportToDraft(data.reportId);
                              }
                            }
                          } catch (err) {}
                        }}
                        className={`p-12 text-center bg-slate-50/50 rounded-2xl border-2 border-dashed transition-all text-slate-400 space-y-2 ${
                          isCatalogDropping ? 'border-blue-500 bg-blue-50/40 text-blue-600' : 'border-slate-200'
                        }`}
                      >
                        <Layers size={36} className={`mx-auto ${isCatalogDropping ? 'text-blue-500 animate-bounce' : 'text-slate-300'}`} />
                        <p className="text-sm font-bold text-slate-700">
                          {isCatalogDropping ? 'Drop here to add report!' : 'No reports added yet'}
                        </p>
                        <p className="text-xs text-slate-400 max-w-sm mx-auto">
                          Please browse the catalog on the left and click <strong>"+ Add"</strong> or <strong>drag & drop</strong> reports here to bundle them into this weekly digest.
                        </p>
                      </div>
                    ) : (
                      draftConfig.report_items.map((item, idx) => {
                        const registry = reportRegistry.length > 0 ? reportRegistry : DEFAULT_REPORT_REGISTRY;
                        const reg = registry.find(r => r.id === item.report_key || r.title === item.report_name);
                        const enabledCols = Array.isArray(item.enabled_columns) ? item.enabled_columns : [];
                        const allCols = reg?.defaultColumns || [];
                        const isOpen = Boolean(openWorksheets[idx]);

                        return (
                          <div
                            key={idx}
                            onDragOver={(e) => {
                              e.preventDefault();
                              if (draggingWorksheetIndex !== null && draggingWorksheetIndex !== idx) {
                                setDragOverWorksheetIndex(idx);
                              }
                            }}
                            onDragLeave={() => {
                              if (dragOverWorksheetIndex === idx) setDragOverWorksheetIndex(null);
                            }}
                            onDrop={(e) => {
                              e.preventDefault();
                              e.stopPropagation();
                              try {
                                const raw = e.dataTransfer.getData('application/json');
                                if (raw) {
                                  const data = JSON.parse(raw);
                                  if (data?.type === 'REORDER_WORKSHEET' && typeof data.index === 'number') {
                                    handleMoveReportItem(data.index, idx);
                                  } else if (data?.type === 'CATALOG_REPORT' && data.reportId) {
                                    handleAddReportToDraft(data.reportId);
                                  }
                                }
                              } catch (err) {}
                              setDraggingWorksheetIndex(null);
                              setDragOverWorksheetIndex(null);
                            }}
                            className={`bg-white border rounded-2xl shadow-xs overflow-hidden transition-all ${
                              dragOverWorksheetIndex === idx ? 'border-t-4 border-blue-500 shadow-md scale-[1.01]' : 'border-slate-200'
                            } ${draggingWorksheetIndex === idx ? 'opacity-40' : ''}`}
                          >
                            {/* Card Top Bar with Drag Handle + > Arrow to close or open */}
                            <div className="p-4 flex items-center justify-between gap-3 bg-slate-50/70 border-b border-slate-100">
                              <div className="flex items-center gap-2.5 min-w-0">
                                {/* Left-side Drag Handle */}
                                <div
                                  draggable={true}
                                  onDragStart={(e) => {
                                    e.stopPropagation();
                                    e.dataTransfer.setData('application/json', JSON.stringify({ type: 'REORDER_WORKSHEET', index: idx }));
                                    setDraggingWorksheetIndex(idx);
                                  }}
                                  onDragEnd={() => {
                                    setDraggingWorksheetIndex(null);
                                    setDragOverWorksheetIndex(null);
                                  }}
                                  className="p-1 text-slate-400 hover:text-blue-600 cursor-grab active:cursor-grabbing rounded transition-colors"
                                  title="Drag to reorder report or drop onto left catalog to remove"
                                >
                                  <GripVertical size={16} />
                                </div>

                                {/* Top > Toggle button */}
                                <button
                                  type="button"
                                  onClick={() => toggleWorksheetOpen(idx)}
                                  className="p-1 hover:bg-slate-200/80 rounded-lg text-slate-600 hover:text-slate-900 transition-colors cursor-pointer"
                                  title={isOpen ? 'Click to close / collapse' : 'Click to open / expand'}
                                >
                                  <ChevronRight
                                    size={18}
                                    className={`transition-transform duration-200 text-slate-700 ${isOpen ? 'rotate-90' : ''}`}
                                  />
                                </button>

                                {/* Number Badge (Blue) */}
                                <span className="w-6 h-6 rounded-full bg-blue-600 text-white font-black text-xs flex items-center justify-center shrink-0 shadow-2xs">
                                  {idx + 1}
                                </span>

                                {/* Title & Subtitle */}
                                <div className="min-w-0 cursor-pointer" onClick={() => toggleWorksheetOpen(idx)}>
                                  <h4 className="font-bold text-slate-900 text-sm truncate flex items-center gap-2">
                                    <span>{item.report_name}</span>
                                    {!isOpen && (
                                      <span className="text-[11px] font-normal text-slate-500">
                                        • {item.cabinet_name || 'All Cabinets'} ({enabledCols.length}/{allCols.length} cols)
                                      </span>
                                    )}
                                  </h4>
                                  <p className="text-[11px] text-slate-400 mt-0.5">
                                    Report {idx + 1} in exported Excel workbook
                                  </p>
                                </div>
                              </div>

                              <div className="flex items-center gap-2 shrink-0">
                                <button
                                  type="button"
                                  onClick={() => handleRemoveReportFromDraft(idx)}
                                  className="p-1.5 hover:bg-rose-50 text-rose-500 hover:text-rose-700 rounded-lg transition-colors cursor-pointer border border-transparent hover:border-rose-200"
                                  title="Remove Report"
                                >
                                  <Trash2 size={15} />
                                </button>
                              </div>
                            </div>

                            {/* Card Body (Visible when open) */}
                            {isOpen && (
                              <div className="p-5 space-y-4 bg-white animate-in fade-in duration-150">
                                {/* Cabinet Selector (In-Flow: Expands inline so content below moves down) */}
                                <InFlowDropdown
                                  label="Cabinet:"
                                  value={item.cabinet_name || 'All Cabinets'}
                                  options={[
                                    { value: 'All Cabinets', label: 'All Cabinets' },
                                    ...availableCabinets.map(c => ({ value: c, label: c }))
                                  ]}
                                  onChange={val => handleCabinetChangeInDraft(idx, val)}
                                  className="w-full sm:w-72"
                                />

                                {/* Columns to include in Excel */}
                                <div>
                                  <div className="flex items-center justify-between mb-2 text-xs">
                                    <span className="text-slate-700 font-bold flex items-center gap-1.5">
                                      <span>Columns to include in Excel:</span>
                                      <span className="text-[11px] font-normal text-slate-400">
                                        ({enabledCols.length} of {allCols.length} selected)
                                      </span>
                                    </span>
                                    <div className="flex items-center gap-2 text-[11px]">
                                      <button
                                        type="button"
                                        onClick={() => handleToggleAllColumnsInDraft(idx, true)}
                                        className="text-indigo-600 font-bold hover:underline cursor-pointer"
                                      >
                                        Select All
                                      </button>
                                      <span className="text-slate-300">|</span>
                                      <button
                                        type="button"
                                        onClick={() => handleToggleAllColumnsInDraft(idx, false)}
                                        className="text-slate-500 font-bold hover:underline cursor-pointer"
                                      >
                                        Clear
                                      </button>
                                    </div>
                                  </div>

                                  {/* Columns Checkbox Grid */}
                                  <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-2">
                                    {allCols.map(col => {
                                      const isChecked = enabledCols.includes(col);
                                      return (
                                        <label
                                          key={col}
                                          className={`flex items-center gap-2 px-2.5 py-1.5 rounded-xl border text-xs cursor-pointer select-none transition-all ${
                                            isChecked 
                                              ? 'bg-indigo-50/60 border-indigo-200 text-indigo-950 font-semibold shadow-2xs' 
                                              : 'bg-slate-50 border-slate-200 text-slate-400 hover:bg-slate-100/70'
                                          }`}
                                        >
                                          <input
                                            type="checkbox"
                                            checked={isChecked}
                                            onChange={() => handleToggleColumnInDraft(idx, col)}
                                            className="rounded border-slate-300 text-indigo-600 focus:ring-indigo-500 h-3.5 w-3.5"
                                          />
                                          <span className="truncate" title={col}>{col}</span>
                                        </label>
                                      );
                                    })}
                                  </div>
                                </div>
                              </div>
                            )}
                          </div>
                        );
                      })
                    )}
                  </div>

                  {/* Fixed Bottom Step Navigation Bar INSIDE the overall box */}
                  <div className="px-6 py-3.5 bg-slate-50/90 border-t border-slate-100 flex items-center justify-between shrink-0">
                    <button
                      type="button"
                      onClick={() => setCurrentTemplateStep(2)}
                      className="flex items-center gap-2 px-5 py-2.5 bg-white border border-slate-300 hover:bg-slate-100 text-slate-700 font-bold rounded-xl text-xs transition-colors cursor-pointer shadow-2xs"
                    >
                      <ArrowLeft size={14} />
                      <span>Back to Email Setup</span>
                    </button>

                    <button
                      type="button"
                      onClick={handleSaveTemplate}
                      disabled={saving}
                      className="flex items-center gap-1.5 px-6 py-2.5 bg-slate-900 hover:bg-slate-800 text-white font-bold rounded-xl text-xs shadow-md shadow-slate-300 transition-all cursor-pointer disabled:opacity-50"
                    >
                      <Save size={14} />
                      <span>{saving ? 'Saving...' : 'Save Template'}</span>
                    </button>
                  </div>
                </div>

              </div>
            </div>
          )}

        </div>

        {/* Dark Modals Overlay */}
        {renderDarkModals()}
      </div>
    );
  }

  return (
    <div className="flex-1 w-full bg-slate-50 flex flex-col font-sans text-sm h-full overflow-hidden">

      {/* ── Fixed Top Header Command Bar (Matching Email Processor Image 1) ── */}
      <div className="bg-white border-b border-slate-200 px-6 py-4 flex flex-wrap items-center justify-between gap-4 shrink-0 shadow-xs relative z-30">
        <div className="flex items-center gap-3.5">
          <button
            onClick={() => navigate('/reports')}
            className="p-2 hover:bg-slate-100 rounded-xl text-slate-500 hover:text-slate-900 transition-colors cursor-pointer"
            title="Back to Reports Hub"
          >
            <ArrowLeft size={18} />
          </button>
          <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-blue-50 to-indigo-100 border border-blue-200 flex items-center justify-center text-blue-600 shadow-2xs">
            <CalendarRange size={20} className="text-blue-600" />
          </div>
          <div className="w-px h-8 bg-slate-200 hidden md:block"></div>
          <div>
            <h1 className="text-xl font-black text-slate-900">Weekly Report</h1>
            <p className="text-sm text-slate-500 mt-1">Automate and dispatch weekly operational digests with custom email templates.</p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-3 flex-shrink-0">
          {/* Segmented Pill Tabs Switcher matching Email Processor Provider pills */}
          <div className="flex items-center bg-slate-100 p-1 rounded-xl h-10 border border-slate-200/80 shadow-2xs">
            <button
              type="button"
              onClick={() => setActiveTab('overview')}
              className={`px-3.5 h-8 text-xs font-bold rounded-lg transition-all flex items-center gap-1.5 cursor-pointer ${
                activeTab === 'overview'
                  ? 'bg-white shadow-xs text-primary-800 font-extrabold'
                  : 'text-slate-500 hover:text-slate-800'
              }`}
            >
              <span>Templates</span>
            </button>

            <button
              type="button"
              onClick={() => setActiveTab('smtp')}
              className={`px-3.5 h-8 text-xs font-bold rounded-lg transition-all flex items-center gap-1.5 cursor-pointer ${
                activeTab === 'smtp'
                  ? 'bg-white shadow-xs text-primary-800 font-extrabold'
                  : 'text-slate-500 hover:text-slate-800'
              }`}
            >
              <span>SMTP Settings</span>
              {savedConfig?.is_verified && (
                <span className="w-2 h-2 rounded-full bg-emerald-500 shadow-xs" title="Connected" />
              )}
            </button>

            <button
              type="button"
              onClick={() => { setActiveTab('history'); loadHistory(); }}
              className={`px-3.5 h-8 text-xs font-bold rounded-lg transition-all flex items-center gap-1.5 cursor-pointer ${
                activeTab === 'history'
                  ? 'bg-white shadow-xs text-primary-800 font-extrabold'
                  : 'text-slate-500 hover:text-slate-800'
              }`}
            >
              <span>Execution History</span>
            </button>
          </div>


          {/* Primary Action Button matching Email Processor */}
          {activeTab === 'overview' && (
            <button
              type="button"
              onClick={handleAddNewTemplate}
              className="flex items-center gap-1.5 px-5 h-10 bg-primary-800 hover:bg-primary-900 text-white font-bold rounded-xl text-sm shadow-sm transition-all cursor-pointer flex-shrink-0"
            >
              <Plus size={16} />
              <span>Add Template</span>
            </button>
          )}

          {activeTab === 'history' && (
            <button
              type="button"
              onClick={handleExportHistory}
              disabled={!historyList || historyList.length === 0}
              className="flex items-center gap-2 px-4 py-2 bg-blue-600 hover:bg-blue-700 active:bg-blue-800 text-white font-medium rounded-lg text-xs shadow-sm transition-colors cursor-pointer disabled:opacity-50 flex-shrink-0"
              title="Export all execution history records to Excel"
            >
              <Download size={16} />
              <span>Export History</span>
            </button>
          )}
        </div>
      </div>

      {/* ── TAB 1: OVERVIEW & TEMPLATES HUB (Matching Email Processor Typography & Sizing) ── */}
      {activeTab === 'overview' && (
        <div className="flex-1 flex flex-col bg-white px-3 sm:px-4 overflow-hidden min-h-0">
          <div className="flex-1 overflow-auto border-x border-slate-200">
            <table className="w-full text-left border-collapse min-w-[1050px]">
              <thead className="bg-slate-50 sticky top-0 z-10 border-b border-slate-200">
                <tr>
                  <th className="px-4 py-1.5 text-[11px] font-bold text-slate-500 uppercase tracking-wider min-w-[220px]">Template Name</th>
                  <th className="px-4 py-1.5 text-[11px] font-bold text-slate-500 uppercase tracking-wider w-[320px] min-w-[280px] max-w-[340px]">Reports Included</th>
                  <th className="px-4 py-1.5 text-[11px] font-bold text-slate-500 uppercase tracking-wider min-w-[180px]">Schedule Cadence</th>
                  <th className="px-4 py-1.5 text-[11px] font-bold text-slate-500 uppercase tracking-wider min-w-[190px]">Date Range</th>
                  <th className="px-4 py-1.5 text-[11px] font-bold text-slate-500 uppercase tracking-wider text-center min-w-[130px]">Status</th>
                  <th className="px-4 py-1.5 text-[11px] font-bold text-slate-500 uppercase tracking-wider text-right min-w-[170px]">Actions</th>
                </tr>
                {showFilterRow && (
                  <tr className="bg-white border-b border-slate-200 animate-in fade-in duration-100">
                    <td className="px-3 py-1.5">
                      <div className="relative">
                        <Search size={13} className={`absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none transition-colors ${templateFilterName.trim() ? 'text-primary-600' : 'text-slate-400'}`} />
                        <input
                          type="text"
                          value={templateFilterName}
                          onChange={e => { setTemplateFilterName(e.target.value); setTemplatePage(1); }}
                          placeholder="Filter template..."
                          className={`w-full text-xs pl-7 pr-2.5 py-1 h-[30px] rounded-lg border transition-all outline-none font-medium shadow-2xs ${
                            templateFilterName.trim()
                              ? 'bg-primary-50/70 border-primary-500 text-primary-950 font-bold ring-1 ring-primary-500/30'
                              : 'border-slate-200 bg-slate-50/70 hover:bg-white focus:bg-white focus:border-primary-500 focus:ring-1 focus:ring-primary-200 text-slate-700'
                          }`}
                        />
                      </div>
                    </td>
                    <td className="px-3 py-1.5">
                      <div className="relative">
                        <Search size={13} className={`absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none transition-colors ${templateFilterReport.trim() ? 'text-primary-600' : 'text-slate-400'}`} />
                        <input
                          type="text"
                          value={templateFilterReport}
                          onChange={e => { setTemplateFilterReport(e.target.value); setTemplatePage(1); }}
                          placeholder="Filter report..."
                          className={`w-full text-xs pl-7 pr-2.5 py-1 h-[30px] rounded-lg border transition-all outline-none font-medium shadow-2xs ${
                            templateFilterReport.trim()
                              ? 'bg-primary-50/70 border-primary-500 text-primary-950 font-bold ring-1 ring-primary-500/30'
                              : 'border-slate-200 bg-slate-50/70 hover:bg-white focus:bg-white focus:border-primary-500 focus:ring-1 focus:ring-primary-200 text-slate-700'
                          }`}
                        />
                      </div>
                    </td>
                    <td className="px-3 py-1.5">
                      <CustomFilterDropdown
                        value={templateFilterDay}
                        onChange={val => { setTemplateFilterDay(val); setTemplatePage(1); }}
                        options={[
                          { value: 'all', label: 'All Days' },
                          { value: 'monday', label: 'Monday' },
                          { value: 'tuesday', label: 'Tuesday' },
                          { value: 'wednesday', label: 'Wednesday' },
                          { value: 'thursday', label: 'Thursday' },
                          { value: 'friday', label: 'Friday' },
                          { value: 'saturday', label: 'Saturday' },
                          { value: 'sunday', label: 'Sunday' },
                        ]}
                        placeholder="All Days"
                      />
                    </td>
                    <td className="px-3 py-1.5">
                      <input
                        type="text"
                        value={templateFilterDateWindow}
                        onChange={e => { setTemplateFilterDateWindow(e.target.value); setTemplatePage(1); }}
                        placeholder="Filter date range..."
                        className={`w-full text-xs px-2.5 py-1 h-[30px] rounded-lg border transition-all outline-none font-medium shadow-2xs ${
                          templateFilterDateWindow.trim()
                            ? 'bg-primary-50/70 border-primary-500 text-primary-950 font-bold ring-1 ring-primary-500/30'
                            : 'border-slate-200 bg-slate-50/70 hover:bg-white focus:bg-white focus:border-primary-500 focus:ring-1 focus:ring-primary-200 text-slate-700'
                        }`}
                      />
                    </td>
                    <td className="px-3 py-1.5">
                      <CustomFilterDropdown
                        value={templateFilterStatus}
                        onChange={val => { setTemplateFilterStatus(val); setTemplatePage(1); }}
                        options={[
                          { value: 'all', label: 'All Statuses' },
                          { value: 'active', label: 'Active' },
                          { value: 'inactive', label: 'Inactive' },
                        ]}
                        placeholder="All Statuses"
                      />
                    </td>
                    <td className="px-3 py-1.5 text-right">
                      {hasActiveTemplateFilters ? (
                        <button
                          type="button"
                          onClick={handleClearTemplateFilters}
                          className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-bold text-rose-600 bg-rose-50 hover:bg-rose-100 border border-rose-200 rounded-lg transition-colors cursor-pointer shadow-2xs"
                          title="Clear all active filters"
                        >
                          <X size={12} />
                          <span>Clear</span>
                        </button>
                      ) : null}
                    </td>
                  </tr>
                )}
              </thead>
              <tbody className="divide-y divide-slate-100">
                {paginatedTemplates.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="p-12 text-center text-slate-500 text-xs">
                      <div className="flex flex-col items-center justify-center max-w-sm mx-auto">
                        <div className="w-12 h-12 rounded-2xl bg-indigo-50 border border-indigo-100 flex items-center justify-center text-primary-700 mb-3 shadow-2xs">
                          <CalendarRange size={24} />
                        </div>
                        <p className="font-bold text-slate-800 text-sm mb-1">
                          {templates.length === 0 ? 'No Weekly Report Templates Configured' : 'No matching templates found'}
                        </p>
                        <p className="text-slate-500 text-xs mb-4 leading-relaxed">
                          {templates.length === 0 ? 'Create a template to automate operational report extraction and scheduled dispatch.' : 'Try adjusting your filters above.'}
                        </p>
                        {templates.length === 0 && (
                          <button
                            type="button"
                            onClick={handleAddNewTemplate}
                            className="inline-flex items-center gap-1.5 px-4 py-2 bg-primary-800 hover:bg-primary-900 text-white rounded-xl text-xs font-bold shadow-sm transition-all cursor-pointer"
                          >
                            <Plus size={15} />
                            Create First Template
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                ) : (
                  paginatedTemplates.map((tpl, tplIdx) => (
                    <tr key={tpl.id || tplIdx} className="hover:bg-slate-50/70 transition-colors group">
                      {/* 1. Template Name */}
                      <td className="px-4 py-1.5 text-sm font-semibold text-slate-900">
                        <span className="truncate block" title={tpl.template_name}>
                          <HighlightMatch text={tpl.template_name || `Template ${tplIdx + 1}`} query={templateFilterName} />
                        </span>
                      </td>

                      {/* 2. Reports Included */}
                      <td className="px-4 py-2 text-xs font-medium text-slate-700 w-[320px] min-w-[280px] max-w-[340px]">
                        {(!tpl.report_items || tpl.report_items.length === 0) ? (
                          <span className="text-slate-400 italic text-xs">No reports bundled</span>
                        ) : (
                          <div className="whitespace-normal break-words leading-relaxed text-slate-800 font-medium">
                            <HighlightMatch text={tpl.report_items.map(item => item.report_name).filter(Boolean).join(', ')} query={templateFilterReport} />
                          </div>
                        )}
                      </td>

                      {/* 3. Schedule Cadence */}
                      <td className="px-4 py-1.5 text-sm font-medium text-slate-700 whitespace-nowrap">
                        <span>
                          <HighlightMatch text={`Every ${tpl.schedule_day || 'Friday'}`} query={templateFilterDay !== 'all' ? templateFilterDay : ''} />
                        </span>
                        <span className="text-xs text-slate-500 font-normal ml-1.5">at {tpl.dispatch_time || '18:00'} IST</span>
                      </td>

                      {/* 4. Date Range */}
                      <td className="px-4 py-1.5 text-sm font-medium text-slate-600 whitespace-nowrap">
                        <HighlightMatch
                          text={tpl.calculated_from_date && tpl.calculated_to_date ? `${tpl.calculated_from_date} to ${tpl.calculated_to_date}` : rollingDateRange.label}
                          query={templateFilterDateWindow}
                        />
                      </td>

                      {/* 5. Status Pill */}
                      <td className="px-4 py-1.5 text-center">
                        <button
                          type="button"
                          onClick={() => handleToggleTemplateStatus(tpl)}
                          className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md text-[11px] font-bold tracking-wide transition-all cursor-pointer ${
                            tpl.is_enabled !== false
                              ? 'bg-emerald-50 text-emerald-700 border border-emerald-200 hover:bg-emerald-100'
                              : 'bg-slate-100 text-slate-500 border border-slate-200 hover:bg-slate-200'
                          }`}
                          title={tpl.is_enabled !== false ? 'Click to deactivate schedule' : 'Click to activate schedule'}
                        >
                          {tpl.is_enabled !== false ? (
                            <>
                              <CheckCircle2 size={12} className="text-emerald-600" />
                              <span>ACTIVE</span>
                            </>
                          ) : (
                            <>
                              <Clock size={12} className="text-slate-400" />
                              <span>INACTIVE</span>
                            </>
                          )}
                        </button>
                      </td>

                      {/* 6. Actions */}
                      <td className="px-4 py-1.5 text-right">
                        <div className="inline-flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => handleRunTemplate(tpl)}
                            className="inline-flex items-center gap-1 px-2.5 py-1 bg-emerald-600 hover:bg-emerald-700 text-white font-bold rounded-lg text-xs shadow-xs transition-colors cursor-pointer"
                            title="Run and dispatch email immediately"
                          >
                            <Play size={10} fill="currentColor" />
                            <span>Run Now</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => handleEditTemplate(tpl)}
                            className="p-1.5 text-slate-400 hover:text-slate-800 hover:bg-slate-100 rounded transition-colors cursor-pointer"
                            title="Edit template details, schedule, and reports"
                          >
                            <Edit3 size={15} />
                          </button>
                          <button
                            type="button"
                            onClick={() => handleDeleteTemplate(tpl)}
                            className="p-1.5 text-rose-400 hover:text-rose-600 hover:bg-rose-50 rounded transition-colors cursor-pointer"
                            title="Delete Template"
                          >
                            <Trash2 size={15} />
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>

          {/* Bottom Pagination Bar (Exact Match to Email Processor Image 1) */}
          <div className="p-3 border-t border-x border-slate-200 flex items-center justify-between bg-slate-50 text-xs font-bold text-slate-500 flex-shrink-0">
            <div className="pl-3">
              Showing {filteredTemplates.length > 0 ? (templatePage - 1) * templatesPerPage + 1 : 0} to {Math.min(templatePage * templatesPerPage, filteredTemplates.length)} of {filteredTemplates.length} records
            </div>
            {totalTemplatePages > 1 && (
              <div className="flex items-center gap-2 pr-3">
                <button
                  type="button"
                  disabled={templatePage <= 1}
                  onClick={() => setTemplatePage(prev => Math.max(prev - 1, 1))}
                  className="px-3 py-1.5 border border-slate-200 bg-white rounded-md hover:bg-slate-100 disabled:opacity-40 transition-colors text-xs font-bold text-slate-700 shadow-2xs cursor-pointer"
                >
                  Prev
                </button>
                <span className="px-3 text-slate-600 text-xs font-bold">
                  Page {templatePage} of {totalTemplatePages}
                </span>
                <button
                  type="button"
                  disabled={templatePage >= totalTemplatePages}
                  onClick={() => setTemplatePage(prev => Math.min(prev + 1, totalTemplatePages))}
                  className="px-3 py-1.5 border border-slate-200 bg-white rounded-md hover:bg-slate-100 disabled:opacity-40 transition-colors text-xs font-bold text-slate-700 shadow-2xs cursor-pointer"
                >
                  Next
                </button>
              </div>
            )}
          </div>
        </div>
      )}

      {/* ── TAB 2: SMTP SETTINGS (Matching Integrations Image 2 Grid & Form) ── */}
      {activeTab === 'smtp' && (
        <div className="flex-1 w-full p-6 overflow-y-auto min-h-0 space-y-6">

          {/* Header */}
          <div>
            <h2 className="text-xl font-bold text-slate-900 tracking-tight">Outgoing Mail Server Integrations</h2>
          </div>

          {/* 4 Compact Provider Cards Grid (Locked when connection is locked) */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
            {[
              {
                id: 'google',
                label: 'Google / Gmail',
                logo: gmailLogo,
                iconBg: 'bg-gradient-to-br from-red-50 to-amber-50',
                iconBorder: 'border-red-100'
              },
              {
                id: 'outlook',
                label: 'Microsoft Outlook 365',
                logo: outlookLogo,
                iconBg: 'bg-gradient-to-br from-blue-50 to-indigo-50',
                iconBorder: 'border-blue-100'
              },
              {
                id: 'zoho',
                label: 'Zoho Mail',
                logo: zohomailLogo,
                iconBg: 'bg-gradient-to-br from-emerald-50 to-teal-50',
                iconBorder: 'border-emerald-100'
              },
              {
                id: 'other',
                label: 'Custom SMTP Server',
                isCustom: true,
                iconBg: 'bg-gradient-to-br from-purple-50 to-violet-50',
                iconBorder: 'border-purple-100'
              }
            ].map(prov => {
              const isSelected = smtpProvider === prov.id;
              const isSavedForThisProvider = isProviderActive(prov.id, savedConfig?.smtp_host);
              const isConnected = isSavedForThisProvider && Boolean(savedConfig?.is_verified);

              return (
                <button
                  key={prov.id}
                  type="button"
                  disabled={!isSmtpEditing}
                  onClick={() => handleSelectProvider(prov.id)}
                  title={!isSmtpEditing ? 'Click "Edit Credentials" below to change provider' : prov.label}
                  className={`group bg-white border rounded-xl p-3.5 transition-all duration-200 flex items-center gap-3 text-left ${
                    !isSmtpEditing && !isSelected 
                      ? 'opacity-60 cursor-not-allowed border-slate-200 bg-slate-50/50' 
                      : isSelected
                        ? 'border-slate-900 ring-2 ring-slate-900/10 shadow-sm bg-slate-50/50 cursor-default'
                        : 'border-slate-200 hover:shadow-md hover:border-slate-300 cursor-pointer'
                  }`}
                >
                  <div className={`w-11 h-11 rounded-xl flex items-center justify-center flex-shrink-0 ${prov.iconBg} border ${prov.iconBorder} shadow-2xs transition-transform duration-200 group-hover:scale-105`}>
                    {prov.logo ? (
                      <img src={prov.logo} alt={prov.label} className="w-6 h-6 object-contain" />
                    ) : (
                      <Server size={20} className="text-purple-600" />
                    )}
                  </div>
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center justify-between gap-1">
                      <h3 className={`text-xs font-bold truncate transition-colors ${isSelected ? 'text-slate-900' : 'text-slate-700 group-hover:text-primary-700'}`}>
                        {prov.label}
                      </h3>
                      {!isSmtpEditing && isSelected && isSavedForThisProvider && (
                        <span className="flex items-center gap-1 text-[10px] font-bold text-slate-500 bg-slate-100 px-1.5 py-0.5 rounded border border-slate-200 shrink-0" title="Locked connection. Click Edit Credentials to change.">
                          <Lock size={10} /> Locked
                        </span>
                      )}
                    </div>
                    <div className="mt-1">
                      {isConnected ? (
                        <span className="inline-flex items-center gap-1.5 text-[10.5px] font-semibold text-emerald-600">
                          <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse"></span> Connected
                        </span>
                      ) : isSavedForThisProvider ? (
                        <span className="inline-flex items-center gap-1.5 text-[10.5px] font-semibold text-slate-500">
                          <span className="w-1.5 h-1.5 rounded-full bg-slate-400"></span> Connected
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1.5 text-[10.5px] font-medium text-slate-400">
                          <span className="w-1.5 h-1.5 rounded-full bg-slate-300"></span> Not Connected
                        </span>
                      )}
                    </div>
                  </div>
                </button>
              );
            })}
          </div>

          {/* Split Screen Layout: Left Card (Credentials) & Right Column (Guide at the top & Handshake below) */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">

            {/* ── LEFT CARD: Outgoing Configuration & Credentials ── */}
            <div className="lg:col-span-7 bg-white rounded-2xl border border-slate-200/90 shadow-xs p-6 space-y-5">
              
              {/* Top Bar of Left Card: Provider Title & Edit Credentials Button in Corner */}
              <div className="flex items-center justify-between pb-4 border-b border-slate-100 gap-3">
                <div className="flex items-center gap-3 min-w-0">
                  <div className="w-10 h-10 rounded-xl bg-slate-100 border border-slate-200 flex items-center justify-center text-slate-800 shadow-2xs shrink-0">
                    {smtpProvider === 'google' && <img src={gmailLogo} alt="Gmail" className="w-5 h-5 object-contain" />}
                    {smtpProvider === 'outlook' && <img src={outlookLogo} alt="Outlook" className="w-5 h-5 object-contain" />}
                    {smtpProvider === 'zoho' && <img src={zohomailLogo} alt="Zoho" className="w-5 h-5 object-contain" />}
                    {smtpProvider === 'other' && <Server size={20} className="text-purple-600" />}
                  </div>
                  <div className="min-w-0">
                    <h3 className="text-sm sm:text-base font-bold text-slate-900 truncate">
                      {smtpProvider === 'google' && 'Google / Gmail Outgoing Configuration'}
                      {smtpProvider === 'outlook' && 'Microsoft Outlook 365 Configuration'}
                      {smtpProvider === 'zoho' && 'Zoho Mail Outgoing Configuration'}
                      {smtpProvider === 'other' && 'Custom Outgoing SMTP Server'}
                    </h3>
                    <p className="text-[11px] text-slate-500 mt-0.5 truncate">
                      Enter authenticated outgoing server credentials
                    </p>
                  </div>
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  {!isSmtpEditing ? (
                    <button
                      type="button"
                      onClick={() => setIsSmtpEditing(true)}
                      className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold transition-all border border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100 shadow-2xs cursor-pointer"
                    >
                      <Edit3 size={12} /> Edit Credentials
                    </button>
                  ) : savedConfig?.smtp_host ? (
                    <button
                      type="button"
                      onClick={() => {
                        setConfig({ ...savedConfig });
                        setIsSmtpEditing(false);
                        setSmtpStatusMessage(null);
                      }}
                      className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-semibold text-slate-600 hover:bg-slate-100 transition-all cursor-pointer border border-slate-200 bg-white"
                    >
                      Cancel
                    </button>
                  ) : null}
                </div>
              </div>

              {/* Form Fields */}
              <div className="space-y-4">
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                  <div className="sm:col-span-2">
                    <label className="block text-xs font-bold text-slate-800 mb-1.5">
                      SMTP Host <span className="text-rose-500">*</span>
                    </label>
                    <input
                      type="text"
                      disabled={!isSmtpEditing}
                      value={config.smtp_host || ''}
                      onChange={e => setConfig(prev => ({ ...prev, smtp_host: e.target.value }))}
                      placeholder={
                        smtpProvider === 'zoho' ? 'smtp.zoho.com' :
                        smtpProvider === 'google' ? 'smtp.gmail.com' :
                        smtpProvider === 'outlook' ? 'smtp.office365.com' :
                        'smtp.yourserver.com'
                      }
                      className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3.5 py-2.5 text-xs text-slate-800 font-mono disabled:opacity-60 disabled:bg-slate-100 focus:bg-white focus:border-slate-800 outline-none"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-bold text-slate-800 mb-1.5">
                      Port <span className="text-rose-500">*</span>
                    </label>
                    <input
                      type="number"
                      disabled={!isSmtpEditing}
                      value={config.smtp_port || 587}
                      onChange={e => setConfig(prev => ({ ...prev, smtp_port: parseInt(e.target.value, 10) || 587 }))}
                      className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3.5 py-2.5 text-xs text-slate-800 font-mono disabled:opacity-60 disabled:bg-slate-100 focus:bg-white focus:border-slate-800 outline-none"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-xs font-bold text-slate-800 mb-1.5">
                      SMTP Username / Email <span className="text-rose-500">*</span>
                    </label>
                    <input
                      type="text"
                      disabled={!isSmtpEditing}
                      value={config.smtp_user || ''}
                      onChange={e => setConfig(prev => ({ ...prev, smtp_user: e.target.value }))}
                      placeholder="e.g. sender@yourdomain.com"
                      className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3.5 py-2.5 text-xs text-slate-800 disabled:opacity-60 disabled:bg-slate-100 focus:bg-white focus:border-slate-800 outline-none"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-bold text-slate-800 mb-1.5">
                      SMTP App Password <span className="text-rose-500">*</span>
                    </label>
                    <div className="relative">
                      <input
                        type={showSmtpPassword ? 'text' : 'password'}
                        disabled={!isSmtpEditing}
                        value={config.smtp_pass || ''}
                        onChange={e => setConfig(prev => ({ ...prev, smtp_pass: e.target.value }))}
                        placeholder="••••••••••••"
                        className="w-full bg-slate-50 border border-slate-200 rounded-xl pl-3.5 pr-10 py-2.5 text-xs text-slate-800 font-mono disabled:opacity-60 disabled:bg-slate-100 focus:bg-white focus:border-slate-800 outline-none"
                      />
                      <button
                        type="button"
                        onClick={() => setShowSmtpPassword(!showSmtpPassword)}
                        className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700 transition-colors p-1"
                        title={showSmtpPassword ? 'Hide Password' : 'Show Password'}
                      >
                        {showSmtpPassword ? <EyeOff size={15} /> : <Eye size={15} />}
                      </button>
                    </div>
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-800 mb-1.5">
                    Sender From Address Header
                  </label>
                  <input
                    type="text"
                    disabled={!isSmtpEditing}
                    value={config.smtp_from || ''}
                    onChange={e => setConfig(prev => ({ ...prev, smtp_from: e.target.value }))}
                    placeholder="Scanify Weekly <reports@yourdomain.com>"
                    className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3.5 py-2.5 text-xs text-slate-800 disabled:opacity-60 disabled:bg-slate-100 focus:bg-white focus:border-slate-800 outline-none"
                  />
                  <p className="text-[11px] text-slate-400 mt-1">Leave empty to default to your authenticated SMTP Username.</p>
                </div>

                <div className="flex items-center gap-2.5 pt-1">
                  <input
                    type="checkbox"
                    id="smtp_secure_check"
                    disabled={!isSmtpEditing}
                    checked={Boolean(config.smtp_secure)}
                    onChange={e => setConfig(prev => ({ ...prev, smtp_secure: e.target.checked }))}
                    className="rounded border-slate-300 text-slate-900 focus:ring-slate-900 h-4 w-4 disabled:opacity-60 cursor-pointer"
                  />
                  <label htmlFor="smtp_secure_check" className="text-xs font-semibold text-slate-700 cursor-pointer select-none">
                    Use Direct SSL Encryption (Port 465; uncheck for Port 587 STARTTLS)
                  </label>
                </div>

                {isSmtpEditing && (
                  <div className="pt-2 flex justify-end">
                    <button
                      type="button"
                      onClick={() => handleSaveConfig(config)}
                      disabled={saving}
                      className="flex items-center gap-1.5 px-5 py-2.5 bg-slate-900 hover:bg-slate-800 text-white font-bold rounded-xl text-xs shadow-sm transition-all cursor-pointer disabled:opacity-50"
                    >
                      <Save size={14} />
                      {saving ? 'Saving Settings...' : 'Save SMTP Settings'}
                    </button>
                  </div>
                )}
              </div>
            </div>

            {/* ── RIGHT COLUMN: Numbered Guide (At the top) & Handshake Test ── */}
            <div className="lg:col-span-5 space-y-4">
              
              {/* 1. 5-Step Instructions Card (Starts immediately at the top) */}
              <div className="bg-slate-50 border border-slate-200 rounded-2xl p-5 space-y-3.5 shadow-xs">
                <div className="flex items-start justify-between gap-3">
                  <div className="flex items-center gap-3">
                    <div className="w-9 h-9 rounded-xl bg-amber-100 flex items-center justify-center text-amber-700 shrink-0">
                      <Key size={18} />
                    </div>
                    <div>
                      <h4 className="text-xs font-bold text-slate-900 leading-snug">
                        {currentGuide.title}
                      </h4>
                      <p className="text-[11px] text-slate-500 mt-0.5">
                        {currentGuide.subtitle}
                      </p>
                    </div>
                  </div>
                  <span className="px-2 py-0.5 bg-amber-100 text-amber-800 rounded-full text-[10px] font-bold shrink-0">
                    {currentGuide.badge}
                  </span>
                </div>

                <div className="space-y-2.5 pt-1">
                  {currentGuide.steps.map((step, idx) => (
                    <div key={idx} className="flex items-start gap-2.5 text-xs text-slate-700 leading-relaxed">
                      <div className="w-5 h-5 rounded-full bg-slate-200 text-slate-700 font-bold text-[10px] flex items-center justify-center shrink-0 mt-0.5">
                        {idx + 1}
                      </div>
                      <div className="flex-1 text-[11.5px]">
                        {step}
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              {/* 2. Handshake Verification Card */}
              <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-xs space-y-3">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div>
                    <h4 className="text-xs font-bold text-slate-800">Verify Server Handshake</h4>
                    <p className="text-[11px] text-slate-500 mt-0.5">Test live connection with configured credentials</p>
                  </div>
                  <button
                    type="button"
                    onClick={handleTestSmtp}
                    disabled={testingSmtp || !config.smtp_host}
                    className="px-4 py-2 bg-slate-900 hover:bg-slate-800 text-white font-bold rounded-xl text-xs shadow-sm transition-all flex items-center justify-center gap-2 shrink-0 cursor-pointer disabled:opacity-50"
                  >
                    <Play size={11} fill="currentColor" className={testingSmtp ? 'animate-spin' : ''} />
                    {testingSmtp ? 'Testing Handshake...' : 'Test Mail Server Connection'}
                  </button>
                </div>

                <div className="pt-2 border-t border-slate-100 flex items-center gap-2">
                  <span className="text-[11px] text-slate-500 shrink-0 font-medium">Send Test To:</span>
                  <input
                    type="email"
                    placeholder="Optional recipient email (e.g. user@example.com)"
                    value={testRecipient}
                    onChange={e => setTestRecipient(e.target.value)}
                    className="w-full bg-slate-50 border border-slate-200 rounded-lg px-3 py-1.5 text-xs text-slate-800 focus:bg-white focus:outline-none"
                  />
                </div>

                {smtpStatusMessage && (
                  <div className={`mt-3 p-3 rounded-xl text-xs font-semibold flex items-start justify-between gap-2 border animate-in fade-in duration-200 ${
                    smtpStatusMessage.success
                      ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
                      : 'bg-rose-50 text-rose-800 border-rose-200'
                  }`}>
                    <div className="flex items-start gap-2 min-w-0">
                      {smtpStatusMessage.success ? (
                        <CheckCircle2 size={16} className="text-emerald-600 shrink-0 mt-0.5" />
                      ) : (
                        <AlertCircle size={16} className="text-rose-600 shrink-0 mt-0.5" />
                      )}
                      <span className="leading-relaxed">{smtpStatusMessage.message}</span>
                    </div>
                    <button
                      type="button"
                      onClick={() => setSmtpStatusMessage(null)}
                      className="text-slate-400 hover:text-slate-700 p-0.5 rounded cursor-pointer shrink-0 transition-colors"
                      title="Dismiss"
                    >
                      <X size={14} />
                    </button>
                  </div>
                )}
              </div>

            </div>

          </div>

        </div>
      )}

      {/* ── TAB 3: EXECUTION HISTORY (Matching Email Processor Typography & Sizing) ── */}
      {activeTab === 'history' && (
        <div className="flex-1 flex flex-col bg-white px-3 sm:px-4 overflow-hidden min-h-0">
          <div className="flex-1 overflow-auto border-x border-slate-200">
            <table className="w-full text-left border-collapse min-w-[1050px]">
              <thead className="bg-slate-50 sticky top-0 z-10 border-b border-slate-200">
                <tr>
                  <th className="px-4 py-1.5 text-[11px] font-bold text-slate-500 uppercase tracking-wider min-w-[170px]">Date Dispatched</th>
                  <th className="px-4 py-1.5 text-[11px] font-bold text-slate-500 uppercase tracking-wider min-w-[200px]">Template Name</th>
                  <th className="px-4 py-1.5 text-[11px] font-bold text-slate-500 uppercase tracking-wider min-w-[200px]">Schedule Cadence</th>
                  <th className="px-4 py-1.5 text-[11px] font-bold text-slate-500 uppercase tracking-wider min-w-[160px]">Date Range</th>
                  <th className="px-4 py-1.5 text-[11px] font-bold text-slate-500 uppercase tracking-wider text-center min-w-[120px]">Execution Mode</th>
                  <th className="px-4 py-1.5 text-[11px] font-bold text-slate-500 uppercase tracking-wider min-w-[180px]">Recipients</th>
                  <th className="px-4 py-1.5 text-[11px] font-bold text-slate-500 uppercase tracking-wider text-center min-w-[120px]">Status</th>
                  <th className="px-4 py-1.5 text-[11px] font-bold text-slate-500 uppercase tracking-wider min-w-[180px]">Notes / Log</th>
                  <th className="px-4 py-1.5 text-[11px] font-bold text-slate-500 uppercase tracking-wider text-center min-w-[100px]">Mail Preview</th>
                </tr>
                {showFilterRow && (
                  <tr className="bg-white border-b border-slate-200 animate-in fade-in duration-100">
                    <td className="px-3 py-1.5">
                      <input
                        type="text"
                        value={historyFilterDate}
                        onChange={e => { setHistoryFilterDate(e.target.value); setHistoryPage(1); }}
                        placeholder="Filter date..."
                        className={`w-full text-xs px-2.5 py-1 h-[30px] rounded-lg border transition-all outline-none font-medium shadow-2xs ${
                          historyFilterDate.trim()
                            ? 'bg-primary-50/70 border-primary-500 text-primary-950 font-bold ring-1 ring-primary-500/30'
                            : 'border-slate-200 bg-slate-50/70 hover:bg-white focus:bg-white focus:border-primary-500 focus:ring-1 focus:ring-primary-200 text-slate-700'
                        }`}
                      />
                    </td>
                    <td className="px-3 py-1.5">
                      <input
                        type="text"
                        value={historyFilterTemplateName}
                        onChange={e => { setHistoryFilterTemplateName(e.target.value); setHistoryPage(1); }}
                        placeholder="Filter template..."
                        className={`w-full text-xs px-2.5 py-1 h-[30px] rounded-lg border transition-all outline-none font-medium shadow-2xs ${
                          historyFilterTemplateName.trim()
                            ? 'bg-primary-50/70 border-primary-500 text-primary-950 font-bold ring-1 ring-primary-500/30'
                            : 'border-slate-200 bg-slate-50/70 hover:bg-white focus:bg-white focus:border-primary-500 focus:ring-1 focus:ring-primary-200 text-slate-700'
                        }`}
                      />
                    </td>
                    <td className="px-3 py-1.5">
                      <input
                        type="text"
                        value={historyFilterCadence}
                        onChange={e => { setHistoryFilterCadence(e.target.value); setHistoryPage(1); }}
                        placeholder="Filter cadence..."
                        className={`w-full text-xs px-2.5 py-1 h-[30px] rounded-lg border transition-all outline-none font-medium shadow-2xs ${
                          historyFilterCadence.trim()
                            ? 'bg-primary-50/70 border-primary-500 text-primary-950 font-bold ring-1 ring-primary-500/30'
                            : 'border-slate-200 bg-slate-50/70 hover:bg-white focus:bg-white focus:border-primary-500 focus:ring-1 focus:ring-primary-200 text-slate-700'
                        }`}
                      />
                    </td>
                    <td className="px-3 py-1.5">
                      <input
                        type="text"
                        value={historyFilterPeriod}
                        onChange={e => { setHistoryFilterPeriod(e.target.value); setHistoryPage(1); }}
                        placeholder="Filter date range..."
                        className={`w-full text-xs px-2.5 py-1 h-[30px] rounded-lg border transition-all outline-none font-medium shadow-2xs ${
                          historyFilterPeriod.trim()
                            ? 'bg-primary-50/70 border-primary-500 text-primary-950 font-bold ring-1 ring-primary-500/30'
                            : 'border-slate-200 bg-slate-50/70 hover:bg-white focus:bg-white focus:border-primary-500 focus:ring-1 focus:ring-primary-200 text-slate-700'
                        }`}
                      />
                    </td>
                    <td className="px-3 py-1.5">
                      <CustomFilterDropdown
                        value={historyFilterType}
                        onChange={val => { setHistoryFilterType(val); setHistoryPage(1); }}
                        options={[
                          { value: 'all', label: 'All Modes' },
                          { value: 'manual', label: 'Manual' },
                          { value: 'scheduled', label: 'Scheduled' },
                        ]}
                        placeholder="All Modes"
                      />
                    </td>
                    <td className="px-3 py-1.5">
                      <input
                        type="text"
                        value={historyFilterRecipient}
                        onChange={e => { setHistoryFilterRecipient(e.target.value); setHistoryPage(1); }}
                        placeholder="Filter recipient..."
                        className={`w-full text-xs px-2.5 py-1 h-[30px] rounded-lg border transition-all outline-none font-medium shadow-2xs ${
                          historyFilterRecipient.trim()
                            ? 'bg-primary-50/70 border-primary-500 text-primary-950 font-bold ring-1 ring-primary-500/30'
                            : 'border-slate-200 bg-slate-50/70 hover:bg-white focus:bg-white focus:border-primary-500 focus:ring-1 focus:ring-primary-200 text-slate-700'
                        }`}
                      />
                    </td>
                    <td className="px-3 py-1.5">
                      <CustomFilterDropdown
                        value={historyFilterStatus}
                        onChange={val => { setHistoryFilterStatus(val); setHistoryPage(1); }}
                        options={[
                          { value: 'all', label: 'All Statuses' },
                          { value: 'success', label: 'Success' },
                          { value: 'warning', label: 'Warning' },
                          { value: 'failed', label: 'Failed' },
                        ]}
                        placeholder="All Statuses"
                      />
                    </td>
                    <td className="px-3 py-1.5">
                      <input
                        type="text"
                        value={historyFilterNotes}
                        onChange={e => { setHistoryFilterNotes(e.target.value); setHistoryPage(1); }}
                        placeholder="Filter notes..."
                        className={`w-full text-xs px-2.5 py-1 h-[30px] rounded-lg border transition-all outline-none font-medium shadow-2xs ${
                          historyFilterNotes.trim()
                            ? 'bg-primary-50/70 border-primary-500 text-primary-950 font-bold ring-1 ring-primary-500/30'
                            : 'border-slate-200 bg-slate-50/70 hover:bg-white focus:bg-white focus:border-primary-500 focus:ring-1 focus:ring-primary-200 text-slate-700'
                        }`}
                      />
                    </td>
                    <td className="px-3 py-1.5 text-center">
                      {hasActiveHistoryFilters ? (
                        <button
                          type="button"
                          onClick={handleClearHistoryFilters}
                          className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-bold text-rose-600 bg-rose-50 hover:bg-rose-100 border border-rose-200 rounded-lg transition-colors cursor-pointer shadow-2xs"
                          title="Clear all active filters"
                        >
                          <X size={12} />
                          <span>Clear</span>
                        </button>
                      ) : null}
                    </td>
                  </tr>
                )}
              </thead>
              <tbody className="divide-y divide-slate-100">
                {paginatedHistory.length === 0 ? (
                  <tr>
                    <td colSpan={9} className="p-12 text-center text-slate-500 text-xs">
                      <div className="flex flex-col items-center justify-center max-w-sm mx-auto">
                        <div className="w-12 h-12 rounded-2xl bg-slate-100 border border-slate-200 flex items-center justify-center text-slate-400 mb-3 shadow-2xs">
                          <History size={24} />
                        </div>
                        <p className="font-bold text-slate-800 text-sm mb-1">
                          No execution records found
                        </p>
                        <p className="text-slate-500 text-xs">
                          Trigger or schedule a weekly report to see delivery timestamps and logs here.
                        </p>
                      </div>
                    </td>
                  </tr>
                ) : (
                  paginatedHistory.map(h => (
                    <tr key={h.id} className="hover:bg-slate-50/70 transition-colors group">
                      <td className="px-4 py-1.5 text-sm font-medium text-slate-600 whitespace-nowrap">
                        <HighlightMatch
                          text={h.created_at ? new Date(h.created_at).toLocaleString('en-IN', { timeZone: 'Asia/Kolkata' }) : '-'}
                          query={historyFilterDate}
                        />
                      </td>
                      <td className="px-4 py-1.5 text-sm font-semibold text-slate-900">
                        <span className="truncate block max-w-[220px]" title={h.template_name}>
                          <HighlightMatch text={h.template_name || 'Weekly Operations Digest'} query={historyFilterTemplateName} />
                        </span>
                      </td>
                      <td className="px-4 py-1.5 text-sm font-medium text-slate-700 whitespace-nowrap">
                        <span>
                          <HighlightMatch text={h.schedule_cadence || `Every ${h.schedule_day || 'Friday'} at ${h.dispatch_time || '18:00'}`} query={historyFilterCadence} />
                        </span>
                        {h.schedule_date && (
                          <span className="text-[11px] text-slate-400 font-normal block">
                            Cadence Date: {h.schedule_date}
                          </span>
                        )}
                      </td>
                      <td className="px-4 py-1.5 text-sm font-medium text-slate-600 whitespace-nowrap">
                        <HighlightMatch text={`${h.date_from} to ${h.date_to}`} query={historyFilterPeriod} />
                      </td>
                      <td className="px-4 py-1.5 text-center">
                        <span className={`inline-flex items-center px-2 py-0.5 rounded-md text-[10px] font-bold uppercase tracking-wider border shadow-2xs ${
                          h.execution_type === 'manual'
                            ? 'bg-sky-50 text-sky-700 border-sky-200/60'
                            : 'bg-purple-50 text-purple-700 border-purple-200/60'
                        }`}>
                          {h.execution_type}
                        </span>
                      </td>
                      <td className="px-4 py-1.5 text-xs font-medium text-slate-700 whitespace-nowrap">
                        {(() => {
                          const toList = (h.to_emails || h.sent_to || '')
                            .split(/[,;\n]+/)
                            .map(e => e.trim().replace(/^['"]|['"]$/g, ''))
                            .filter(Boolean);
                          const ccList = (h.cc_emails || h.sent_cc || '')
                            .split(/[,;\n]+/)
                            .map(e => e.trim().replace(/^['"]|['"]$/g, ''))
                            .filter(Boolean);
                          const totalCount = toList.length + ccList.length;
                          const firstRecipient = toList[0] || ccList[0] || '';
                          const additionalCount = totalCount - 1;

                          if (totalCount === 0) {
                            return <span className="text-slate-400 text-xs">—</span>;
                          }

                          return (
                            <div className="inline-flex items-center gap-1.5 max-w-full">
                              <span className="text-xs font-medium text-slate-800 truncate max-w-[170px]" title={firstRecipient}>
                                <HighlightMatch text={firstRecipient} query={historyFilterRecipient} />
                              </span>
                              {additionalCount > 0 && (
                                <button
                                  type="button"
                                  onClick={() => {
                                    setSelectedRecipientsRecord(h);
                                    setRecipientsSearchQuery('');
                                    setCopiedType(null);
                                  }}
                                  className="shrink-0 px-2 py-0.5 text-[11px] font-bold rounded-full bg-indigo-50 hover:bg-indigo-600 text-indigo-700 hover:text-white border border-indigo-200/90 transition-all cursor-pointer shadow-2xs"
                                  title={`Click to view all ${totalCount} recipients`}
                                >
                                  +{additionalCount}
                                </button>
                              )}
                            </div>
                          );
                        })()}
                      </td>
                      <td className="px-4 py-1.5 text-center">
                        {h.status === 'success' ? (
                          <span className="inline-flex items-center gap-1.5 px-2.5 py-1 bg-emerald-50 text-emerald-700 rounded-md text-[11px] font-bold tracking-wide border border-emerald-200/60 shadow-2xs">
                            <CheckCircle2 size={12} className="text-emerald-600" />
                            SUCCESS
                          </span>
                        ) : h.status === 'warning' ? (
                          <span className="inline-flex items-center gap-1.5 px-2.5 py-1 bg-amber-50 text-amber-700 rounded-md text-[11px] font-bold tracking-wide border border-amber-200/60 shadow-2xs">
                            <AlertCircle size={12} className="text-amber-600" />
                            WARNING
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1.5 px-2.5 py-1 bg-rose-50 text-rose-700 rounded-md text-[11px] font-bold tracking-wide border border-rose-200/60 shadow-2xs">
                            <XCircle size={12} className="text-rose-600" />
                            FAILED
                          </span>
                        )}
                      </td>
                      <td className="px-4 py-1.5 text-xs">
                        <span
                          className={`block truncate max-w-[200px] font-medium ${
                            h.status === 'failed'
                              ? 'text-rose-600 font-semibold'
                              : h.status === 'warning'
                              ? 'text-amber-700 font-semibold'
                              : 'text-slate-600'
                          }`}
                          title={h.error_detail || h.notes || 'Completed successfully'}
                        >
                          <HighlightMatch text={getShortNote(h)} query={historyFilterNotes} />
                        </span>
                      </td>
                      <td className="px-4 py-1.5 text-center">
                        <button
                          type="button"
                          onClick={() => setSelectedEmailHistory(h)}
                          className="px-2.5 py-1 rounded-md border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 text-xs font-bold transition-all inline-flex items-center gap-1 cursor-pointer shadow-2xs"
                          title="View Dispatched Email Content"
                        >
                          <Eye size={12} className="text-slate-600" />
                          <span>View</span>
                        </button>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>

          {/* Bottom Pagination Bar (Exact Match to Email Processor Image 1) */}
          <div className="p-3 border-t border-x border-slate-200 flex items-center justify-between bg-slate-50 text-xs font-bold text-slate-500 flex-shrink-0">
            <div className="pl-3">
              Showing {filteredHistory.length > 0 ? (historyPage - 1) * historyPerPage + 1 : 0} to {Math.min(historyPage * historyPerPage, filteredHistory.length)} of {filteredHistory.length} records
            </div>
            {totalHistoryPages > 1 && (
              <div className="flex items-center gap-2 pr-3">
                <button
                  type="button"
                  disabled={historyPage <= 1}
                  onClick={() => setHistoryPage(prev => Math.max(prev - 1, 1))}
                  className="px-3 py-1.5 border border-slate-200 bg-white rounded-md hover:bg-slate-100 disabled:opacity-40 transition-colors text-xs font-bold text-slate-700 shadow-2xs cursor-pointer"
                >
                  Prev
                </button>
                <span className="px-3 text-slate-600 text-xs font-bold">
                  Page {historyPage} of {totalHistoryPages}
                </span>
                <button
                  type="button"
                  disabled={historyPage >= totalHistoryPages}
                  onClick={() => setHistoryPage(prev => Math.min(prev + 1, totalHistoryPages))}
                  className="px-3 py-1.5 border border-slate-200 bg-white rounded-md hover:bg-slate-100 disabled:opacity-40 transition-colors text-xs font-bold text-slate-700 shadow-2xs cursor-pointer"
                >
                  Next
                </button>
              </div>
            )}
          </div>
        </div>
      )}



      {/* ── DARK THEMED APPLICATION POPUPS (NO BLUE, APPLICATION BLACK) ── */}
      {renderDarkModals()}
    </div>
  );
}
// Clean Recipients Modal v2 - No top bar, no bottom bar
