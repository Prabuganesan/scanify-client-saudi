import { useState } from 'react';
import {
  Stamp,
  PenTool,
  Highlighter,
  Bookmark,
  Share2,
  RotateCw,
  Fingerprint,
  Eye,
  Plus,
  Save,
  ChevronLeft,
  ChevronRight
} from 'lucide-react';
import { motion, AnimatePresence } from 'framer-motion';
import { Eraser } from 'lucide-react';
import Tooltip from '../common/Tooltip';

const tools = [
  { id: 'watermark', icon: Stamp, label: 'Watermark' },
  { id: 'signature', icon: PenTool, label: 'E-Signature' },
  { id: 'highlight', icon: Highlighter, label: 'Highlight' },
  { id: 'bookmark', icon: Bookmark, label: 'Bookmark' },
  { id: 'share', icon: Share2, label: 'Share' },
  { id: 'rotate', icon: RotateCw, label: 'Rotate' }
];

export default function DocumentToolbar({
  activeTool,
  onToolSelect,
  onRotate,
  onShare,
  onBookmark,
  onIndexing,
  isBookmarked = false,
  isSignatureMode = false,
  setIsSignatureMode,
  currentPage = 1,
  setCurrentPage,
  totalPages = 1,
  onAddSignature,
  onSaveSignatures,
  highlightColor = '#facc15',
  setHighlightColor,
  highlightThickness = 5,
  setHighlightThickness,
  isTextOnlyHighlight = false,
  setIsTextOnlyHighlight,
  isEraserActive = false,
  setIsEraserActive,
  isEditable = true,
  isAnnotationSupported = true,
  isRotationSupported = true,
  className = ""
}) {
  const [showHighlightPopup, setShowHighlightPopup] = useState(false);

  let filteredTools = tools;
  if (!isEditable) {
    filteredTools = filteredTools.filter(t => t.id !== 'indexing');
  }
  if (!isAnnotationSupported) {
    filteredTools = filteredTools.filter(t => t.id !== 'watermark' && t.id !== 'signature' && t.id !== 'highlight');
  }
  if (!isRotationSupported) {
    filteredTools = filteredTools.filter(t => t.id !== 'rotate');
  }

  const handlePageChange = (val) => {
    let pageNum = parseInt(val);
    if (isNaN(pageNum)) return;
    if (pageNum < 1) pageNum = 1;
    if (pageNum > totalPages) pageNum = totalPages;
    setCurrentPage?.(pageNum);
  };



  return (
    <div className={`flex items-center justify-start gap-1.5 sm:gap-2 shrink-0 ${className}`}>
      {filteredTools.map((tool) => {
        const isActive = activeTool === tool.id || (tool.id === 'bookmark' && isBookmarked);
        return (
          <Tooltip key={tool.id} content={tool.label}>
            <motion.button
              whileHover={{ scale: 1.05 }}
              whileTap={{ scale: 0.95 }}
              aria-label={tool.label}
              onClick={() => {
                if (tool.id === 'rotate') onRotate?.();
                else if (tool.id === 'share') onShare?.();
                else if (tool.id === 'bookmark') onBookmark?.();
                else if (tool.id === 'indexing') onIndexing?.();
                else {
                  onToolSelect?.(tool.id);
                  if (tool.id === 'highlight') {
                    setShowHighlightPopup(true);
                  }
                }
              }}
              onMouseEnter={() => {
                if (tool.id === 'highlight' && isActive) setShowHighlightPopup(true);
              }}
              onMouseLeave={() => {
                if (tool.id === 'highlight') setShowHighlightPopup(false);
              }}
              className={`
                relative flex items-center justify-center w-8 h-8 rounded-lg transition-all duration-200 shadow-2xs shrink-0
                ${isActive
                  ? 'bg-primary-900 text-white shadow-primary-900/30 shadow-lg border-transparent'
                  : 'bg-white text-primary-900 border border-primary-200 hover:bg-slate-50'}
              `}
            >
              <tool.icon size={16} strokeWidth={2.2} />

              {/* Highlight Edge-style Popup */}
              <AnimatePresence>
                {tool.id === 'highlight' && isActive && showHighlightPopup && (
                  <motion.div
                    initial={{ opacity: 0, y: 10, scale: 0.95 }}
                    animate={{ opacity: 1, y: 0, scale: 1 }}
                    exit={{ opacity: 0, y: 10, scale: 0.95 }}
                    onClick={(e) => e.stopPropagation()}
                    className="absolute top-[calc(100%+12px)] left-0 w-64 bg-white rounded-xl shadow-2xl border border-slate-200 p-4 flex flex-col gap-5 z-[9999] cursor-default text-left"
                  >
                    <div>
                      <span className="text-xs font-bold text-slate-700 block mb-2">Colours</span>
                      <div className="flex items-center gap-2">
                        {['#facc15', '#4ade80', '#60a5fa', '#f472b6', '#ef4444'].map(color => (
                          <button
                            key={color}
                            onClick={() => {
                              setHighlightColor(color);
                              setIsEraserActive(false);
                              setShowHighlightPopup(false);
                            }}
                            className={`w-7 h-7 rounded-full border-2 transition-all ${highlightColor === color && !isEraserActive ? 'scale-125 border-indigo-500 shadow-md ring-2 ring-white' : 'border-transparent hover:scale-110 shadow-sm'}`}
                            style={{ backgroundColor: color }}
                          />
                        ))}
                      </div>
                    </div>

                    {/* Preview curve */}
                    <div className="h-10 w-full flex items-center justify-center relative overflow-hidden bg-slate-50 rounded-lg">
                      <svg className="w-full h-full opacity-80" viewBox="0 0 100 20" preserveAspectRatio="none">
                        <path d="M 0 10 Q 25 0 50 10 T 100 10" fill="none" stroke={highlightColor} strokeWidth={highlightThickness / 2} strokeLinecap="round" />
                      </svg>
                    </div>

                    <div>
                      <div className="flex items-center justify-between mb-2">
                        <span className="text-xs font-bold text-slate-700">Thickness</span>
                      </div>
                      <div className="flex items-center gap-3">
                        <span className="text-[10px] text-slate-400 font-medium">Thin</span>
                        <input
                          type="range"
                          min="2" max="30"
                          value={highlightThickness}
                          onChange={(e) => setHighlightThickness(Number(e.target.value))}
                          className="flex-1 accent-indigo-500"
                        />
                        <span className="text-[10px] text-slate-400 font-medium">Thick</span>
                      </div>
                    </div>

                    <div className="border-t border-slate-100 pt-3 flex items-center justify-between">
                      <span className="text-xs font-bold text-slate-700">Text only highlight</span>
                      <button
                        onClick={() => {
                          setIsTextOnlyHighlight(!isTextOnlyHighlight);
                          setShowHighlightPopup(false);
                        }}
                        className={`w-10 h-5 rounded-full relative transition-colors ${isTextOnlyHighlight ? 'bg-indigo-500' : 'bg-slate-200'}`}
                      >
                        <motion.div
                          className="w-4 h-4 bg-white rounded-full shadow-sm absolute top-0.5 left-0.5"
                          animate={{ x: isTextOnlyHighlight ? 20 : 0 }}
                        />
                      </button>
                    </div>

                    <div className="border-t border-slate-100 pt-3 flex justify-center">
                      <button
                        onClick={() => {
                          setIsEraserActive(!isEraserActive);
                          setShowHighlightPopup(false);
                        }}
                        className={`flex items-center gap-2 px-4 py-2 rounded-lg text-sm font-bold transition-all ${isEraserActive ? 'bg-rose-100 text-rose-600 shadow-inner' : 'bg-slate-50 text-slate-600 hover:bg-slate-100 border border-slate-200'}`}
                      >
                        <Eraser size={16} /> {isEraserActive ? 'Eraser Active' : 'Eraser'}
                      </button>
                    </div>
                  </motion.div>
                )}
              </AnimatePresence>
            </motion.button>
          </Tooltip>
        );
      })}
    </div>
  );
}
