import { useRef, useState, useEffect, useCallback } from 'react';
import { motion } from 'framer-motion';
import { X, Eraser, Upload, Check, Pen, Type, UserCheck } from 'lucide-react';
import { useApp } from '../../context/AppContext';

const FONTS = [
  { id: 'dancing', name: 'Dancing Script', family: "'Dancing Script', cursive" },
  { id: 'pacifico', name: 'Pacifico', family: "'Pacifico', cursive" },
  { id: 'greatvibes', name: 'Great Vibes', family: "'Great Vibes', cursive" },
  { id: 'satisfy', name: 'Satisfy', family: "'Satisfy', cursive" },
  { id: 'allura', name: 'Allura', family: "'Allura', cursive" },
  { id: 'sacramento', name: 'Sacramento', family: "'Sacramento', cursive" }
];

const COLORS = [
  { id: 'black', value: '#000000', label: 'Black' },
  { id: 'blue', value: '#003399', label: 'Royal Blue' },
  { id: 'darkblue', value: '#001a4d', label: 'Navy' }
];

export default function SignaturePad({ onSave, onClose }) {
  const { user } = useApp();
  const canvasRef = useRef(null);
  const containerRef = useRef(null);
  const [isDrawing, setIsDrawing] = useState(false);
  const [tab, setTab] = useState('draw'); // 'draw' | 'type' | 'upload' | 'saved'
  const [hasContent, setHasContent] = useState(false);
  const lastPos = useRef({ x: 0, y: 0 });
  
  // Drawing Style
  const [selectedColor, setSelectedColor] = useState(COLORS[0].value);
  
  // Type Tab State
  const [sigText, setSigText] = useState('');
  const [selectedFont, setSelectedFont] = useState(FONTS[0]);
  const [textSize, setTextSize] = useState(24);
  const [isItalic, setIsItalic] = useState(false);
  const [isBold, setIsBold] = useState(false);
  
  // Options
  const [includeDateTime, setIncludeDateTime] = useState(false);
  
  // Upload State
  const [uploadedImage, setUploadedImage] = useState(null);
  
  // Saved Signature State
  const [savedSignature, setSavedSignature] = useState(null);

  useEffect(() => {
    if (tab === 'saved') {
      try {
        const userKey = user?.id || user?.user_id || user?.username || user?.email;
        let saved = user?.signature || (userKey ? localStorage.getItem(`scanify_user_signature_${userKey}`) : null) || null;
        if (saved) setSavedSignature(saved);
        else setSavedSignature(null);
      } catch (err) {
        console.warn('Failed to read saved signature', err);
        setSavedSignature(null);
      }
    }
  }, [tab, user]);

  useEffect(() => {
    const scrollContainer = document.getElementById('pdf-scroll-container');
    if (scrollContainer) {
      scrollContainer.scrollTo({ top: 0, behavior: 'smooth' });
    }
  }, []);

  const initCanvas = useCallback(() => {
    if (tab === 'draw' && canvasRef.current) {
      const canvas = canvasRef.current;
      const rect = canvas.getBoundingClientRect();
      const dpr = window.devicePixelRatio || 1;
      
      // Set actual size in memory
      canvas.width = rect.width * dpr;
      canvas.height = rect.height * dpr;
      
      const ctx = canvas.getContext('2d');
      ctx.scale(dpr, dpr);
      
      // Set drawing styles
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      ctx.lineWidth = 2.5;
      ctx.strokeStyle = selectedColor;
    }
  }, [tab, selectedColor]);

  useEffect(() => {
    // Load requested professional fonts
    if (!document.getElementById('sig-fonts-enhanced')) {
      const link = document.createElement('link');
      link.id = 'sig-fonts-enhanced';
      link.rel = 'stylesheet';
      link.href = 'https://fonts.googleapis.com/css2?family=Dancing+Script:wght@400;700&family=Pacifico&family=Great+Vibes&family=Satisfy&family=Allura&family=Sacramento&display=swap';
      document.head.appendChild(link);
    }
    
    initCanvas();
    window.addEventListener('resize', initCanvas);
    return () => window.removeEventListener('resize', initCanvas);
  }, [initCanvas]);

  const getPos = (e) => {
    const rect = canvasRef.current.getBoundingClientRect();
    // For touch events
    const clientX = e.touches ? e.touches[0].clientX : e.clientX;
    const clientY = e.touches ? e.touches[0].clientY : e.clientY;
    
    return {
      x: clientX - rect.left,
      y: clientY - rect.top
    };
  };

  const startDrawing = (e) => {
    e.preventDefault();
    const pos = getPos(e);
    lastPos.current = pos;
    setIsDrawing(true);
    setHasContent(true);
    
    const ctx = canvasRef.current.getContext('2d');
    ctx.beginPath();
    ctx.moveTo(pos.x, pos.y);
  };

  const draw = (e) => {
    if (!isDrawing) return;
    e.preventDefault();
    
    const pos = getPos(e);
    const ctx = canvasRef.current.getContext('2d');
    
    // Smooth drawing using quadratic curves
    const midPoint = {
      x: lastPos.current.x + (pos.x - lastPos.current.x) / 2,
      y: lastPos.current.y + (pos.y - lastPos.current.y) / 2
    };
    
    ctx.quadraticCurveTo(lastPos.current.x, lastPos.current.y, midPoint.x, midPoint.y);
    ctx.stroke();
    
    lastPos.current = pos;
  };

  const stopDrawing = () => {
    if (isDrawing) {
      const ctx = canvasRef.current.getContext('2d');
      ctx.lineTo(lastPos.current.x, lastPos.current.y);
      ctx.stroke();
      setIsDrawing(false);
    }
  };

  const clear = () => {
    if (tab === 'draw' && canvasRef.current) {
      const canvas = canvasRef.current;
      const ctx = canvas.getContext('2d');
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      setHasContent(false);
      setSigText('');
    } else if (tab === 'upload') {
      setUploadedImage(null);
    }
  };

  const generateTextSignature = (forPreview = false) => {
    const canvas = document.createElement('canvas');
    const width = 800;
    const height = 300;
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d');
    
    ctx.clearRect(0, 0, width, height);
    ctx.fillStyle = selectedColor;
    
    const fontStyle = `${isItalic ? 'italic' : ''} ${isBold ? 'bold' : ''}`;
    const scaledFontSize = (textSize / 24) * 80;
    ctx.font = `${fontStyle} ${scaledFontSize}px ${selectedFont.family}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(sigText, width / 2, height / 2);
    
    if (includeDateTime) {
      ctx.font = 'normal 14px sans-serif';
      ctx.fillStyle = '#94a3b8';
      const now = new Date().toLocaleString();
      ctx.fillText(now, width / 2, height / 2 + 70);
    }
    
    return canvas.toDataURL('image/png');
  };

  // Live preview for typed signature
  const [typePreviewUrl, setTypePreviewUrl] = useState('');
  useEffect(() => {
    if (tab === 'type' && sigText) {
      setTypePreviewUrl(generateTextSignature(true));
    } else {
      setTypePreviewUrl('');
    }
  }, [sigText, selectedFont, textSize, isItalic, isBold, includeDateTime, selectedColor, tab]);

  const handleSave = () => {
    let finalData = null;
    if (tab === 'draw' && canvasRef.current) {
      const canvas = canvasRef.current;
      if (!includeDateTime) {
        finalData = canvas.toDataURL('image/png');
      } else {
        const tempCanvas = document.createElement('canvas');
        tempCanvas.width = canvas.width;
        tempCanvas.height = canvas.height;
        const tCtx = tempCanvas.getContext('2d');
        tCtx.drawImage(canvas, 0, 0);
        
        const dpr = window.devicePixelRatio || 1;
        tCtx.font = `${10 * dpr}px sans-serif`;
        tCtx.fillStyle = '#94a3b8';
        tCtx.fillText(new Date().toLocaleString(), 10 * dpr, tempCanvas.height - (10 * dpr));
        finalData = tempCanvas.toDataURL('image/png');
      }
    } else if (tab === 'type') {
      if (!sigText.trim()) return;
      finalData = generateTextSignature(false);
    } else if (tab === 'upload') {
      if (!uploadedImage) return;
      finalData = uploadedImage;
    } else if (tab === 'saved') {
      if (!savedSignature) return;
      finalData = savedSignature;
    }
    
    if (finalData) {
      try {
        localStorage.setItem('scanify_user_signature', finalData);
      } catch (err) {
        console.warn('Could not save signature to localStorage', err);
      }
      onSave(finalData, { type: tab, text: sigText, font: selectedFont?.family, size: textSize });
    }
  };

  const handleFileUpload = (e) => {
    const file = e.target.files[0];
    if (file) {
      const reader = new FileReader();
      reader.onload = (ev) => {
        try {
          localStorage.setItem('scanify_user_signature', ev.target.result);
        } catch (err) {
          console.warn('Could not save signature to localStorage', err);
        }
        onSave(ev.target.result, { type: 'upload' });
      };
      reader.readAsDataURL(file);
    }
  };

  const tabs = [
    { id: 'draw', icon: Pen, label: 'Draw' },
    { id: 'type', icon: Type, label: 'Type' },
    { id: 'upload', icon: Upload, label: 'Upload' },
    { id: 'saved', icon: UserCheck, label: 'Add Your Sign' }
  ];

  return (
    <div className="fixed inset-0 z-[100] flex items-center justify-center bg-[#0f172a]/70 backdrop-blur-md p-4">
      <motion.div
        initial={{ opacity: 0, scale: 0.95, y: 20 }}
        animate={{ opacity: 1, scale: 1, y: 0 }}
        className="bg-white rounded-[40px] shadow-2xl border border-slate-200 w-full max-w-3xl overflow-hidden flex flex-col"
      >
        <div className="flex flex-1">
          {/* Left Panel: Tabs */}
          <div className="w-56 bg-slate-50 border-r border-slate-100 p-8 flex flex-col gap-3">
            <h3 className="text-[10px] font-black uppercase tracking-[0.2em] text-slate-400 mb-4 px-2">E-Signature</h3>
            {tabs.map(t => (
              <button
                key={t.id}
                onClick={() => setTab(t.id)}
                className={`flex items-center gap-4 px-5 py-4 rounded-2xl text-[11px] font-black uppercase tracking-wider transition-all duration-300 ${tab === t.id ? 'bg-[#0B132B] text-white shadow-xl shadow-indigo-100 scale-105' : 'text-slate-500 hover:bg-slate-100'}`}
              >
                <t.icon size={18} strokeWidth={tab === t.id ? 2.5 : 2} />
                {t.label}
              </button>
            ))}
            
            <div className="mt-auto pt-8 border-t border-slate-200">
               <p className="text-[10px] font-black uppercase tracking-widest text-slate-400 mb-4 px-2">Signature Color</p>
               <div className="flex gap-3 px-2">
                 {COLORS.map(c => (
                   <button
                     key={c.id}
                     onClick={() => setSelectedColor(c.value)}
                     className={`w-7 h-7 rounded-full border-2 transition-all ${selectedColor === c.value ? 'scale-125 border-slate-300 shadow-md' : 'border-transparent hover:scale-110'}`}
                     style={{ background: c.value }}
                     title={c.label}
                   />
                 ))}
               </div>
            </div>
          </div>

          {/* Right Panel: Content */}
          <div className="flex-1 flex flex-col h-[500px]">
            <div className="p-6 border-b border-slate-50 flex justify-end">
              <button onClick={onClose} className="p-2 text-slate-400 hover:bg-slate-100 rounded-full transition-all">
                <X size={20} />
              </button>
            </div>
            
            <div className="flex-1 p-8 relative flex items-center justify-center">
              {tab === 'draw' && (
                <div className="w-full h-full relative">
                  <canvas
                    ref={canvasRef}
                    className="w-full h-full border-2 border-dashed border-slate-200 rounded-2xl bg-slate-50 cursor-crosshair"
                    onMouseDown={startDrawing}
                    onMouseMove={draw}
                    onMouseUp={stopDrawing}
                    onMouseLeave={stopDrawing}
                    onTouchStart={startDrawing}
                    onTouchMove={draw}
                    onTouchEnd={stopDrawing}
                  />
                  {hasContent && (
                    <button onClick={clear} className="absolute bottom-4 right-4 p-2 bg-white text-rose-500 rounded-xl shadow hover:bg-rose-50 transition-all border border-rose-100">
                      <Eraser size={20} />
                    </button>
                  )}
                </div>
              )}

              {tab === 'type' && (
                <div className="w-full h-full flex flex-col gap-6">
                  <div className="flex gap-4">
                    <div className="flex-1">
                      <label className="text-xs font-bold text-slate-700 mb-2 block">Signature Text</label>
                      <input 
                        type="text" 
                        value={sigText}
                        onChange={e => setSigText(e.target.value)}
                        className="w-full px-4 py-3 rounded-xl border border-slate-200 focus:border-indigo-500 focus:ring-2 focus:ring-indigo-200 outline-none transition-all"
                        placeholder="Type your name..."
                      />
                    </div>
                    <div className="w-48">
                      <label className="text-xs font-bold text-slate-700 mb-2 block">Font</label>
                      <select 
                        className="w-full px-4 py-3 rounded-xl border border-slate-200 focus:border-indigo-500 outline-none appearance-none bg-white"
                        onChange={e => setSelectedFont(FONTS.find(f => f.id === e.target.value) || FONTS[0])}
                        value={selectedFont.id}
                      >
                        <option value="arial">Arial</option>
                        {FONTS.map(f => <option key={f.id} value={f.id}>{f.name}</option>)}
                      </select>
                    </div>
                    <div className="w-32">
                      <label className="text-xs font-bold text-slate-700 mb-2 block">Text Size</label>
                      <select 
                        className="w-full px-4 py-3 rounded-xl border border-slate-200 focus:border-indigo-500 outline-none appearance-none bg-white"
                        onChange={e => setTextSize(Number(e.target.value))}
                        value={textSize}
                      >
                        <option value={18}>Small (18 px)</option>
                        <option value={24}>Medium (24 px)</option>
                        <option value={32}>Large (32 px)</option>
                        <option value={40}>Extra Large (40 px)</option>
                      </select>
                    </div>
                  </div>

                  <div className="flex-1 border-2 border-dashed border-slate-200 rounded-2xl bg-slate-50 relative flex items-center justify-center p-8 overflow-hidden">
                    {typePreviewUrl ? (
                      <img src={typePreviewUrl} alt="Signature Preview" className="max-w-full max-h-full object-contain pointer-events-none" />
                    ) : (
                      <p className="text-slate-400 font-medium">Live signature preview</p>
                    )}
                  </div>

                  <div className="flex items-center gap-3">
                    <input 
                      type="checkbox" 
                      id="incDateTime"
                      checked={includeDateTime}
                      onChange={e => setIncludeDateTime(e.target.checked)}
                      className="w-4 h-4 text-indigo-600 rounded"
                    />
                    <label htmlFor="incDateTime" className="text-sm font-semibold text-slate-600 cursor-pointer">Sign with Date and Time</label>
                  </div>
                </div>
              )}

              {tab === 'upload' && (
                <div className="w-full h-full flex flex-col gap-4">
                  {!uploadedImage ? (
                    <label className="flex-1 border-2 border-dashed border-indigo-200 bg-indigo-50/50 hover:bg-indigo-50 rounded-2xl flex flex-col items-center justify-center cursor-pointer transition-colors group">
                      <input type="file" accept="image/png, image/jpeg, image/jpg" onChange={handleFileUpload} className="hidden" />
                      <div className="p-4 bg-indigo-100 rounded-full text-indigo-500 group-hover:scale-110 transition-transform mb-4">
                        <Upload size={32} />
                      </div>
                      <p className="text-slate-600 font-bold">Click here to upload the files.</p>
                      <p className="text-xs text-slate-400 mt-2">Supports PNG, JPG, JPEG</p>
                    </label>
                  ) : (
                    <div className="flex-1 border-2 border-slate-100 bg-white rounded-2xl relative p-4 flex items-center justify-center group overflow-hidden">
                      <img src={uploadedImage} alt="Uploaded Signature" className="max-w-full max-h-full object-contain pointer-events-none" />
                      <button onClick={clear} className="absolute top-4 right-4 p-2 bg-white/90 text-rose-500 rounded-xl shadow-lg hover:bg-rose-50 transition-all border border-rose-100 opacity-0 group-hover:opacity-100">
                        <X size={20} />
                      </button>
                    </div>
                  )}
                </div>
              )}

              {tab === 'saved' && (
                <div className="w-full h-full flex items-center justify-center">
                  {!savedSignature ? (
                    <div className="text-center">
                      <p className="text-xl font-bold text-slate-400 mb-2">Signature Not Found !</p>
                      <p className="text-sm font-semibold bg-indigo-600 text-white px-4 py-1 inline-block rounded">No saved signature found.</p>
                    </div>
                  ) : (
                    <div className="w-full h-full border-2 border-slate-100 bg-white rounded-2xl p-8 flex items-center justify-center">
                       <img src={savedSignature} alt="Saved Signature" className="max-w-full max-h-full object-contain pointer-events-none" />
                    </div>
                  )}
                </div>
              )}
            </div>

            <div className="p-6 border-t border-slate-50 bg-slate-50/50 flex justify-between items-center">
               <button onClick={onClose} className="px-6 py-3 text-slate-500 font-bold hover:bg-slate-200 rounded-xl transition-all">Cancel</button>
               <button onClick={handleSave} className="px-6 py-3 bg-indigo-600 text-white font-bold rounded-xl shadow-lg hover:bg-indigo-700 transition-all shadow-indigo-200 flex items-center gap-2">
                 <Check size={18} /> Apply Signature
               </button>
            </div>
          </div>
        </div>
      </motion.div>
    </div>
  );
}
