import { useMemo, useRef, useState } from 'react';
import {
  FlaskConical,
  Upload,
  Merge,
  Scissors,
  Image as ImageIcon,
  RotateCw,
  Layers,
  ChevronLeft,
  ArrowUp,
  ArrowDown,
  Trash2,
  Download,
} from 'lucide-react';
import { motion } from 'framer-motion';
import { PDFDocument, degrees } from 'pdf-lib';
import * as pdfjsLib from 'pdfjs-dist';
import ConfirmDialog from '../components/common/ConfirmDialog';
import pdfWorkerUrl from 'pdfjs-dist/build/pdf.worker.min.mjs?url';

pdfjsLib.GlobalWorkerOptions.workerSrc = pdfWorkerUrl;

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

const TOOLS = [
  { id: 'organize', label: 'Organize Pages', icon: Layers, desc: 'Reorder, rotate, or remove pages from a PDF' },
  { id: 'split', label: 'Split PDF', icon: Scissors, desc: 'Split a PDF into multiple documents by page range' },
  { id: 'merge', label: 'Merge PDFs', icon: Merge, desc: 'Combine multiple PDF files into a single document' },
  { id: 'img2pdf', label: 'Image to PDF', icon: ImageIcon, desc: 'Convert JPG or PNG images into a PDF file' },
  { id: 'pdf2img', label: 'PDF to Image', icon: Download, desc: 'Export each PDF page as a PNG image' },
  { id: 'rotate', label: 'Rotate Pages', icon: RotateCw, desc: 'Rotate specific PDF pages and download the result' },
];

const readFileAsArrayBuffer = (file) =>
  new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result);
    reader.onerror = reject;
    reader.readAsArrayBuffer(file);
  });

const readFileAsDataUrl = (file) =>
  new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result);
    reader.onerror = reject;
    reader.readAsDataURL(file);
  });

const downloadBlob = (blob, filename) => {
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 2000);
};

const parseRanges = (input, maxPages) => {
  const chunks = String(input || '')
    .split(',')
    .map((item) => item.trim())
    .filter(Boolean);

  if (chunks.length === 0) {
    throw new Error('Enter at least one page range.');
  }

  return chunks.map((chunk) => {
    if (chunk.includes('-')) {
      const [startRaw, endRaw] = chunk.split('-').map((part) => Number(part.trim()));
      if (!startRaw || !endRaw || startRaw < 1 || endRaw < startRaw || endRaw > maxPages) {
        throw new Error(`Invalid range: ${chunk}`);
      }
      return { start: startRaw, end: endRaw };
    }

    const page = Number(chunk);
    if (!page || page < 1 || page > maxPages) {
      throw new Error(`Invalid page: ${chunk}`);
    }
    return { start: page, end: page };
  });
};

function ToolCard({ tool, onClick }) {
  return (
    <motion.button
      onClick={onClick}
      whileHover={{ scale: 1.02 }}
      whileTap={{ scale: 0.98 }}
      className="bg-white rounded-2xl border border-slate-200 shadow-sm p-6 text-left hover:shadow-md hover:border-primary-200 transition-all group"
    >
      <div className="w-12 h-12 bg-primary-50 rounded-xl flex items-center justify-center mb-4 group-hover:bg-primary-600 transition-colors">
        <tool.icon size={22} className="text-primary-600 group-hover:text-white transition-colors" />
      </div>
      <h3 className="font-bold text-slate-800 text-base">{tool.label}</h3>
      <p className="text-sm text-slate-400 mt-1">{tool.desc}</p>
    </motion.button>
  );
}

