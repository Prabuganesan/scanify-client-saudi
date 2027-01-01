import React, { useMemo, useEffect, useState, useRef, memo, useCallback } from 'react';
import { ExternalLink, FileText, FileSpreadsheet, File, Download, Code2, Mail, Loader2, Eye, EyeOff, ChevronsLeft, ChevronLeft, ChevronRight, ChevronsRight } from 'lucide-react';
import * as pdfjsLib from 'pdfjs-dist';
import pdfWorkerUrl from 'pdfjs-dist/build/pdf.worker.min.mjs?url';
import { getCleanExtension } from '../../utils/fileFormatResolver';
import * as docx from 'docx-preview';
import ImageRotator from './ImageRotator';
import Tooltip from '../common/Tooltip';

pdfjsLib.GlobalWorkerOptions.workerSrc = pdfWorkerUrl;

// ─── Extension helpers ────────────────────────────────────────────────────────

const IMAGE_EXTS = new Set(['png', 'jpg', 'jpeg', 'gif', 'webp', 'bmp', 'tif', 'tiff', 'svg', 'ico']);
const TEXT_EXTS = new Set(['txt', 'md', 'xml', 'html', 'htm', 'json']);
const CSV_EXTS = new Set(['csv']);
const EXCEL_EXTS = new Set(['xls', 'xlsx', 'xlsm', 'xlsb']);
const MSG_EXTS = new Set(['msg', 'eml']);
const DOCX_EXTS = new Set(['docx']);
const OFFICE_EXTS = new Set(['doc', 'ppt', 'pptx', 'odt', 'ods', 'rtf']);

const normalizeUrl = (url) => {
  const u = String(url || '').trim();
  if (!u) return '';
  try { return encodeURI(u); } catch { return u; }
};

// ─── Excel Preview ──────────────────────────────────────────────────────────

