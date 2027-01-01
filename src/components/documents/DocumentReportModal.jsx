import React, { useMemo, useState } from 'react';
import * as htmlToImage from 'html-to-image';
import { PDFDocument } from 'pdf-lib';
import { createPortal } from 'react-dom';
import { Download, Printer, X, ChevronDown, ChevronUp, CheckCircle, Clock, Zap, FileText, Building2, UserCircle2, Landmark, PackageSearch, Receipt, Calculator, Banknote, FileSearch, RotateCw } from 'lucide-react';
import { motion, AnimatePresence } from 'framer-motion';

// --- Helpers ---
function humanise(key) {
  return String(key || '')
    .replace(/([a-z])([A-Z])/g, '$1 $2')
    .split(/[_.\s]+/)
    .map(w => w.charAt(0).toUpperCase() + w.slice(1).toLowerCase())
    .join(' ');
}

function keyMatches(k, candidate) {
  const kL = k.toLowerCase();
  const cL = candidate.toLowerCase();
  if (kL === cL) return true;
  if (kL.endsWith(`.${cL}`)) return true;
  if (cL.includes('.') && (kL === cL || kL.endsWith(`.${cL}`))) return true;
  return false;
}

function resolveKey(editFields, fieldDef) {
  const candidates = [
    fieldDef.field_key,
    fieldDef.field_path,
    ...(fieldDef.aliases || [])
  ].filter(Boolean);

  for (const candidate of candidates) {
    const match = (editFields || []).find(f => keyMatches(String(f?.key || ''), candidate));
    if (match) return match.key;
  }
  return fieldDef.field_key;
}

function resolveValue(editFields, fieldDef) {
  const key = resolveKey(editFields, fieldDef);
  const match = (editFields || []).find(f => f.key === key);
  if (match && match.value !== null && match.value !== undefined && match.value !== '') {
    return String(match.value);
  }
  return '-';
}