function PageRow({ page, onMoveUp, onMoveDown, onRotate, onRemove, disableUp, disableDown }) {
  return (
    <div className="flex items-center gap-3 p-3 rounded-xl border border-slate-200 bg-slate-50">
      <div className="w-10 h-14 rounded-lg bg-white border border-slate-200 flex items-center justify-center text-xs font-bold text-slate-600">
        {page.originalIndex}
      </div>
      <div className="flex-1">
        <p className="text-sm font-semibold text-slate-700">Page {page.originalIndex}</p>
        <p className="text-xs text-slate-400">Rotation: {page.rotation} deg</p>
      </div>
      <div className="flex items-center gap-1">
        <button onClick={onMoveUp} disabled={disableUp} className="p-2 rounded-lg border border-slate-200 bg-white text-slate-500 disabled:opacity-40">
          <ArrowUp size={14} />
        </button>
        <button onClick={onMoveDown} disabled={disableDown} className="p-2 rounded-lg border border-slate-200 bg-white text-slate-500 disabled:opacity-40">
          <ArrowDown size={14} />
        </button>
        <button onClick={onRotate} className="p-2 rounded-lg border border-slate-200 bg-white text-slate-500">
          <RotateCw size={14} />
        </button>
        <button onClick={onRemove} className="p-2 rounded-lg border border-rose-200 bg-white text-rose-500">
          <Trash2 size={14} />
        </button>
      </div>
    </div>
  );
}