function ExcelPreview({ url, title, zoom = 1, rotation = 0, annotationWrapper }) {
  const [data, setData] = useState(null);
  const [sheets, setSheets] = useState([]);
  const [activeSheet, setActiveSheet] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const tableRef = useRef(null);
  const [tableSize, setTableSize] = useState({ width: 0, height: 0 });

  useEffect(() => {
    if (!tableRef.current) return;
    const observer = new ResizeObserver(entries => {
      if (entries.length > 0) {
        setTableSize({
          width: entries[0].contentRect.width,
          height: entries[0].contentRect.height
        });
      }
    });
    observer.observe(tableRef.current);
    return () => observer.disconnect();
  }, [data, activeSheet]);

  useEffect(() => {
    const init = async () => {
      try {
        const XLSX = await import('xlsx');
        const response = await fetch(url);
        const arrayBuffer = await response.arrayBuffer();
        const workbook = XLSX.read(arrayBuffer, { type: 'array' });

        const sheetNames = workbook.SheetNames;
        const parsedSheets = sheetNames.map(name => {
          const worksheet = workbook.Sheets[name];
          return XLSX.utils.sheet_to_json(worksheet, { header: 1 });
        });

        setSheets(sheetNames);
        setData(parsedSheets);
        setLoading(false);
      } catch (err) {
        console.error(err);
        setError('Failed to load Excel preview');
        setLoading(false);
      }
    };
    init();
  }, [url]);

  if (loading) return (
    <div className="flex flex-col items-center justify-center h-full text-slate-500 gap-3">
      <Loader2 className="animate-spin" size={32} />
      <p className="text-sm font-medium">Parsing spreadsheet...</p>
    </div>
  );

  if (error) return <div className="p-8 text-rose-500 font-bold text-sm text-center">{error}</div>;

  const currentRows = (data && data[activeSheet]) || [];

  return (
    <div className="w-full h-full min-h-0 flex flex-col" style={{ background: '#ffffff', border: '1px solid #e2e8f0' }}>
      <div className="px-4 py-2.5 flex items-center justify-between gap-3 flex-shrink-0" style={{ background: '#f8fafc', borderBottom: '1px solid #e2e8f0' }}>
        <div className="flex items-center gap-2 shrink-0">
          <FileSpreadsheet size={16} className="text-emerald-500" />
          <span className="text-xs font-black uppercase tracking-wider" style={{ color: '#0f172a' }}>{title}</span>
        </div>
        {sheets.length > 1 && (
          <div className="flex items-center gap-1">
            <button
              type="button"
              onClick={() => setActiveSheet(0)}
              disabled={activeSheet === 0}
              title="First sheet"
              className="p-1 rounded-md border border-slate-200 bg-white text-slate-600 hover:bg-slate-100 disabled:opacity-40 disabled:cursor-not-allowed transition-colors"
            >
              <ChevronsLeft size={14} />
            </button>
            <button
              type="button"
              onClick={() => setActiveSheet((s) => Math.max(0, s - 1))}
              disabled={activeSheet === 0}
              title="Previous sheet"
              className="p-1 rounded-md border border-slate-200 bg-white text-slate-600 hover:bg-slate-100 disabled:opacity-40 disabled:cursor-not-allowed transition-colors"
            >
              <ChevronLeft size={14} />
            </button>
            <span className="px-2.5 py-1 text-[11px] font-bold rounded-md bg-emerald-500 text-white whitespace-nowrap">
              {sheets[activeSheet]} ({activeSheet + 1}/{sheets.length})
            </span>
            <button
              type="button"
              onClick={() => setActiveSheet((s) => Math.min(sheets.length - 1, s + 1))}
              disabled={activeSheet === sheets.length - 1}
              title="Next sheet"
              className="p-1 rounded-md border border-slate-200 bg-white text-slate-600 hover:bg-slate-100 disabled:opacity-40 disabled:cursor-not-allowed transition-colors"
            >
              <ChevronRight size={14} />
            </button>
            <button
              type="button"
              onClick={() => setActiveSheet(sheets.length - 1)}
              disabled={activeSheet === sheets.length - 1}
              title="Last sheet"
              className="p-1 rounded-md border border-slate-200 bg-white text-slate-600 hover:bg-slate-100 disabled:opacity-40 disabled:cursor-not-allowed transition-colors"
            >
              <ChevronsRight size={14} />
            </button>
          </div>
        )}
      </div>
      <div className="flex-1 min-h-0 min-w-0 overflow-auto p-4">
        <div 
           className="relative flex-none flex items-center justify-center"
           style={{
             width: tableSize.width ? (rotation % 180 !== 0 ? tableSize.height : tableSize.width) * zoom : 'max-content',
             height: tableSize.height ? (rotation % 180 !== 0 ? tableSize.width : tableSize.height) * zoom : 'max-content',
             transition: 'width 0.2s ease, height 0.2s ease'
           }}
        >
          <div 
            className={annotationWrapper ? "relative" : "absolute left-1/2 top-1/2"}
            style={{
              transform: annotationWrapper 
                ? (zoom !== 1 ? `scale(${zoom})` : 'none')
                : `translate(-50%, -50%) scale(${zoom}) rotate(${rotation}deg)`,
              transformOrigin: 'center center',
              transition: 'transform 0.2s ease'
            }}
          >
            {annotationWrapper ? annotationWrapper(
              <div ref={tableRef} className="w-max bg-white shadow-sm border border-slate-200">
                <table className="w-max text-xs border-collapse">
                  <tbody>
                    {currentRows.map((row, ri) => (
                      <tr key={ri} style={{
                        background: ri === 0 ? '#f1f5f9' : ri % 2 === 0 ? '#ffffff' : '#f8fafc',
                        color: ri === 0 ? '#0f172a' : '#334155',
                        fontWeight: ri === 0 ? 'bold' : 'normal',
                      }}>
                        {(Array.isArray(row) ? row : []).map((cell, ci) => (
                          <td key={ci} className="px-4 py-2 min-w-[120px]" style={{ border: '1px solid #e2e8f0' }}>
                            {cell?.toString() || ''}
                          </td>
                        ))}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            , { cssScale: zoom, zoom: 1 }) : (
              <div ref={tableRef} className="w-max bg-white shadow-sm border border-slate-200">
                <table className="w-max text-xs border-collapse">
                  <tbody>
                    {currentRows.map((row, ri) => (
                      <tr key={ri} style={{
                        background: ri === 0 ? '#f1f5f9' : ri % 2 === 0 ? '#ffffff' : '#f8fafc',
                        color: ri === 0 ? '#0f172a' : '#334155',
                        fontWeight: ri === 0 ? 'bold' : 'normal',
                      }}>
                        {(Array.isArray(row) ? row : []).map((cell, ci) => (
                          <td key={ci} className="px-4 py-2 min-w-[120px]" style={{ border: '1px solid #e2e8f0' }}>
                            {cell?.toString() || ''}
                          </td>
                        ))}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

// ─── MSG Preview ────────────────────────────────────────────────────────────

function MsgPreview({ url, title, ext }) {
  const [msg, setMsg] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    const init = async () => {
      try {
        const response = await fetch(url);
        if (ext === 'eml' || url.split('?')[0].toLowerCase().endsWith('.eml')) {
          const text = await response.text();
          // Basic EML parse
          const subject = text.match(/^Subject: (.*)$/m)?.[1] || 'No Subject';
          const from = text.match(/^From: (.*)$/m)?.[1] || 'Unknown';
          const date = text.match(/^Date: (.*)$/m)?.[1] || '';
          const body = text.split('\n\n').slice(1).join('\n\n');
          setMsg({ subject, from, date, body });
        } else {
          const buffer = await response.arrayBuffer();
          try {
            const MSGReader = (await import('@kenjiuno/msgreader')).default;
            const reader = new MSGReader(buffer);
            const fileData = reader.getFileData();
            if (!fileData) throw new Error('Could not parse MSG file');

            const attachments = (fileData.attachments || []).map((att, index) => {
              let content = att.content;
              if (!content && typeof reader.getAttachment === 'function') {
                const fullAtt = reader.getAttachment(index);
                content = fullAtt?.content || fullAtt?.data;
              }
              return { ...att, content };
            });

            setMsg({
              subject: fileData.subject,
              from: fileData.senderName || fileData.senderEmail,
              date: fileData.creationTime,
              body: fileData.body || fileData.bodyHTML,
              attachments: attachments
            });
          } catch (msgParseErr) {
            // Fallback for EML/HTML/plain-text saved with .msg extension
            const rawText = new TextDecoder('utf-8', { fatal: false }).decode(buffer).replace(/\0/g, '').trim();
            const printable = rawText.replace(/[^\x20-\x7E\r\n\t]/g, '');
            if (rawText.length > 0 && printable.length / rawText.length > 0.65) {
              const subject = rawText.match(/^Subject:\s*(.*)$/m)?.[1] || title || 'Email Message';
              const from = rawText.match(/^From:\s*(.*)$/m)?.[1] || 'Unknown';
              const date = rawText.match(/^Date:\s*(.*)$/m)?.[1] || '';
              const body = rawText.includes('<html') || rawText.includes('<body')
                ? rawText.replace(/<style[\s\S]*?<\/style>/gi, '').replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim()
                : rawText;
              setMsg({ subject, from, date, body });
            } else {
              throw msgParseErr;
            }
          }
        }
        setLoading(false);
      } catch (err) {
        console.error(err);
        setError('Failed to parse email message');
        setLoading(false);
      }
    };
    init();
  }, [url]);

  if (loading) return (
    <div className="flex flex-col items-center justify-center h-full text-slate-500 gap-3">
      <Loader2 className="animate-spin" size={32} />
      <p className="text-sm font-medium">Opening message...</p>
    </div>
  );

  if (error) return <div className="p-8 text-rose-500 font-bold text-sm text-center">{error}</div>;

  return (
    <div className="w-full h-full flex flex-col" style={{ background: '#ffffff', border: '1px solid #e2e8f0' }}>
      <div className="p-6 space-y-3" style={{ background: '#f8fafc', borderBottom: '1px solid #e2e8f0' }}>
        <div className="flex items-center gap-2 mb-2">
          <Mail size={16} style={{ color: '#64748b' }} />
          <span className="text-[10px] font-black uppercase tracking-widest" style={{ color: '#64748b' }}>Email Message Preview</span>
        </div>
        <h1 className="text-lg font-black leading-tight" style={{ color: '#0f172a' }}>{msg.subject}</h1>
        <div className="flex flex-wrap gap-x-6 gap-y-1 text-xs">
          <div className="flex gap-2">
            <span className="font-bold" style={{ color: '#64748b' }}>From:</span>
            <span style={{ color: '#0f172a' }}>{msg.from}</span>
          </div>
          <div className="flex gap-2">
            <span className="font-bold" style={{ color: '#64748b' }}>Date:</span>
            <span style={{ color: '#0f172a' }}>{msg.date}</span>
          </div>
        </div>
      </div>
      <div className="flex-1 overflow-auto custom-scrollbar">
        <div className="p-6 text-sm whitespace-pre-wrap leading-relaxed" style={{ color: '#334155', borderBottom: '1px solid #e2e8f0' }}>
          {msg.body}
        </div>
        {msg.attachments && msg.attachments.length > 0 && (
          <div className="p-6" style={{ background: '#f8fafc', borderTop: '1px solid #e2e8f0' }}>
            <h3 className="text-[10px] font-black uppercase tracking-widest mb-4 flex items-center gap-2" style={{ color: '#475569' }}>
              <Download size={12} /> Attachments ({msg.attachments.length})
            </h3>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {msg.attachments.map((att, i) => (
                <div key={i} className="flex items-center justify-between p-3 rounded-xl transition-all group" style={{ background: '#ffffff', border: '1px solid #e2e8f0' }}>
                  <div className="flex items-center gap-3 overflow-hidden">
                    <div className="p-2 rounded-lg" style={{ background: '#f1f5f9', color: '#475569' }}>
                      <FileText size={16} />
                    </div>
                    <div className="overflow-hidden">
                      <p className="text-xs font-bold truncate" style={{ color: '#0f172a' }}>{att.fileName}</p>
                      <p className="text-[9px] font-medium" style={{ color: '#64748b' }}>{Math.round(att.contentLength / 1024)} KB</p>
                    </div>
                  </div>
                  <Tooltip content="Download Attachment">
                    <button
                      onClick={() => {
                        let content = att.content;
                        if (!content) {
                          alert("Attachment content not available in preview.");
                          return;
                        }
                        const blob = new Blob([content]);
                        const url = URL.createObjectURL(blob);
                        const a = document.createElement('a');
                        a.href = url;
                        a.download = att.fileName;
                        a.click();
                        URL.revokeObjectURL(url);
                      }}
                      className="p-2 rounded-lg transition-all"
                      style={{ color: '#64748b' }}
                      onMouseEnter={e => { e.currentTarget.style.color = '#0f172a'; e.currentTarget.style.background = '#f1f5f9'; }}
                      onMouseLeave={e => { e.currentTarget.style.color = '#64748b'; e.currentTarget.style.background = 'transparent'; }}
                      aria-label="Download Attachment"
                    >
                      <Download size={14} />
                    </button>
                  </Tooltip>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

// ─── OCR Overlay ─────────────────────────────────────────────────────────────

function OcrOverlay({ ocrData, containerRef }) {
  const [visible, setVisible] = useState(true);
  if (!ocrData || !ocrData.length) return null;

  return (
    <>
      <div className="absolute top-3 left-3 z-30 flex gap-2">
        <button
          onClick={() => setVisible(!visible)}
          className="flex items-center gap-2 px-3 py-1.5 rounded-lg border text-[10px] font-black uppercase tracking-widest shadow-lg backdrop-blur-md transition-all"
          style={visible
            ? { backgroundColor: '#111111', borderColor: '#2b2b2b', color: '#ffffff' }
            : { backgroundColor: 'rgba(0,0,0,0.82)', borderColor: 'rgba(255,255,255,0.12)', color: '#a3a3a3' }
          }
        >
          {visible ? <Eye size={12} /> : <EyeOff size={12} />}
          {visible ? 'Hide OCR' : 'Show OCR'}
        </button>
      </div>
      {visible && (
        <div className="absolute inset-0 pointer-events-none z-20">
          {ocrData.map((item, idx) => {
            const coords = item.coordinates?.points || item.points || [];
            if (!coords.length) return null;

            const xs = coords.map(p => p[0]);
            const ys = coords.map(p => p[1]);
            const minX = Math.min(...xs);
            const maxX = Math.max(...xs);
            const minY = Math.min(...ys);
            const maxY = Math.max(...ys);

            return (
              <div
                key={idx}
                className="absolute border border-primary-400/50 bg-primary-400/10 rounded-sm"
                style={{
                  left: `${minX}%`,
                  top: `${minY}%`,
                  width: `${maxX - minX}%`,
                  height: `${maxY - minY}%`,
                }}
                title={item.text}
              />
            );
          })}
        </div>
      )}
    </>
  );
}

// ─── Office document "download card" ─────────────────────────────────────────

const OFFICE_META = {
  doc: { label: 'Word Document', Icon: FileText, color: '#2b579a' },
  docx: { label: 'Word Document', Icon: FileText, color: '#2b579a' },
  pt: { label: 'PowerPoint', Icon: File, color: '#d04a02' },
  pptx: { label: 'PowerPoint', Icon: File, color: '#d04a02' },
  odt: { label: 'OpenDocument Text', Icon: FileText, color: '#1565c0' },
  ods: { label: 'OpenDocument Sheet', Icon: FileSpreadsheet, color: '#1b5e20' },
  rtf: { label: 'Rich Text File', Icon: FileText, color: '#6a1b9a' },
};

function OfficeCard({ ext, title, downloadUrl }) {
  const meta = OFFICE_META[ext] || { label: ext.toUpperCase() + ' File', Icon: File, color: '#334155' };
  const { label, Icon, color } = meta;
  return (
    <div className="flex flex-col items-center justify-center h-full p-8 text-center" style={{ color: '#0f172a' }}>
      <div className="w-24 h-24 rounded-3xl flex items-center justify-center shadow-sm mb-6"
        style={{ background: '#f1f5f9', border: '2px solid #e2e8f0' }}>
        <Icon size={44} style={{ color: color === '#ffffff' ? '#334155' : color }} />
      </div>
      <p className="font-black text-lg mb-1" style={{ color: '#0f172a' }}>{title}</p>
      <p className="text-sm font-medium mb-6" style={{ color: '#a3a3a3' }}>{label} — In-browser preview not available for this type</p>
      <a href={downloadUrl} download
        className="inline-flex items-center gap-2 px-6 py-3 rounded-xl text-sm font-black shadow-lg hover:opacity-90 transition-all active:scale-95"
        style={{ background: '#111111', color: '#ffffff' }}>
        <Download size={16} />
        Download to View
      </a>
    </div>
  );
}

// ─── Word renderer ────────────────────────────────────────────────────────────

function DocxPreview({ url, title, page = 1, continuousScroll = true, onLoadSuccess, rotation = 0, zoom = 1, annotationWrapper }) {
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const containerRef = useRef(null);
  const scrollContainerRef = useRef(null);
  const [sections, setSections] = useState([]);
  const [docSize, setDocSize] = useState({ width: 0, height: 0 });
  const [baseScale, setBaseScale] = useState(1);

  const updateDocSize = useCallback(() => {
    if (!containerRef.current) return;
    const wrapper = containerRef.current.querySelector('.docx-wrapper') || containerRef.current;
    if (wrapper) {
      const w = wrapper.scrollWidth || wrapper.offsetWidth || 800;
      const h = wrapper.scrollHeight || wrapper.offsetHeight || 1000;
      if (w > 0 && h > 0) {
        setDocSize({ width: w, height: h });
        
        const scrollContainer = scrollContainerRef.current;
        if (scrollContainer) {
          const availableWidth = scrollContainer.clientWidth - 48; // padding
          const constrainedParent = scrollContainer.closest('.flex-1.overflow-auto') || scrollContainer.parentElement;
          const availableHeight = constrainedParent ? constrainedParent.clientHeight - 48 : (window.innerHeight - 250);
          
          const isRotated = (rotation || 0) % 180 !== 0;
          const visualWidth = isRotated ? h : w;
          const visualHeight = isRotated ? w : h;
          
          if (visualWidth > 0 && visualHeight > 0) {
            const scaleX = availableWidth / visualWidth;
            const scaleY = availableHeight / visualHeight;
            // The user explicitly requested landscape word documents to fill the vertical area
            setBaseScale(isRotated ? Math.max(scaleX, scaleY) : scaleX);
          }
        }
      }
    }
  }, [rotation]);

  useEffect(() => {
    let isMounted = true;
    setLoading(true);
    setError('');
    fetch(url)
      .then(async (res) => {
        if (!res.ok) throw new Error('Failed to load Word document file.');
        const arrayBuffer = await res.arrayBuffer();
        if (isMounted && containerRef.current) {
          containerRef.current.innerHTML = '';
          await docx.renderAsync(arrayBuffer, containerRef.current, null, {
            className: "docx",
            inWrapper: true,
            ignoreWidth: false,
            ignoreHeight: false,
            breakPages: true,
            useBase64URL: true,
          });
          
          const wrapper = containerRef.current.querySelector('.docx-wrapper');
          if (wrapper) {
            wrapper.style.background = 'transparent';
            wrapper.style.padding = '0';
          }

          const domSections = Array.from(containerRef.current.querySelectorAll('section'));
          
          // Inject page labels and override styles to match PDF viewer
          domSections.forEach((sec, idx) => {
            sec.style.boxShadow = '0 4px 6px -1px rgb(0 0 0 / 0.1), 0 2px 4px -2px rgb(0 0 0 / 0.1)';
            sec.style.marginBottom = '24px';
            const label = document.createElement('div');
            label.className = 'docx-page-label text-[11px] font-bold text-slate-400 mb-2 mt-4 text-center tracking-widest uppercase';
            label.innerText = `Page ${idx + 1} / ${domSections.length}`;
            sec.parentNode.insertBefore(label, sec);
          });

          if (isMounted) {
            setSections(domSections);
            if (onLoadSuccess) {
              onLoadSuccess({ numPages: domSections.length || 1 });
            }
            setTimeout(() => {
              if (isMounted) updateDocSize();
            }, 50);
          }
        }
        if (isMounted) setLoading(false);
      })
      .catch((err) => {
        console.error('Word rendering error:', err);
        if (isMounted) {
          setError('Failed to render Word document inline.');
          setLoading(false);
        }
      });
    return () => {
      isMounted = false;
    };
  }, [url]);

  useEffect(() => {
    if (!sections.length) return;
    sections.forEach((sec, idx) => {
      const label = sec.previousElementSibling;
      if (continuousScroll) {
        sec.style.display = '';
        if (label && label.classList.contains('docx-page-label')) {
          label.style.display = '';
        }
      } else {
        sec.style.display = (idx === page - 1) ? '' : 'none';
        if (label && label.classList.contains('docx-page-label')) {
          label.style.display = 'none';
        }
      }
    });
    setTimeout(() => {
      updateDocSize();
    }, 50);
  }, [page, continuousScroll, sections, updateDocSize]);

  // Use ResizeObserver to update baseScale when panel resizes
  useEffect(() => {
    if (!scrollContainerRef.current) return;
    const observer = new ResizeObserver(() => updateDocSize());
    observer.observe(scrollContainerRef.current);
    return () => observer.disconnect();
  }, [updateDocSize]);

  // Drag to pan functionality
  const startPos = useRef({ x: 0, y: 0 });
  const scrollPos = useRef({ left: 0, top: 0 });

  const handleMouseDown = (e) => {
    if (zoom <= 1 || !scrollContainerRef.current) return;
    e.preventDefault(); // prevents native drag behavior
    
    const container = scrollContainerRef.current;
    startPos.current = { x: e.clientX, y: e.clientY };
    scrollPos.current = { left: container.scrollLeft, top: container.scrollTop };
    container.style.cursor = 'grabbing';
    
    const handleMouseMove = (moveEvent) => {
      moveEvent.preventDefault();
      const dx = moveEvent.clientX - startPos.current.x;
      const dy = moveEvent.clientY - startPos.current.y;
      container.scrollLeft = scrollPos.current.left - dx;
      container.scrollTop = scrollPos.current.top - dy;
    };
    
    const handleMouseUp = () => {
      if (scrollContainerRef.current) {
        scrollContainerRef.current.style.cursor = zoom > 1 ? 'grab' : 'auto';
      }
      window.removeEventListener('mousemove', handleMouseMove);
      window.removeEventListener('mouseup', handleMouseUp);
    };
    
    window.addEventListener('mousemove', handleMouseMove, { passive: false });
    window.addEventListener('mouseup', handleMouseUp);
  };

  useEffect(() => {
    if (scrollContainerRef.current) {
      scrollContainerRef.current.style.cursor = zoom > 1 ? 'grab' : 'auto';
    }
  }, [zoom]);


  const isRotated = (rotation || 0) % 180 !== 0;
  const effectiveZoom = (zoom || 1) * baseScale;
  const layoutWidth = docSize.width ? (isRotated ? docSize.height : docSize.width) * effectiveZoom : null;
  const layoutHeight = docSize.height ? (isRotated ? docSize.width : docSize.height) * effectiveZoom : null;

  return (
    <div className="relative w-full h-full flex flex-col bg-white overflow-hidden">
      {loading && (
        <div className="absolute inset-0 flex items-center justify-center bg-white/80 z-10">
          <Loader2 className="animate-spin text-primary-600" size={24} />
          <span className="ml-2 text-xs font-semibold text-slate-500">Rendering Word Document...</span>
        </div>
      )}
      {error && (
        <div className="absolute inset-0 flex items-center justify-center p-4 text-center z-10">
          <span className="text-rose-500 font-bold text-sm">{error}</span>
        </div>
      )}
      <div 
        id="pdf-scroll-container"
        ref={scrollContainerRef}
        className="flex-1 overflow-auto bg-slate-50 custom-scrollbar relative flex flex-col py-6"
        style={{ minHeight: '100%' }}
        onMouseDown={handleMouseDown}
      >
        <div className="flex-1 min-h-0"></div>
        <div className="shrink-0 flex flex-col mx-auto items-center">
          <div 
            style={{
              width: layoutWidth ? `${layoutWidth}px` : 'auto',
              height: layoutHeight ? `${layoutHeight}px` : 'auto',
              position: 'relative',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              flexShrink: 0
            }}
          >
            <div
              style={{
                position: annotationWrapper ? 'relative' : (isRotated ? 'absolute' : 'relative'),
                left: annotationWrapper ? 'auto' : (isRotated ? '50%' : 'auto'),
                top: annotationWrapper ? 'auto' : (isRotated ? '50%' : 'auto'),
                transform: annotationWrapper 
                  ? (effectiveZoom !== 1 ? `scale(${effectiveZoom})` : 'none')
                  : (isRotated 
                    ? `translate(-50%, -50%) scale(${effectiveZoom}) rotate(${rotation}deg)` 
                    : (rotation ? `scale(${effectiveZoom}) rotate(${rotation}deg)` : (effectiveZoom !== 1 ? `scale(${effectiveZoom})` : 'none'))),
                transformOrigin: 'center center',
                transition: 'transform 0.2s ease'
              }}
            >
              {annotationWrapper ? annotationWrapper(
                <div
                  ref={containerRef}
                  className="docx-preview-container"
                  style={{ 
                    width: docSize.width ? `${docSize.width}px` : 'auto',
                    height: docSize.height ? `${docSize.height}px` : 'auto',
                  }}
                />
              , { cssScale: effectiveZoom, zoom: 1 }) : (
                <div
                  ref={containerRef}
                  className="docx-preview-container"
                  style={{ 
                    width: docSize.width ? `${docSize.width}px` : 'auto',
                    height: docSize.height ? `${docSize.height}px` : 'auto',
                  }}
                />
              )}
            </div>
          </div>
        </div>
        <div className="flex-1 min-h-0"></div>
      </div>
    </div>
  );
}

// ─── CSV renderer ─────────────────────────────────────────────────────────────

function CsvPreview({ url, title }) {
  const [rows, setRows] = useState(null);
  const [error, setError] = useState('');

  useEffect(() => {
    fetch(url)
      .then(r => r.text())
      .then(text => {
        const lines = text.trim().split('\n');
        const parsed = lines.map(line => {
          const cols = [];
          let cur = '', inQ = false;
          for (let i = 0; i < line.length; i++) {
            const c = line[i];
            if (c === '"') { inQ = !inQ; continue; }
            if (c === ',' && !inQ) { cols.push(cur.trim()); cur = ''; continue; }
            cur += c;
          }
          cols.push(cur.trim());
          return cols;
        });
        setRows(parsed);
      })
      .catch(() => setError('Could not load CSV preview'));
  }, [url]);

  if (error) return <div className="p-8 text-rose-500 font-bold text-sm text-center">{error}</div>;
  if (!rows) return <div className="p-8 text-slate-500 text-sm text-center animate-pulse">Loading CSV…</div>;

  const [header, ...data] = rows;
  return (
    <div className="w-full h-full min-h-0 min-w-0 flex flex-col" style={{ background: '#ffffff', border: '1px solid #e2e8f0' }}>
      <div className="px-3 py-2 flex items-center gap-2 flex-shrink-0" style={{ background: '#f8fafc', borderBottom: '1px solid #e2e8f0' }}>
        <FileSpreadsheet size={14} className="text-emerald-500" />
        <span className="text-[10px] font-black uppercase tracking-widest" style={{ color: '#64748b' }}>{title} · {data.length} rows</span>
      </div>
      <div className="flex-1 min-h-0 min-w-0 overflow-auto">
        <table className="w-max min-w-full text-xs border-collapse">
          <thead>
            <tr className="sticky top-0" style={{ background: '#f1f5f9', color: '#0f172a' }}>
              {header.map((h, i) => (
                <th key={i} className="px-3 py-2 text-left font-black text-[10px] uppercase tracking-widest whitespace-nowrap" style={{ borderBottom: '2px solid #cbd5e1', color: '#475569' }}>{h || `Col ${i + 1}`}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {data.map((row, ri) => (
              <tr key={ri} style={{ background: ri % 2 === 0 ? '#ffffff' : '#f8fafc' }}>
                {header.map((_, ci) => (
                  <td key={ci} className="px-3 py-1.5 font-medium whitespace-nowrap" style={{ color: '#334155', borderBottom: '1px solid #e2e8f0' }}>{row[ci] ?? ''}</td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}



// ─── Plain-text renderer ──────────────────────────────────────────────────────

function TextPreview({ url, title, ext }) {
  const [content, setContent] = useState(null);
  const [error, setError] = useState('');

  useEffect(() => {
    fetch(url)
      .then(r => r.text())
      .then(setContent)
      .catch(() => setError('Could not load file preview'));
  }, [url]);

  const isCode = ['json', 'xml', 'html', 'htm', 'md'].includes(ext);

  if (error) return <div className="p-8 text-rose-500 font-bold text-sm text-center">{error}</div>;
  if (content === null) return <div className="p-8 text-slate-500 text-sm text-center animate-pulse">Loading…</div>;

  return (
    <div className="w-full h-full flex flex-col" style={{ background: '#ffffff', border: '1px solid #e2e8f0' }}>
      <div className="px-3 py-2 flex items-center gap-2 flex-shrink-0" style={{ background: '#f8fafc', borderBottom: '1px solid #e2e8f0' }}>
        <Code2 size={14} style={{ color: '#64748b' }} />
        <span className="text-[10px] font-black uppercase tracking-widest" style={{ color: '#64748b' }}>{title}</span>
      </div>
      <div className="flex-1 overflow-auto custom-scrollbar">
        <pre className="p-4 text-xs leading-relaxed h-full whitespace-pre-wrap break-words"
          style={isCode
            ? { background: '#0f172a', color: '#38bdf8', border: '1px solid #334155' }
            : { background: '#f8fafc', color: '#334155', border: '1px solid #e2e8f0' }
          }>
          {content}
        </pre>
      </div>
    </div>
  );
}

const getPdfjsAssetsUrls = () => {
  let base = window.location.pathname;
  if (base.endsWith('.html')) {
    base = base.substring(0, base.lastIndexOf('/') + 1);
  }
  if (!base.endsWith('/')) {
    base += '/';
  }
  const baseHref = window.location.origin + base;
  return {
    cMapUrl: new URL('./cmaps/', baseHref).toString(),
    standardFontDataUrl: new URL('./standard_fonts/', baseHref).toString(),
    wasmUrl: new URL('./pdfjs-wasm/', baseHref).toString(),
  };
};

// ─── Custom PDF Viewer ────────────────────────────────────────────────────────
function CustomPdfViewer({ url, title, zoom, rotation, page, continuousScroll, onRenderSuccess, onLoadSuccess, annotationWrapper }) {
  const [pdf, setPdf] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [pages, setPages] = useState([]);

  useEffect(() => {
    let active = true;
    const loadPdf = async () => {
      try {
        setLoading(true);
        const assets = getPdfjsAssetsUrls();
        const loadingTask = pdfjsLib.getDocument({
          url,
          isOffscreenCanvasSupported: false,
          cMapUrl: assets.cMapUrl,
          cMapPacked: true,
          standardFontDataUrl: assets.standardFontDataUrl,
          wasmUrl: assets.wasmUrl
        });
        const loadedPdf = await loadingTask.promise;
        if (!active) return;
        setPdf(loadedPdf);
        if (onLoadSuccess) {
          onLoadSuccess({ numPages: loadedPdf.numPages });
        }
        const pageArr = [];
        for (let i = 1; i <= loadedPdf.numPages; i++) {
          pageArr.push(i);
        }
        setPages(pageArr);
      } catch (err) {
        console.error('PDF Load Error:', err);
        if (active) setError('Failed to load PDF');
      } finally {
        if (active) setLoading(false);
      }
    };
    loadPdf();
    return () => { active = false; };
  }, [url]);

  if (loading) return (
    <div className="flex flex-col items-center justify-center h-full text-slate-500 gap-3">
      <Loader2 className="animate-spin" size={32} />
      <p className="text-sm font-medium">Loading PDF...</p>
    </div>
  );

  if (error) return <div className="p-8 text-rose-500 font-bold text-sm text-center">{error}</div>;

  // If continuousScroll is true, render all pages. Otherwise, render only the requested page.
  const pagesToRender = continuousScroll ? pages : ((page && page >= 1 && page <= pages.length) ? [page] : pages);

  return (
    <div className="w-fit mx-auto flex flex-col items-center gap-4 p-4" style={annotationWrapper ? {} : { minHeight: '100%' }}>
      {pagesToRender.map(pageNum => (
        <div key={pageNum} className="flex flex-col items-center w-full">
          {continuousScroll && (
            <div className="text-[11px] font-bold text-slate-400 mb-2 mt-4 text-center tracking-widest uppercase">
              Page {pageNum} / {pages.length}
            </div>
          )}
          <PdfPage pdf={pdf} pageNum={pageNum} zoom={zoom} rotation={rotation} onRenderSuccess={pageNum === (page || 1) ? onRenderSuccess : undefined} annotationWrapper={annotationWrapper} />
        </div>
      ))}
    </div>
  );
}

function PdfPage({ pdf, pageNum, zoom, rotation, onRenderSuccess, annotationWrapper }) {
  const canvasRef = useRef(null);
  const renderTaskRef = useRef(null);
  const [containerWidth, setContainerWidth] = useState(0);

  // Monitor scroll container width changes (window resize, sidebar toggle, split panes)
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const scrollContainer = canvas.closest('#pdf-scroll-container');
    if (!scrollContainer) return;

    let resizeTimer = null;
    const updateWidth = () => {
      const w = scrollContainer.clientWidth;
      if (w > 0) {
        setContainerWidth(prev => (Math.abs(prev - w) > 2 ? w : prev));
      }
    };
    updateWidth();

    const resizeObserver = new ResizeObserver(() => {
      if (resizeTimer) clearTimeout(resizeTimer);
      resizeTimer = setTimeout(updateWidth, 100);
    });
    resizeObserver.observe(scrollContainer);

    return () => {
      if (resizeTimer) clearTimeout(resizeTimer);
      resizeObserver.disconnect();
    };
  }, []);

  // Re-render when devicePixelRatio changes (e.g. dragging browser between displays)
  useEffect(() => {
    const dpr = window.devicePixelRatio || 1;
    const mediaQuery = window.matchMedia(`(resolution: ${dpr}dppx)`);
    const handleDprChange = () => {
      setContainerWidth(w => w ? w + 0.0001 : 1);
    };
    try {
      mediaQuery.addEventListener('change', handleDprChange);
      return () => mediaQuery.removeEventListener('change', handleDprChange);
    } catch {
      // Fallback for older browsers
    }
  }, []);

  useEffect(() => {
    let active = true;

    const renderPage = async () => {
      // Cancel any ongoing render task before starting a new one
      if (renderTaskRef.current) {
        try {
          renderTaskRef.current.cancel();
          await renderTaskRef.current.promise;
        } catch {
          // ignore RenderingCancelledException
        }
      }

      if (!active || !pdf) return;

      try {
        const page = await pdf.getPage(pageNum);
        if (!active) return;

        const canvas = canvasRef.current;
        if (!canvas) return;

        let baseScale = 1.5;
        // If annotationWrapper is present, AnnotationLayer handles CSS rotation. 
        // Always respect native PDF rotation if annotationWrapper handles CSS rotation.
        // If there's no wrapper, canvas must handle both native + manual rotation.
        const pdfNativeRotation = page.rotate || 0;
        const cssRotation = annotationWrapper ? (rotation || 0) : 0;
        const canvasRotation = annotationWrapper ? undefined : (pdfNativeRotation + (rotation || 0));
        
        const unscaledViewport = page.getViewport(canvasRotation !== undefined ? { scale: 1, rotation: canvasRotation } : { scale: 1 });
        const scrollContainer = canvas.closest('#pdf-scroll-container');
        
        if (scrollContainer) {
          // Use full clientWidth minus container padding (32px) to keep canvas width consistent
          const availableWidth = Math.max(200, (containerWidth || scrollContainer.clientWidth) - 32);
          
          // Constrained parent height fallback
          const constrainedParent = scrollContainer.closest('.flex-1.overflow-auto') || scrollContainer.parentElement;
          const availableHeight = Math.max(200, (scrollContainer.clientHeight || (constrainedParent ? constrainedParent.clientHeight : (window.innerHeight - 250))) - 48);
          
          if (availableWidth > 0 && availableHeight > 0) {
            const isCssRotated = cssRotation % 180 !== 0;
            const visibleWidth = isCssRotated ? unscaledViewport.height : unscaledViewport.width;
            const visibleHeight = isCssRotated ? unscaledViewport.width : unscaledViewport.height;
            
            const isPageRotated = ((rotation || 0) % 180 !== 0);
            const scaleX = availableWidth / visibleWidth;
            const scaleY = availableHeight / visibleHeight;
            
            // When document is rotated (landscape), scale to fit both width and height cleanly
            // so the full document is visible and never cut off at the top or bottom
            baseScale = isPageRotated ? Math.min(scaleX, Math.max(0.4, scaleY)) : scaleX;
          }
        }

        const viewport = page.getViewport(canvasRotation !== undefined ? { scale: baseScale * (zoom || 1), rotation: canvasRotation } : { scale: baseScale * (zoom || 1) });

        // High-DPI / Retina & Supersampling rendering:
        // Use devicePixelRatio or at least 2.0 to ensure maximum sharpness for small fonts, table numbers, and high-res scans.
        const dpr = window.devicePixelRatio || 1;
        let outputScale = Math.max(dpr, 2);

        const cssWidth = Math.floor(viewport.width);
        const cssHeight = Math.floor(viewport.height);

        // Cap backing canvas buffer to safe GPU limits (4096px) to prevent GPU memory exhaustion
        const maxDimension = Math.max(cssWidth, cssHeight);
        if (maxDimension * outputScale > 4096) {
          outputScale = Math.max(1, 4096 / maxDimension);
        }

        canvas.width = Math.floor(cssWidth * outputScale);
        canvas.height = Math.floor(cssHeight * outputScale);
        canvas.style.width = `${cssWidth}px`;
        canvas.style.height = `${cssHeight}px`;

        const context = canvas.getContext('2d', { alpha: false });
        if (context) {
          context.fillStyle = '#ffffff';
          context.fillRect(0, 0, canvas.width, canvas.height);
          context.imageSmoothingEnabled = true;
          context.imageSmoothingQuality = 'high';
        }

        const transform = outputScale !== 1 ? [outputScale, 0, 0, outputScale, 0, 0] : null;

        const renderContext = {
          canvasContext: context,
          transform: transform,
          viewport: viewport,
          intent: 'display',
          renderInteractiveForms: true
        };

        const renderTask = page.render(renderContext);
        renderTaskRef.current = renderTask;
        await renderTask.promise;

        if (renderTaskRef.current === renderTask) {
          renderTaskRef.current = null;
        }

        if (active && onRenderSuccess) onRenderSuccess();
      } catch (err) {
        if (err?.name !== 'RenderingCancelledException') {
          console.error(`Page ${pageNum} render error:`, err);
        }
      }
    };

    renderPage();

    return () => {
      active = false;
      if (renderTaskRef.current) {
        renderTaskRef.current.cancel();
      }
    };
  }, [pdf, pageNum, zoom, rotation, containerWidth]);

  const pageContent = (
    <div id={`pdf-page-${pageNum}`} className="bg-white shadow-md relative overflow-hidden" style={{ width: 'fit-content' }}>
      <canvas ref={canvasRef} className="block" />
    </div>
  );

  return annotationWrapper ? annotationWrapper(pageContent, { pageNum }) : pageContent;
}

// ─── Main component ───────────────────────────────────────────────────────────

const DocumentPreview = memo(function DocumentPreview({
  fileUrl,
  title = 'Document',
  ext: explicitExt,
  ocrData,
  emailSubject,
  emailBody,
  className = '',
  activeTab: controlledActiveTab,
  onChangeTab,
  zoom,
  rotation = 0,
  page,
  onLoadSuccess,
  onRenderSuccess,
  annotationWrapper,
  continuousScroll
}) {
  const [localActiveTab, setLocalActiveTab] = useState('file');
  const activeTab = controlledActiveTab !== undefined ? controlledActiveTab : localActiveTab;
  const setActiveTab = onChangeTab !== undefined ? onChangeTab : setLocalActiveTab;

  useEffect(() => {
    setActiveTab('file');
  }, [fileUrl, emailSubject]);

  const normalized = useMemo(() => normalizeUrl(fileUrl), [fileUrl]);
  const containerRef = useRef(null);
  const ext = useMemo(() => {
    if (explicitExt) {
      return String(explicitExt).toLowerCase().trim();
    }
    return getCleanExtension(normalized);
  }, [normalized, explicitExt]);
  const isEmailBodyFile = ext === 'txt' && (
    /^email[-_\s]?body/i.test(String(title || '').trim()) ||
    /[-_\s]body\.txt$/i.test(String(title || '').trim())
  );
  const hasEmail = !isEmailBodyFile && !!(emailSubject || emailBody);

  useEffect(() => {
    if (ext !== 'pdf' && onRenderSuccess) {
      onRenderSuccess();
    }
  }, [ext, onRenderSuccess]);

  // Reset scroll container position when rotation changes so top of rotated document is always visible
  useEffect(() => {
    if (containerRef.current) {
      containerRef.current.scrollTop = 0;
      containerRef.current.scrollLeft = 0;
    }
  }, [rotation]);

  // Drag to pan functionality
  const startPos = useRef({ x: 0, y: 0 });
  const scrollPos = useRef({ left: 0, top: 0 });

  const handleMouseDown = (e) => {
    if (zoom <= 1 || !containerRef.current) return;
    e.preventDefault();
    
    const container = containerRef.current;
    startPos.current = { x: e.clientX, y: e.clientY };
    scrollPos.current = { left: container.scrollLeft, top: container.scrollTop };
    container.style.cursor = 'grabbing';
    
    const handleMouseMove = (moveEvent) => {
      moveEvent.preventDefault();
      const dx = moveEvent.clientX - startPos.current.x;
      const dy = moveEvent.clientY - startPos.current.y;
      container.scrollLeft = scrollPos.current.left - dx;
      container.scrollTop = scrollPos.current.top - dy;
    };
    
    const handleMouseUp = () => {
      if (containerRef.current) {
        containerRef.current.style.cursor = zoom > 1 ? 'grab' : 'auto';
      }
      window.removeEventListener('mousemove', handleMouseMove);
      window.removeEventListener('mouseup', handleMouseUp);
    };
    
    window.addEventListener('mousemove', handleMouseMove, { passive: false });
    window.addEventListener('mouseup', handleMouseUp);
  };

  useEffect(() => {
    if (containerRef.current && (ext === 'pdf' || IMAGE_EXTS.has(ext))) {
      containerRef.current.style.cursor = zoom > 1 ? 'grab' : 'auto';
    }
  }, [zoom, ext]);


  const renderEmailView = () => {
    return (
      <div className="p-6 space-y-3 h-full flex flex-col overflow-hidden" style={{ background: '#ffffff', border: '1px solid #e2e8f0' }}>
        <div className="flex items-center gap-2 mb-2 flex-shrink-0">
          <Mail size={16} style={{ color: '#64748b' }} />
          <span className="text-[10px] font-black uppercase tracking-widest" style={{ color: '#64748b' }}>Email Message Context</span>
        </div>
        <h1 className="text-sm font-black leading-tight border-b border-slate-200 pb-3 flex-shrink-0" style={{ color: '#0f172a' }}>{emailSubject || '(No Subject)'}</h1>
        <div className="flex-1 overflow-auto custom-scrollbar p-6 text-xs whitespace-pre-wrap leading-relaxed rounded-xl font-mono" style={{ background: '#f8fafc', color: '#0f172a', border: '1px solid #e2e8f0' }}>
          {emailBody || '(No body content)'}
        </div>
      </div>
    );
  };

  const renderFileView = () => {
    if (!normalized) {
      return (
        <div className={`flex flex-col items-center justify-center text-center p-8 ${className}`} style={{ background: '#ffffff', border: '1px solid #e2e8f0', minHeight: '200px' }}>
          <FileText size={44} className="mb-4" style={{ color: '#a3a3a3' }} />
          <p className="font-bold text-lg" style={{ color: '#0f172a' }}>{title}</p>
          <p className="text-sm mt-2" style={{ color: '#a3a3a3' }}>No file attached.</p>
        </div>
      );
    }

    // ── PDF ────────────────────────────────────────────────────────────────────
    if (ext === 'pdf') {
      return (
        <div 
          className="relative w-full h-full overflow-auto flex flex-col p-4 sm:p-6" 
          id="pdf-scroll-container" 
          ref={containerRef} 
          style={{ background: '#f8fafc', border: '1px solid #e2e8f0', minHeight: '100%' }}
          onMouseDown={handleMouseDown}
        >
          <div className="shrink-0 flex flex-col m-auto items-center">
            <CustomPdfViewer url={normalized} title={title} zoom={zoom} rotation={rotation} page={page} continuousScroll={continuousScroll} onLoadSuccess={onLoadSuccess} onRenderSuccess={onRenderSuccess} annotationWrapper={annotationWrapper} />
          </div>
        </div>
      );
    }

    // ── Images & Handwritten ──────────────────────────────────────────────────
    if (IMAGE_EXTS.has(ext)) {
      return (
        <div 
          id="pdf-scroll-container"
          className="relative w-full h-full overflow-auto flex flex-col p-4 sm:p-6" 
          ref={containerRef} 
          style={{ background: '#f8fafc', minHeight: '100%' }}
          onMouseDown={handleMouseDown}
        >
          <div className="shrink-0 flex flex-col m-auto items-center">
            {annotationWrapper ? annotationWrapper(
              <ImageRotator url={normalized} title={title} rotation={0} cssRotation={rotation} isEditMode={true} zoom={zoom} ocrData={ocrData} />
            ) : (
              <ImageRotator url={normalized} title={title} rotation={rotation} cssRotation={rotation} isEditMode={false} zoom={zoom} ocrData={ocrData} />
            )}
          </div>
        </div>
      );
    }

    if (EXCEL_EXTS.has(ext)) {
      return (
        <div className="w-full h-full rounded-xl overflow-hidden" style={{ border: '1px solid rgba(255,255,255,0.10)' }}>
          <ExcelPreview url={normalized} title={title} zoom={zoom} rotation={rotation} annotationWrapper={annotationWrapper} />
        </div>
      );
    }

    if (DOCX_EXTS.has(ext)) {
      return (
        <div className="w-full h-full rounded-xl overflow-hidden" style={{ border: '1px solid rgba(255,255,255,0.10)' }}>
          <DocxPreview url={normalized} title={title} page={page} continuousScroll={continuousScroll} onLoadSuccess={onLoadSuccess} rotation={rotation} zoom={zoom} annotationWrapper={annotationWrapper} />
        </div>
      );
    }

    // ── MSG / Email ───────────────────────────────────────────────────────────
    if (MSG_EXTS.has(ext)) {
      return (
        <div className="w-full h-full rounded-xl overflow-hidden" style={{ border: '1px solid rgba(255,255,255,0.10)' }}>
          <MsgPreview url={normalized} title={title} ext={ext} />
        </div>
      );
    }

    // ── CSV ───────────────────────────────────────────────────────────────────
    if (CSV_EXTS.has(ext)) {
      return (
        <div className="w-full h-full rounded-xl overflow-hidden" style={{ border: '1px solid rgba(255,255,255,0.10)' }}>
          <CsvPreview url={normalized} title={title} />
        </div>
      );
    }

    // ── Plain text / code ─────────────────────────────────────────────────────
    if (TEXT_EXTS.has(ext)) {
      return (
        <div className="w-full h-full rounded-xl overflow-hidden" style={{ border: '1px solid rgba(255,255,255,0.10)' }}>
          <TextPreview url={normalized} title={title} ext={ext} />
        </div>
      );
    }

    if (ext === 'docx') {
      return (
        <div className="w-full h-full rounded-xl overflow-hidden" style={{ border: '1px solid rgba(255,255,255,0.10)' }}>
          <DocxPreview url={normalized} title={title} page={page} continuousScroll={continuousScroll} onLoadSuccess={onLoadSuccess} rotation={rotation} zoom={zoom} annotationWrapper={annotationWrapper} />
        </div>
      );
    }

    if (OFFICE_EXTS.has(ext)) {
      return (
        <div className="w-full h-full rounded-xl flex items-center justify-center" style={{ border: '1px solid rgba(255,255,255,0.10)', background: '#ffffff', border: '1px solid #e2e8f0' }}>
          <OfficeCard ext={ext} title={title} downloadUrl={normalized} />
        </div>
      );
    }

    // ── Unknown fallback ──────────────────────────────────────────────────────
    return (
      <div className="flex flex-col items-center justify-center text-center p-8 w-full h-full" style={{ background: '#ffffff', border: '1px solid #e2e8f0', border: '1px solid rgba(255,255,255,0.10)', borderRadius: '12px' }}>
        <File size={44} className="mb-4" style={{ color: '#a3a3a3' }} />
        <p className="font-bold text-lg mb-1" style={{ color: '#0f172a' }}>{title}</p>
        <div className="flex gap-3 mt-6">
          <a href={normalized} target="_blank" rel="noopener noreferrer"
            className="inline-flex items-center gap-2 px-4 py-2 rounded-xl shadow-sm text-xs font-bold transition-all hover:opacity-90"
            style={{ backgroundColor: '#0f172a', color: '#ffffff', border: '1px solid #0f172a', textDecoration: 'none' }}>
            <ExternalLink size={14} /> View
          </a>
          <a href={normalized} download
            className="inline-flex items-center gap-2 px-4 py-2 rounded-xl shadow-md text-xs font-bold transition-all hover:opacity-90"
            style={{ backgroundColor: '#2563eb', color: '#ffffff', textDecoration: 'none' }}>
            <Download size={14} /> Download
          </a>
        </div>
      </div>
    );
  };

  if (hasEmail) {
    return (
      <div className={`w-full h-full flex flex-col rounded-xl overflow-hidden ${className}`} style={{ border: '1px solid #e2e8f0' }}>
        {/* Tab switcher */}
        <div className="px-4 py-2 flex items-center justify-start gap-2 flex-shrink-0" style={{ background: '#f1f5f9', borderBottom: '1px solid #e2e8f0' }}>
          <button
            onClick={() => setActiveTab('file')}
            className="px-3 py-1.5 rounded-lg text-[10px] font-black uppercase tracking-wider transition-all"
            style={activeTab === 'file'
              ? { background: '#ffffff', color: '#0f172a', border: '1px solid #cbd5e1', boxShadow: '0 1px 2px rgba(0,0,0,0.05)' }
              : { background: 'transparent', color: '#475569' }
            }
          >
            Attachment File
          </button>
          <button
            onClick={() => setActiveTab('email')}
            className="px-3 py-1.5 rounded-lg text-[10px] font-black uppercase tracking-wider transition-all"
            style={activeTab === 'email'
              ? { background: '#ffffff', color: '#0f172a', border: '1px solid #cbd5e1', boxShadow: '0 1px 2px rgba(0,0,0,0.05)' }
              : { background: 'transparent', color: '#475569' }
            }
          >
            Email Context
          </button>
        </div>
        {/* Tab content */}
        <div className="flex-1 min-h-0 bg-slate-50">
          {activeTab === 'email' ? renderEmailView() : renderFileView()}
        </div>
      </div>
    );
  }

  return (
    <div className={`w-full h-full ${className}`}>
      {renderFileView()}
    </div>
  );
});

export default DocumentPreview;