function buildTableRows(editFields, sec) {
  const names = Array.from(new Set([
    sec.table_name,
    sec.section_name,
    'line_items',
    'lineItems',
    'items'
  ].filter(Boolean))).map(n => String(n).replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('|');

  if (!names) return [];

  const rows = {};
  const tableRegex = new RegExp(`(?:^|\\.)(?:${names})\\.(\\d+)\\.([^.]+)$`, 'i');

  (editFields || []).forEach(f => {
    const k = String(f?.key || '');
    const m = k.match(tableRegex);
    if (!m) return;
    const rowIdx = Number(m[1]);
    const subKey = m[2].toLowerCase();
    if (!rows[rowIdx]) rows[rowIdx] = {};
    rows[rowIdx][subKey] = { key: f.key, value: f.value };
  });

  const sorted = Object.keys(rows).map(Number).sort((a, b) => a - b);

  return sorted.map(idx => ({ rowIndex: idx, cells: rows[idx] }));
}

function formatValue(val, key) {
  if (!val || val === '-') return '-';
  const kL = String(key || '').toLowerCase();
  if (kL.includes('amount') || kL.includes('price') || kL.includes('total') || kL.includes('rate') || kL.includes('tax')) {
    const num = parseFloat(String(val).replace(/,/g, ''));
    if (!isNaN(num)) {
      return new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR' }).format(num);
    }
  }
  return val;
}

function isNumeric(val, key) {
  if (!val || val === '-') return false;
  const kL = String(key || '').toLowerCase();
  if (kL.includes('amount') || kL.includes('price') || kL.includes('total') || kL.includes('rate') || kL.includes('tax') || kL.includes('qty') || kL.includes('quantity')) return true;
  const num = parseFloat(String(val).replace(/,/g, ''));
  return !isNaN(num);
}

// Icon mapping for sections
const getSectionIcon = (name) => {
  const n = String(name || '').toLowerCase();
  if (n.includes('header') || n.includes('info')) return <FileText className="w-5 h-5 text-blue-800" />;
  if (n.includes('vendor') || n.includes('supplier')) return <Building2 className="w-5 h-5 text-blue-800" />;
  if (n.includes('customer') || n.includes('buyer')) return <UserCircle2 className="w-5 h-5 text-blue-800" />;
  if (n.includes('bank') || n.includes('payment')) return <Landmark className="w-5 h-5 text-blue-800" />;
  if (n.includes('item') || n.includes('product')) return <PackageSearch className="w-5 h-5 text-blue-800" />;
  if (n.includes('tax')) return <Receipt className="w-5 h-5 text-blue-800" />;
  if (n.includes('total')) return <Calculator className="w-5 h-5 text-blue-800" />;
  return <FileText className="w-5 h-5 text-blue-800" />;
};

// --- Component ---
export default function DocumentReportModal({ isOpen, onClose, doc, extraction, editFields, schema }) {
  const [expandedSections, setExpandedSections] = useState({});
  const [isDownloading, setIsDownloading] = useState(false);

  if (!isOpen || !doc) return null;

  const confidence = extraction?.confidence ?? doc?.confidence ?? 0;
  const safeEditFields = editFields && editFields.length > 0 ? editFields : (extraction?.fields || []);
  const sections = schema?.schema_definition || schema?.sections || [];
  const formSections = sections.filter(s => s.section_type !== 'table' && !s.is_table && !s.isTable);
  const tableSections = sections.filter(s => s.section_type === 'table' || s.is_table || s.isTable);

  const toggleSection = (id) => setExpandedSections(prev => ({ ...prev, [id]: !prev[id] }));
  const isSectionExpanded = (id) => expandedSections[id] !== false;

  // Dynamic Summary Extractor
  const getDynamicVal = (keys) => {
    for (const k of keys) {
      const match = safeEditFields.find(f => keyMatches(String(f?.key || ''), k));
      if (match && match.value) return match.value;
    }
    return '-';
  };

  const summaryData = {
    invoiceNumber: getDynamicVal(['invoice_number', 'invoiceno', 'invoice_no']),
    poNumber: getDynamicVal(['po_number', 'customer_ref_no']),
    invoiceDate: getDynamicVal(['invoice_date', 'date']),
    totalAmount: formatValue(getDynamicVal(['total_amount', 'grand_total', 'net_amount']), 'total_amount'),
    vendor: getDynamicVal(['vendor_name', 'supplier_name']),
    customer: getDynamicVal(['customer_name', 'buyer_name']),
  };

  const generateReportHtml = () => {
    const docId = doc?.name || doc?.id;
    let baseName = doc?.document_name || doc?.original_filename;
    if (baseName) {
      baseName = baseName.replace(/\.[^/.]+$/, "");
    }
    const reportTitle = baseName ? `${baseName}_Extraction_Report` : `Extraction_Report_${docId || 'Unknown'}`;
    
    let html = `<!DOCTYPE html><html><head><meta charset="utf-8"/><title>${reportTitle}</title>`;
    
    // PDF CSS
    html += `
      <style>
        @page { size: A4 portrait; margin: 24px; }
        * { box-sizing: border-box; }
        body { font-family: "Inter", "Segoe UI", system-ui, sans-serif; background: #fff; color: #111827; padding: 24px; margin: 0; font-size: 13px; }
        
        .pdf-header { border-bottom: 2px solid #1E3A8A; padding-bottom: 12px; margin-bottom: 20px; display: flex; justify-content: space-between; align-items: flex-end; }
        .pdf-logo { font-size: 24px; font-weight: 900; color: #1E3A8A; display: flex; align-items: center; gap: 8px; }
        .pdf-logo span { color: #2563EB; }
        .pdf-title { font-size: 28px; font-weight: 800; color: #111827; margin: 4px 0 2px 0; }
        .pdf-meta { font-size: 11px; color: #6B7280; font-weight: 500; }
        
        .pdf-summary { display: grid; grid-template-columns: repeat(4, 1fr); gap: 12px; margin-bottom: 24px; }
        .pdf-card { background: #fff; border: 1px solid #E5E7EB; border-radius: 8px; padding: 12px; }
        .pdf-card-label { font-size: 9px; color: #6B7280; text-transform: uppercase; letter-spacing: 0.05em; font-weight: 700; margin-bottom: 4px; }
        .pdf-card-value { font-size: 13px; font-weight: 700; color: #111827; }
        
        .pdf-section { margin-bottom: 20px; border: 1px solid #E5E7EB; border-radius: 8px; padding: 16px; page-break-inside: avoid; background: #fff; }
        .pdf-section-title { font-size: 16px; font-weight: 700; color: #1E3A8A; margin-top: 0; margin-bottom: 12px; border-bottom: 1px solid #E5E7EB; padding-bottom: 6px; display: flex; align-items: center; gap: 8px; }
        
        .pdf-grid { display: grid; grid-template-columns: repeat(2, 1fr); gap: 8px 24px; }
        .pdf-item { padding-bottom: 4px; border-bottom: 1px dashed #E5E7EB; }
        .pdf-label { font-size: 11px; color: #6B7280; font-weight: 600; text-transform: uppercase; }
        .pdf-value { font-size: 13px; font-weight: 700; color: #111827; margin-top: 2px; word-wrap: break-word; }
        .col-span-2 { grid-column: span 2; }
        
        .pdf-table-container { margin-bottom: 20px; }
        .pdf-table { width: 100%; border-collapse: collapse; margin-top: 0px; font-size: 11px; }
        .pdf-table th { background: #F8FAFC; font-weight: 700; text-align: left; padding: 10px 8px; color: #374151; border-bottom: 2px solid #E5E7EB; border-top: 1px solid #E5E7EB; text-transform: uppercase; font-size: 10px; }
        .pdf-table td { padding: 8px; border-bottom: 1px solid #E5E7EB; color: #111827; }
        .pdf-table tr:nth-child(even) { background-color: #F8FAFC; }
        .text-right { text-align: right !important; }
        
        .pdf-totals-box { background: #F8FAFC; border: 1px solid #E5E7EB; border-radius: 8px; padding: 16px; margin-left: auto; width: 40%; page-break-inside: avoid; }
        .pdf-totals-row { display: flex; justify-content: space-between; font-size: 12px; margin-bottom: 6px; color: #4B5563; font-weight: 600; }
        .pdf-grand-total { display: flex; justify-content: space-between; font-size: 15px; font-weight: 800; color: #1E3A8A; margin-top: 8px; padding-top: 8px; border-top: 2px solid #1E3A8A; }
        
        .pdf-footer { position: fixed; bottom: 0; width: 100%; text-align: center; color: #9CA3AF; font-size: 10px; font-weight: 600; border-top: 1px solid #E5E7EB; padding-top: 8px; background: #fff; }
        body { padding-bottom: 40px; }
      </style>
    </head><body>`;

    // HEADER
    html += `
      <div class="pdf-header">
        <div>
          <div class="pdf-logo">
            <svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M4 14a1 1 0 0 1-.78-1.63l9.9-10.2a.5.5 0 0 1 .86.46l-1.92 6.02A1 1 0 0 0 13 10h7a1 1 0 0 1 .78 1.63l-9.9 10.2a.5.5 0 0 1-.86-.46l1.92-6.02A1 1 0 0 0 11 14z"/></svg>
            Scanify <span>AI</span>
          </div>
          <h1 class="pdf-title">Extraction Report</h1>
          <div class="pdf-meta">Document: ${doc?.document_name || doc?.original_filename || 'Unknown'} | ID: ${doc?.name || doc?.id || 'Unknown'}</div>
        </div>
        <div style="text-align: right;">
          <div class="pdf-meta">GENERATED ON</div>
          <div style="font-size: 12px; font-weight: 700; color: #111827; margin-top: 2px;">${new Date().toLocaleString()}</div>
          <div class="pdf-meta" style="margin-top: 6px;">CONFIDENCE SCORE</div>
          <div style="font-size: 16px; font-weight: 800; color: #1E3A8A;">${confidence}%</div>
        </div>
      </div>
    `;

    // SUMMARY CARDS
    html += `<div class="pdf-summary">`;
    [
      { label: 'Invoice Number', val: summaryData.invoiceNumber },
      { label: 'PO Number', val: summaryData.poNumber },
      { label: 'Invoice Date', val: summaryData.invoiceDate },
      { label: 'Total Amount', val: summaryData.totalAmount },
      { label: 'Vendor Name', val: summaryData.vendor },
      { label: 'Customer Name', val: summaryData.customer },
      { label: 'Confidence', val: `${confidence}%` },
      { label: 'Status', val: doc.status || 'Extracted' }
    ].forEach(item => {
      html += `
        <div class="pdf-card">
          <div class="pdf-card-label">${item.label}</div>
          <div class="pdf-card-value">${item.val}</div>
        </div>
      `;
    });
    html += `</div>`;

    if (sections.length === 0) {
      html += `<div style="text-align:center; padding: 40px; color:#6B7280; border: 1px dashed #CBD5E1;">No Schema Available for this document type.</div>`;
    }

    // FORM SECTIONS
    formSections.forEach(sec => {
      const title = sec.label || sec.section_name || 'Details';
      const isTaxOrTotals = title.toLowerCase().includes('tax') || title.toLowerCase().includes('total');
      const fieldsHtml = (sec.fields || []).map(f => {
        const rawVal = resolveValue(safeEditFields, f);
        const val = formatValue(rawVal, f.field_key);
        const label = f.label || humanise(f.field_key);
        const isWide = f.data_type === 'string' && (f.field_key.includes('address') || f.field_key.includes('description') || f.field_key.includes('remarks'));
        const numeric = isNumeric(rawVal, f.field_key);
        
        if (isTaxOrTotals) {
          return `
            <div class="pdf-totals-row">
              <div>${label}</div>
              <div class="${numeric ? 'text-right' : ''}" style="${(f.field_key.includes('grand') || f.field_key.includes('net')) ? 'font-size: 15px; font-weight: 800; color: #1E3A8A;' : 'color: #111827;'}">${val}</div>
            </div>
          `;
        }

        return `
          <div class="pdf-item ${isWide ? 'col-span-2' : ''}">
            <div class="pdf-label">${label}</div>
            <div class="pdf-value" style="${val === '-' ? 'color:#9CA3AF;' : ''}">${val}</div>
          </div>
        `;
      }).join('');

      if (!fieldsHtml) return;

      if (isTaxOrTotals) {
        html += `
          <div class="pdf-section pdf-totals-box" style="margin-top: 10px;">
            <h3 class="pdf-section-title" style="border:none; padding:0;">${title}</h3>
            ${fieldsHtml}
          </div>
        `;
      } else {
        html += `
          <div class="pdf-section">
            <h3 class="pdf-section-title">${title}</h3>
            <div class="pdf-grid">${fieldsHtml}</div>
          </div>
        `;
      }
    });

    // TABLE SECTIONS
    tableSections.forEach(sec => {
      const rows = buildTableRows(safeEditFields, sec);
      const columns = sec.fields || [];
      const title = sec.label || sec.section_name || 'Line Items';
      
      if (columns.length === 0) return;

      const thHtml = columns.map(col => `<th class="${isNumeric('1', col.field_key) ? 'text-right' : ''}">${col.label || humanise(col.field_key)}</th>`).join('');
      
      const trHtml = rows.length === 0 
        ? `<tr><td colspan="${columns.length}" style="text-align:center; padding: 20px; color:#6B7280;">No line items extracted.</td></tr>`
        : rows.map(row => {
          return '<tr>' + columns.map(col => {
            let cellValue = '-';
            let rawVal = '-';
            if (row.cells) {
              const kL = col.field_key.toLowerCase();
              for (const [cKey, cObj] of Object.entries(row.cells)) {
                if (cKey === kL || cKey.endsWith(`.${kL}`)) {
                  if (cObj.value !== null && cObj.value !== undefined && cObj.value !== '') {
                    rawVal = String(cObj.value);
                    cellValue = formatValue(rawVal, col.field_key);
                  }
                  break;
                }
              }
            }
            const num = isNumeric(rawVal, col.field_key);
            return `<td class="${num ? 'text-right' : ''}" style="${cellValue === '-' ? 'color:#9CA3AF;' : ''}">${cellValue}</td>`;
          }).join('') + '</tr>';
        }).join('');

      html += `
        <div class="pdf-table-container">
          <h3 class="pdf-section-title" style="border:none; padding:0;">${title} <span style="font-size:10px; font-weight:700; color:#2563EB; background:#EFF6FF; padding: 2px 6px; border-radius:10px; margin-left:8px;">${rows.length} ITEMS</span></h3>
          <table class="pdf-table">
            <thead><tr>${thHtml}</tr></thead>
            <tbody>${trHtml}</tbody>
          </table>
        </div>
      `;
    });

    // FOOTER
    html += `
      <div class="pdf-footer">
        Scanify AI Enterprise Edition &bull; Dynamic Schema Reporting
      </div>
    </body></html>`;

    return html;
  };

  const handlePrint = () => {
    const iframe = document.createElement('iframe');
    iframe.style.position = 'fixed';
    iframe.style.right = '0';
    iframe.style.bottom = '0';
    iframe.style.width = '0';
    iframe.style.height = '0';
    iframe.style.border = '0';
    document.body.appendChild(iframe);

    const docFrame = iframe.contentWindow.document;
    docFrame.open();
    docFrame.write(generateReportHtml());
    docFrame.close();
    iframe.contentWindow.focus();
    setTimeout(() => {
      iframe.contentWindow.print();
      setTimeout(() => document.body.removeChild(iframe), 1000);
    }, 500);
  };

  const handleDownload = async () => {
    try {
      setIsDownloading(true);
      const reportElement = document.getElementById('report-printable-area');
      if (!reportElement) return;

      const printHeader = reportElement.querySelector('.rpt-header');
      let originalDisplay = '';
      if (printHeader) {
        originalDisplay = printHeader.style.display;
        printHeader.style.display = 'flex';
      }

      reportElement.classList.add('report-export-active');
      await new Promise((resolve) => setTimeout(resolve, 80));

      const dataUrl = await htmlToImage.toPng(reportElement, {
        quality: 0.98,
        pixelRatio: 2,
        backgroundColor: '#ffffff'
      });

      reportElement.classList.remove('report-export-active');
      if (printHeader) {
        printHeader.style.display = originalDisplay;
      }

      const pdfDoc = await PDFDocument.create();
      const pngImage = await pdfDoc.embedPng(dataUrl);

      const pdfPageWidth = 595.28;
      const pdfPageHeight = (pngImage.height / pngImage.width) * pdfPageWidth;

      const page = pdfDoc.addPage([pdfPageWidth, pdfPageHeight]);
      page.drawImage(pngImage, {
        x: 0,
        y: 0,
        width: pdfPageWidth,
        height: pdfPageHeight,
      });

      const pdfBytes = await pdfDoc.save();
      const blob = new Blob([pdfBytes], { type: 'application/pdf' });
      const url = URL.createObjectURL(blob);

      let baseName = doc?.document_name || doc?.original_filename;
      if (baseName) {
        baseName = baseName.replace(/\.[^/.]+$/, "");
      }
      const docId = doc?.name || doc?.id;
      const fileName = baseName ? `${baseName}_Extraction_Report.pdf` : `Extraction_Report_${docId || 'Unknown'}.pdf`;

      const a = document.createElement('a');
      a.href = url;
      a.download = fileName;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
    } catch (err) {
      console.error('Failed to generate PDF report:', err);
    } finally {
      const reportElement = document.getElementById('report-printable-area');
      if (reportElement) {
        reportElement.classList.remove('report-export-active');
      }
      setIsDownloading(false);
    }
  };

  const modalContent = (
    <AnimatePresence>
      <div className="fixed inset-0 z-[150] flex items-center justify-center p-4 sm:p-6 bg-slate-900/70 backdrop-blur-md">
        <motion.div
          initial={{ opacity: 0, scale: 0.97, y: 15 }}
          animate={{ opacity: 1, scale: 1, y: 0 }}
          exit={{ opacity: 0, scale: 0.97, y: 15 }}
          className="w-full max-w-[1200px] bg-slate-50 shadow-2xl rounded-2xl overflow-hidden flex flex-col max-h-[92vh] border border-slate-200"
        >
          {/* Top Navbar */}
          <div className="flex items-center justify-between px-6 py-4 border-b border-slate-200 bg-white shrink-0 shadow-sm z-10">
            <div className="flex items-center gap-4">
              <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-blue-900 text-white shadow-md">
                <FileText className="h-6 w-6" />
              </div>
              <div>
                <h2 className="text-xl font-bold text-slate-900 leading-tight">Extraction Report</h2>
                <p className="text-[13px] font-medium text-slate-500">Document ID: <span className="font-bold text-slate-700">{doc?.name || doc?.id || 'Unknown'}</span></p>
              </div>
            </div>
            <div className="flex items-center gap-3">
              <button
                onClick={handlePrint}
                className="flex items-center gap-2 rounded-xl bg-white px-5 py-2.5 text-[13px] font-bold text-slate-700 shadow-sm ring-1 ring-inset ring-slate-200 hover:bg-slate-50 hover:text-blue-700 transition-all"
              >
                <Printer className="h-4 w-4" /> Print
              </button>
              <button
                onClick={handleDownload}
                disabled={isDownloading}
                className="flex items-center gap-2 rounded-xl bg-blue-900 px-5 py-2.5 text-[13px] font-bold text-white shadow-md hover:bg-blue-800 transition-all disabled:opacity-50"
              >
                {isDownloading ? <RotateCw className="h-4 w-4 animate-spin" /> : <Download className="h-4 w-4" />}
                <span>{isDownloading ? 'Downloading...' : 'Download'}</span>
              </button>
              <div className="w-px h-8 bg-slate-200 mx-2"></div>
              <button
                onClick={onClose}
                className="rounded-xl p-2.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700 transition-colors"
              >
                <X className="h-6 w-6" />
              </button>
            </div>
          </div>

          {/* Scrollable Content */}
          <div className="flex-1 overflow-y-auto p-4 sm:p-8">
            <div id="report-printable-area" className="mx-auto max-w-[1000px] bg-white rounded-2xl shadow-sm border border-slate-200 p-8 sm:p-12 print-content">
              {/* Scoped style for export: removes scrollbars and cleanly fits tables */}
              <style>{`
                .report-export-active {
                  width: 100% !important;
                  max-width: 100% !important;
                }
                .report-export-active .rpt-table-wrapper,
                .report-export-active .overflow-x-auto {
                  overflow: visible !important;
                  overflow-x: visible !important;
                  box-shadow: none !important;
                }
                .report-export-active table {
                  table-layout: auto !important;
                  width: 100% !important;
                }
                .report-export-active th,
                .report-export-active td {
                  white-space: normal !important;
                  word-break: break-word !important;
                  font-size: 11px !important;
                  padding: 8px 6px !important;
                }
                .report-export-active ::-webkit-scrollbar,
                .report-export-active *::-webkit-scrollbar {
                  display: none !important;
                  width: 0 !important;
                  height: 0 !important;
                }
                .report-export-active * {
                  scrollbar-width: none !important;
                  -ms-overflow-style: none !important;
                }
              `}</style>
              
              {/* Print Only Header */}
              <div className="rpt-header hidden print:flex">
                <div>
                  <div className="rpt-logo">
                    <Zap className="h-6 w-6" /> Kodivian <span>Scanify</span>
                  </div>
                  <h1 className="rpt-title">Extraction Report</h1>
                  <div className="rpt-meta">Document: {doc?.document_name || doc?.original_filename || 'Unknown'} | ID: {doc?.name || doc?.id || 'Unknown'}</div>
                </div>
                <div style={{ textAlign: 'right' }}>
                  <div className="rpt-meta">GENERATED ON</div>
                  <div style={{ fontSize: '12px', fontWeight: 700, color: '#111827', marginTop: '2px' }}>{new Date().toLocaleString()}</div>
                  <div className="rpt-meta" style={{ marginTop: '4px' }}>CONFIDENCE SCORE</div>
                  <div style={{ fontSize: '14px', fontWeight: 800, color: '#1E3A8A' }}>{confidence}%</div>
                </div>
              </div>

              {/* Enterprise Summary Cards (Screen & Print) */}
              <div className="grid grid-cols-2 md:grid-cols-4 gap-4 mb-10 print:rpt-summary">
                <div className="bg-slate-50 rounded-xl p-4 border border-slate-100 shadow-sm print:rpt-card">
                  <div className="text-[11px] font-bold text-slate-500 uppercase tracking-wider mb-1 print:rpt-card-label">Invoice Number</div>
                  <div className="text-base font-bold text-slate-900 print:rpt-card-value">{summaryData.invoiceNumber}</div>
                </div>
                <div className="bg-slate-50 rounded-xl p-4 border border-slate-100 shadow-sm print:rpt-card">
                  <div className="text-[11px] font-bold text-slate-500 uppercase tracking-wider mb-1 print:rpt-card-label">PO Number</div>
                  <div className="text-base font-bold text-slate-900 print:rpt-card-value">{summaryData.poNumber}</div>
                </div>
                <div className="bg-slate-50 rounded-xl p-4 border border-slate-100 shadow-sm print:rpt-card">
                  <div className="text-[11px] font-bold text-slate-500 uppercase tracking-wider mb-1 print:rpt-card-label">Invoice Date</div>
                  <div className="text-base font-bold text-slate-900 print:rpt-card-value">{summaryData.invoiceDate}</div>
                </div>
                <div className="bg-blue-50/50 rounded-xl p-4 border border-blue-100 shadow-sm print:rpt-card print:rpt-card-highlight">
                  <div className="text-[11px] font-bold text-blue-600 uppercase tracking-wider mb-1 print:rpt-card-label">Total Amount</div>
                  <div className="text-lg font-black text-blue-900 print:rpt-card-value">{summaryData.totalAmount}</div>
                </div>
                <div className="bg-slate-50 rounded-xl p-4 border border-slate-100 shadow-sm print:rpt-card">
                  <div className="text-[11px] font-bold text-slate-500 uppercase tracking-wider mb-1 print:rpt-card-label">Vendor Name</div>
                  <div className="text-[14px] font-bold text-slate-900 truncate print:rpt-card-value">{summaryData.vendor}</div>
                </div>
                <div className="bg-slate-50 rounded-xl p-4 border border-slate-100 shadow-sm print:rpt-card">
                  <div className="text-[11px] font-bold text-slate-500 uppercase tracking-wider mb-1 print:rpt-card-label">Customer Name</div>
                  <div className="text-[14px] font-bold text-slate-900 truncate print:rpt-card-value">{summaryData.customer}</div>
                </div>
                <div className="bg-slate-50 rounded-xl p-4 border border-slate-100 shadow-sm print:rpt-card">
                  <div className="text-[11px] font-bold text-slate-500 uppercase tracking-wider mb-2 print:rpt-card-label">Confidence</div>
                  <div className="flex items-center gap-2">
                    <span className="text-base font-bold text-slate-900 print:rpt-card-value">{confidence}%</span>
                    {confidence >= 90 ? (
                      <span className="rounded-md bg-green-100 px-2 py-0.5 text-[10px] font-bold text-green-700 print:badge print:badge-green">HIGH</span>
                    ) : confidence >= 70 ? (
                      <span className="rounded-md bg-orange-100 px-2 py-0.5 text-[10px] font-bold text-orange-700 print:badge print:badge-orange">MEDIUM</span>
                    ) : (
                      <span className="rounded-md bg-red-100 px-2 py-0.5 text-[10px] font-bold text-red-700 print:badge print:badge-red">LOW</span>
                    )}
                  </div>
                </div>
                <div className="bg-slate-50 rounded-xl p-4 border border-slate-100 shadow-sm print:rpt-card">
                  <div className="text-[11px] font-bold text-slate-500 uppercase tracking-wider mb-1 print:rpt-card-label">Status</div>
                  <div className="flex items-center gap-1.5 text-base font-bold text-slate-900 print:rpt-card-value">
                    <CheckCircle className="w-4 h-4 text-green-500 hidden sm:block" /> {doc.status || 'Extracted'}
                  </div>
                </div>
              </div>

              {sections.length === 0 && (
                <div className="text-center py-20 bg-slate-50 rounded-xl border border-slate-100">
                  <FileSearch className="h-12 w-12 text-slate-300 mx-auto mb-4" />
                  <h3 className="text-xl font-bold text-slate-800">No Schema Available</h3>
                  <p className="text-sm text-slate-500 mt-2">Cannot generate a dynamic report without an active schema.</p>
                </div>
              )}

              {/* Dynamic Form Sections */}
              {formSections.map((sec, secIdx) => {
                const sectionId = sec.section_key || sec.section_name || `form-${secIdx}`;
                const expanded = isSectionExpanded(sectionId);
                const title = sec.label || sec.section_name || 'Details';
                const isTaxOrTotals = title.toLowerCase().includes('tax') || title.toLowerCase().includes('total');
                
                return (
                  <div key={sectionId} className={`mb-8 print:rpt-section ${isTaxOrTotals ? 'bg-slate-50 p-6 rounded-xl border border-slate-200 print:rpt-totals-box' : ''}`}>
                    <div 
                      className="flex items-center justify-between cursor-pointer group mb-4 pb-2 border-b border-slate-200 print:mb-3 print:pb-1"
                      onClick={() => toggleSection(sectionId)}
                    >
                      <div className="flex items-center gap-2 print:rpt-section-title">
                        <span className="print:hidden">{getSectionIcon(title)}</span>
                        <h3 className="text-[18px] font-bold text-blue-900 m-0">
                          {title}
                        </h3>
                      </div>
                      <button className="text-slate-400 group-hover:text-blue-600 transition-colors print:hidden">
                        {expanded ? <ChevronUp className="h-5 w-5" /> : <ChevronDown className="h-5 w-5" />}
                      </button>
                    </div>

                    {expanded && (
                      <div className={`grid grid-cols-1 sm:grid-cols-2 gap-x-12 gap-y-5 print:rpt-grid ${isTaxOrTotals ? '!grid-cols-1 print:!grid-cols-1 gap-y-3' : ''}`}>
                        {(sec.fields || []).map((f) => {
                          const rawVal = resolveValue(safeEditFields, f);
                          const val = formatValue(rawVal, f.field_key);
                          const label = f.label || humanise(f.field_key);
                          const isWide = f.data_type === 'string' && (f.field_key.includes('address') || f.field_key.includes('description') || f.field_key.includes('remarks'));
                          const numeric = isNumeric(rawVal, f.field_key);
                          
                          if (isTaxOrTotals) {
                            return (
                              <div key={f.field_key} className="flex justify-between items-center border-b border-dashed border-slate-200 pb-2 print:rpt-totals-row print:border-none">
                                <div className="text-[13px] font-semibold text-slate-500">{label}</div>
                                <div className={`text-[15px] font-bold ${numeric ? 'text-right' : ''} ${f.field_key.includes('grand') || f.field_key.includes('net') ? 'text-[18px] text-blue-900 font-black' : 'text-slate-900'}`}>
                                  {val}
                                </div>
                              </div>
                            );
                          }

                          return (
                            <div key={f.field_key} className={`border-b border-dashed border-slate-200 pb-2 print:rpt-item ${isWide ? 'col-span-1 sm:col-span-2 print:col-span-2' : ''}`}>
                              <div className="text-[12px] font-semibold text-slate-500 mb-1 print:rpt-label">{label}</div>
                              <div className={`text-[15px] font-bold ${val === '-' ? 'text-slate-300' : 'text-slate-900'} break-words print:rpt-value`}>
                                {val}
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </div>
                );
              })}

              {/* Dynamic Table Sections */}
              {tableSections.map((sec, secIdx) => {
                const sectionId = sec.section_key || sec.section_name || `table-${secIdx}`;
                const expanded = isSectionExpanded(sectionId);
                const rows = buildTableRows(safeEditFields, sec);
                const columns = sec.fields || [];

                return (
                  <div key={sectionId} className="mb-10 print:rpt-section">
                     <div 
                      className="flex items-center justify-between cursor-pointer group mb-4 pb-2 border-b border-slate-200 print:mb-3 print:pb-1"
                      onClick={() => toggleSection(sectionId)}
                    >
                      <div className="flex items-center gap-3 print:rpt-section-title">
                        <span className="print:hidden">{getSectionIcon(sec.label || sec.section_name)}</span>
                        <h3 className="text-[18px] font-bold text-blue-900 m-0">
                          {sec.label || sec.section_name || 'Line Items'}
                        </h3>
                        <span className="text-[11px] font-bold text-blue-800 bg-blue-100 px-2.5 py-0.5 rounded-full print:hidden">
                          {rows.length} ITEMS
                        </span>
                      </div>
                      <button className="text-slate-400 group-hover:text-blue-600 transition-colors print:hidden">
                        {expanded ? <ChevronUp className="h-5 w-5" /> : <ChevronDown className="h-5 w-5" />}
                      </button>
                    </div>

                    {expanded && (
                      <div className="rpt-table-wrapper overflow-x-auto rounded-xl border border-slate-200 shadow-sm print:border-none print:shadow-none">
                        <table className="w-full text-left border-collapse print:rpt-table">
                          <thead>
                            <tr>
                              {columns.map(col => (
                                <th key={col.field_key} className={`bg-slate-100 px-4 py-3 text-[12px] font-bold text-slate-700 uppercase tracking-wider border-b-2 border-slate-200 whitespace-nowrap ${isNumeric('1', col.field_key) ? 'text-right' : ''}`}>
                                  {col.label || humanise(col.field_key)}
                                </th>
                              ))}
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-slate-100 bg-white">
                            {rows.length === 0 ? (
                              <tr>
                                <td colSpan={columns.length || 1} className="px-4 py-10 text-center text-sm font-medium text-slate-400">
                                  No records found.
                                </td>
                              </tr>
                            ) : (
                              rows.map((row, ri) => (
                                <tr key={ri} className="hover:bg-slate-50 transition-colors even:bg-slate-50/50">
                                  {columns.map(col => {
                                    let cellValue = '-';
                                    let rawVal = '-';
                                    if (row.cells) {
                                      const kL = col.field_key.toLowerCase();
                                      for (const [cKey, cObj] of Object.entries(row.cells)) {
                                        if (cKey === kL || cKey.endsWith(`.${kL}`)) {
                                          if (cObj.value !== null && cObj.value !== undefined && cObj.value !== '') {
                                            rawVal = String(cObj.value);
                                            cellValue = formatValue(rawVal, col.field_key);
                                          }
                                          break;
                                        }
                                      }
                                    }
                                    const num = isNumeric(rawVal, col.field_key);
                                    return (
                                      <td key={col.field_key} className={`px-4 py-3 text-[13px] font-semibold ${cellValue === '-' ? 'text-slate-300' : 'text-slate-800'} ${num ? 'text-right print:text-right' : ''}`}>
                                        {cellValue}
                                      </td>
                                    );
                                  })}
                                </tr>
                              ))
                            )}
                          </tbody>
                        </table>
                      </div>
                    )}
                  </div>
                );
              })}

              {/* Print Footer */}
              <div className="hidden print:block print:rpt-footer">
                Kodivian Scanify AI Enterprise Edition &bull; Dynamic Schema Reporting &bull; Page 1 of 1
              </div>
            </div>
          </div>
        </motion.div>
      </div>
    </AnimatePresence>
  );

  if (typeof document !== 'undefined') {
    return createPortal(modalContent, document.body);
  }

  return modalContent;
}