export default function PdfPlayground() {
  const [activeTool, setActiveTool] = useState(null);
  const [processing, setProcessing] = useState(false);
  const [status, setStatus] = useState('');
  const [error, setError] = useState('');
  const [singlePdfFile, setSinglePdfFile] = useState(null);
  const [multiplePdfFiles, setMultiplePdfFiles] = useState([]);
  const [imageFiles, setImageFiles] = useState([]);
  const [pageItems, setPageItems] = useState([]);
  const [splitRange, setSplitRange] = useState('1-2, 3-4');
  const [deletingPageIndex, setDeletingPageIndex] = useState(null);
  const singleInputRef = useRef(null);
  const multiPdfInputRef = useRef(null);
  const imageInputRef = useRef(null);

  const activeToolMeta = useMemo(
    () => TOOLS.find((tool) => tool.id === activeTool) || null,
    [activeTool]
  );

  const resetToolState = () => {
    setSinglePdfFile(null);
    setMultiplePdfFiles([]);
    setImageFiles([]);
    setPageItems([]);
    setSplitRange('1-2, 3-4');
    setProcessing(false);
    setStatus('');
    setError('');
  };

  const openTool = (toolId) => {
    resetToolState();
    setActiveTool(toolId);
  };

  const goBack = () => {
    resetToolState();
    setActiveTool(null);
  };

  const loadSinglePdf = async (file) => {
    if (!file) return;
    setError('');
    setStatus('');
    setSinglePdfFile(file);

    if (activeTool === 'organize' || activeTool === 'rotate' || activeTool === 'split') {
      const bytes = await readFileAsArrayBuffer(file);
      const pdf = await PDFDocument.load(bytes);
      const items = Array.from({ length: pdf.getPageCount() }, (_, index) => ({
        id: `${file.name}-${index + 1}`,
        originalIndex: index + 1,
        rotation: 0,
      }));
      setPageItems(items);
    }
  };

  const onSinglePdfChange = async (event) => {
    const file = event.target.files?.[0];
    if (!file) return;
    try {
      await loadSinglePdf(file);
    } catch (err) {
      console.error(err);
      setError('Failed to read PDF file.');
    }
  };

  const onMergeFilesChange = (event) => {
    const files = Array.from(event.target.files || []);
    setError('');
    setStatus('');
    setMultiplePdfFiles(files);
  };

  const onImageFilesChange = (event) => {
    const files = Array.from(event.target.files || []);
    setError('');
    setStatus('');
    setImageFiles(files);
  };

  const movePage = (index, direction) => {
    setPageItems((current) => {
      const next = [...current];
      const target = index + direction;
      if (target < 0 || target >= next.length) return current;
      [next[index], next[target]] = [next[target], next[index]];
      return next;
    });
  };

  const rotatePage = (index) => {
    setPageItems((current) =>
      current.map((page, pageIndex) =>
        pageIndex === index ? { ...page, rotation: (page.rotation + 90) % 360 } : page
      )
    );
  };

  const removePage = () => {
    if (deletingPageIndex === null) return;
    setPageItems((current) => current.filter((_, pageIndex) => pageIndex !== deletingPageIndex));
    setDeletingPageIndex(null);
  };

  const runOrganizeOrRotate = async () => {
    if (!singlePdfFile) throw new Error('Upload a PDF file first.');
    if (pageItems.length === 0) throw new Error('At least one page must remain.');

    const sourceBytes = await readFileAsArrayBuffer(singlePdfFile);
    const sourcePdf = await PDFDocument.load(sourceBytes);
    const outputPdf = await PDFDocument.create();

    for (const page of pageItems) {
      const [copiedPage] = await outputPdf.copyPages(sourcePdf, [page.originalIndex - 1]);
      copiedPage.setRotation(degrees(page.rotation));
      outputPdf.addPage(copiedPage);
    }

    const bytes = await outputPdf.save();
    downloadBlob(new Blob([bytes], { type: 'application/pdf' }), `${singlePdfFile.name.replace(/\.pdf$/i, '')}-${activeTool}.pdf`);
    setStatus('PDF generated successfully.');
  };

  const runSplit = async () => {
    if (!singlePdfFile) throw new Error('Upload a PDF file first.');

    const sourceBytes = await readFileAsArrayBuffer(singlePdfFile);
    const sourcePdf = await PDFDocument.load(sourceBytes);
    const ranges = parseRanges(splitRange, sourcePdf.getPageCount());

    for (let i = 0; i < ranges.length; i += 1) {
      const range = ranges[i];
      const outputPdf = await PDFDocument.create();
      const indexes = [];
      for (let pageNo = range.start; pageNo <= range.end; pageNo += 1) {
        indexes.push(pageNo - 1);
      }
      const copiedPages = await outputPdf.copyPages(sourcePdf, indexes);
      copiedPages.forEach((page) => outputPdf.addPage(page));
      const bytes = await outputPdf.save();
      downloadBlob(
        new Blob([bytes], { type: 'application/pdf' }),
        `${singlePdfFile.name.replace(/\.pdf$/i, '')}-part-${i + 1}.pdf`
      );
    }

    setStatus('Split files downloaded.');
  };

  const runMerge = async () => {
    if (multiplePdfFiles.length < 2) throw new Error('Select at least two PDF files.');

    const outputPdf = await PDFDocument.create();
    for (const file of multiplePdfFiles) {
      const bytes = await readFileAsArrayBuffer(file);
      const pdf = await PDFDocument.load(bytes);
      const pageIndexes = pdf.getPageIndices();
      const copiedPages = await outputPdf.copyPages(pdf, pageIndexes);
      copiedPages.forEach((page) => outputPdf.addPage(page));
    }

    const bytes = await outputPdf.save();
    downloadBlob(new Blob([bytes], { type: 'application/pdf' }), 'merged-document.pdf');
    setStatus('Merged PDF downloaded.');
  };

  const runImageToPdf = async () => {
    if (imageFiles.length === 0) throw new Error('Select one or more image files.');

    const pdf = await PDFDocument.create();
    for (const file of imageFiles) {
      const bytes = await readFileAsArrayBuffer(file);
      const isPng = file.type.includes('png');
      const embeddedImage = isPng ? await pdf.embedPng(bytes) : await pdf.embedJpg(bytes);
      const scaled = embeddedImage.scale(1);
      const page = pdf.addPage([scaled.width, scaled.height]);
      page.drawImage(embeddedImage, {
        x: 0,
        y: 0,
        width: scaled.width,
        height: scaled.height,
      });
    }

    const bytes = await pdf.save();
    downloadBlob(new Blob([bytes], { type: 'application/pdf' }), 'images-to-pdf.pdf');
    setStatus('PDF downloaded.');
  };

  const runPdfToImages = async () => {
    if (!singlePdfFile) throw new Error('Upload a PDF file first.');

    const bytes = await readFileAsArrayBuffer(singlePdfFile);
    const assets = getPdfjsAssetsUrls();
    const loadingTask = pdfjsLib.getDocument({
      data: bytes,
      isOffscreenCanvasSupported: false,
      cMapUrl: assets.cMapUrl,
      cMapPacked: true,
      standardFontDataUrl: assets.standardFontDataUrl,
      wasmUrl: assets.wasmUrl
    });
    const pdf = await loadingTask.promise;

    for (let pageNumber = 1; pageNumber <= pdf.numPages; pageNumber += 1) {
      const page = await pdf.getPage(pageNumber);
      const viewport = page.getViewport({ scale: 1.5 });
      const canvas = document.createElement('canvas');
      const context = canvas.getContext('2d');
      canvas.width = viewport.width;
      canvas.height = viewport.height;
      await page.render({ canvasContext: context, viewport }).promise;
      const dataUrl = canvas.toDataURL('image/png');
      const response = await fetch(dataUrl);
      const blob = await response.blob();
      downloadBlob(blob, `${singlePdfFile.name.replace(/\.pdf$/i, '')}-page-${pageNumber}.png`);
    }

    setStatus('PNG files downloaded.');
  };

  const handleProcess = async () => {
    setProcessing(true);
    setError('');
    setStatus('');
    try {
      if (activeTool === 'organize' || activeTool === 'rotate') {
        await runOrganizeOrRotate();
      } else if (activeTool === 'split') {
        await runSplit();
      } else if (activeTool === 'merge') {
        await runMerge();
      } else if (activeTool === 'img2pdf') {
        await runImageToPdf();
      } else if (activeTool === 'pdf2img') {
        await runPdfToImages();
      }
    } catch (err) {
      console.error(err);
      setError(err?.message || 'Processing failed.');
    } finally {
      setProcessing(false);
    }
  };

  return (
    <div className="space-y-8 w-full">
      <div>
        <h1 className="text-3xl font-bold text-slate-900 flex items-center gap-3">
          <FlaskConical size={24} className="text-primary-600" /> PDF Playground
        </h1>
        <p className="text-slate-500 mt-1">Use built-in PDF tools to merge, split, rotate, organize, and export documents.</p>
      </div>

      {!activeTool ? (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5 w-full">
          {TOOLS.map((tool) => (
            <ToolCard key={tool.id} tool={tool} onClick={() => openTool(tool.id)} />
          ))}
        </div>
      ) : (
        <div className="space-y-6">
          <div className="flex items-center gap-3">
            <button onClick={goBack} className="p-2 rounded-xl hover:bg-slate-100 text-slate-400 transition-colors">
              <ChevronLeft size={20} />
            </button>
            <h2 className="text-xl font-bold text-slate-800">{activeToolMeta?.label}</h2>
          </div>

          <div className="bg-white rounded-2xl border border-slate-200 shadow-sm p-6 space-y-5">
            {(activeTool === 'organize' || activeTool === 'rotate' || activeTool === 'split' || activeTool === 'pdf2img') && (
              <div className="space-y-3">
                <button
                  onClick={() => singleInputRef.current?.click()}
                  className="w-full border-2 border-dashed border-slate-200 rounded-xl p-8 flex flex-col items-center gap-3 hover:border-primary-400 hover:bg-primary-50/30 transition-all"
                >
                  <div className="w-12 h-12 bg-slate-100 rounded-xl flex items-center justify-center">
                    <Upload size={22} className="text-slate-400" />
                  </div>
                  <p className="text-sm font-semibold text-slate-600">{singlePdfFile ? singlePdfFile.name : 'Upload a PDF file'}</p>
                </button>
                <input ref={singleInputRef} type="file" accept="application/pdf" className="hidden" onChange={onSinglePdfChange} />
              </div>
            )}

            {activeTool === 'merge' && (
              <div className="space-y-3">
                <button
                  onClick={() => multiPdfInputRef.current?.click()}
                  className="w-full border-2 border-dashed border-slate-200 rounded-xl p-8 flex flex-col items-center gap-3 hover:border-primary-400 hover:bg-primary-50/30 transition-all"
                >
                  <div className="w-12 h-12 bg-slate-100 rounded-xl flex items-center justify-center">
                    <Upload size={22} className="text-slate-400" />
                  </div>
                  <p className="text-sm font-semibold text-slate-600">
                    {multiplePdfFiles.length > 0 ? `${multiplePdfFiles.length} PDF files selected` : 'Upload multiple PDF files'}
                  </p>
                </button>
                <input ref={multiPdfInputRef} type="file" accept="application/pdf" multiple className="hidden" onChange={onMergeFilesChange} />
                {multiplePdfFiles.length > 0 && (
                  <div className="space-y-2">
                    {multiplePdfFiles.map((file, index) => (
                      <div key={`${file.name}-${index}`} className="flex items-center justify-between p-3 bg-slate-50 rounded-xl border border-slate-200">
                        <span className="text-sm font-medium text-slate-700">{index + 1}. {file.name}</span>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}

            {activeTool === 'img2pdf' && (
              <div className="space-y-3">
                <button
                  onClick={() => imageInputRef.current?.click()}
                  className="w-full border-2 border-dashed border-slate-200 rounded-xl p-8 flex flex-col items-center gap-3 hover:border-primary-400 hover:bg-primary-50/30 transition-all"
                >
                  <div className="w-12 h-12 bg-slate-100 rounded-xl flex items-center justify-center">
                    <ImageIcon size={22} className="text-slate-400" />
                  </div>
                  <p className="text-sm font-semibold text-slate-600">
                    {imageFiles.length > 0 ? `${imageFiles.length} images selected` : 'Upload JPG or PNG images'}
                  </p>
                </button>
                <input ref={imageInputRef} type="file" accept="image/png,image/jpeg" multiple className="hidden" onChange={onImageFilesChange} />
                {imageFiles.length > 0 && (
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                    {imageFiles.map((file, index) => (
                      <div key={`${file.name}-${index}`} className="p-3 bg-slate-50 rounded-xl border border-slate-200 text-sm text-slate-700">
                        {file.name}
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}

            {(activeTool === 'organize' || activeTool === 'rotate') && pageItems.length > 0 && (
              <div className="space-y-3">
                <p className="text-sm font-semibold text-slate-700">Page Order</p>
                <div className="space-y-2">
                  {pageItems.map((page, index) => (
                    <PageRow
                      key={page.id}
                      page={page}
                      disableUp={index === 0}
                      disableDown={index === pageItems.length - 1}
                      onMoveUp={() => movePage(index, -1)}
                      onMoveDown={() => movePage(index, 1)}
                      onRotate={() => rotatePage(index)}
                      onRemove={() => setDeletingPageIndex(index)}
                    />
                  ))}
                </div>
              </div>
            )}

            {activeTool === 'split' && singlePdfFile && (
              <div>
                <label className="text-xs font-bold text-slate-400 uppercase tracking-widest mb-2 block">Page Ranges</label>
                <input
                  value={splitRange}
                  onChange={(e) => setSplitRange(e.target.value)}
                  className="w-full bg-slate-50 border border-slate-200 rounded-xl px-4 py-3 text-sm outline-none focus:ring-2 focus:ring-primary-500/20"
                  placeholder="e.g. 1-3, 4-8, 9"
                />
                <p className="text-xs text-slate-400 mt-2">Each range downloads as a separate PDF file.</p>
              </div>
            )}

            {error && <div className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700">{error}</div>}
            {status && <div className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-700">{status}</div>}

            <button onClick={handleProcess} disabled={processing} className="btn-primary w-full justify-center py-3 disabled:opacity-50">
              {processing ? 'Processing...' : `Run ${activeToolMeta?.label}`}
            </button>
          </div>
        </div>
      )}

      <ConfirmDialog
        open={deletingPageIndex !== null}
        title="Remove Page?"
        message={`Are you sure you want to remove Page ${pageItems[deletingPageIndex]?.originalIndex}?`}
        confirmLabel="Remove"
        cancelLabel="Cancel"
        tone="rose"
        onCancel={() => setDeletingPageIndex(null)}
        onConfirm={removePage}
      />
    </div>
  );
}
