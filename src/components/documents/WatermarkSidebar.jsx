import { useState, useEffect } from 'react';
import { Type, Settings, Sliders, Save, X } from 'lucide-react';
import AutoResizeTextarea from '../common/AutoResizeTextarea';

export default function WatermarkSidebar({ isOpen, onClose, onAdd, onChange, onSave, initialData }) {
  const [locationType, setLocationType] = useState(initialData?.locationType || 'centered');
  const [customLocation, setCustomLocation] = useState(initialData?.customLocation || { left: 10, right: '', top: 10, bottom: '' });
  
  const [opacity, setOpacity] = useState(initialData?.opacity !== undefined ? Math.round(initialData.opacity * 100) : 32);
  const [rotation, setRotation] = useState(initialData?.rotation !== undefined ? initialData.rotation : -45);
  const [text, setText] = useState(typeof initialData?.content === 'string' && !initialData.content.startsWith('data:image') ? initialData.content : 'Click to edit');

  // Retain these for backwards compatibility with the update object in DocumentDetail
  const font = initialData?.font || 'Helvetica';
  const fontSize = initialData?.fontSize || 60;
  const color = initialData?.color || '#ff0000';

  if (!isOpen) return null;

  useEffect(() => {
    if (initialData?.rotation !== undefined && initialData.rotation !== parseInt(rotation, 10)) {
      setRotation(initialData.rotation);
    }
  }, [initialData?.rotation]);

  useEffect(() => {
    if (initialData?.opacity !== undefined) {
      const newPct = Math.round(initialData.opacity * 100);
      if (newPct !== parseInt(opacity, 10)) {
        setOpacity(newPct);
      }
    }
  }, [initialData?.opacity]);

  useEffect(() => {
    if (!isOpen || !onChange) return;
    onChange({
      type: 'watermark',
      content: text,
      font,
      fontSize: parseInt(fontSize, 10) || 60,
      rotation: parseInt(rotation, 10) || 0,
      color,
      opacity: (parseInt(opacity, 10) || 100) / 100,
      locationType,
      customLocation
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [text, font, fontSize, rotation, color, opacity, locationType, customLocation, isOpen]);

  const handleSave = () => {
    const config = {
      type: 'watermark',
      content: text,
      font,
      fontSize: parseInt(fontSize, 10) || 60,
      rotation: parseInt(rotation, 10) || 0,
      color,
      opacity: (parseInt(opacity, 10) || 100) / 100,
      locationType,
      customLocation
    };

    if (onSave) {
      onSave();
    } else {
      onAdd(config);
      onClose();
    }
  };

  return (
    <div className="w-[380px] bg-white border-l border-slate-200 flex flex-col h-full overflow-hidden shrink-0 shadow-xl relative z-40">
      
      {/* Header */}
      <div className="px-6 py-5 border-b border-slate-100 bg-slate-50/50 flex items-center justify-between shrink-0">
        <div className="flex items-center gap-2.5">
          <div className="p-2 bg-primary-50 text-primary-600 rounded-xl">
            <Type size={18} strokeWidth={2.5} />
          </div>
          <h3 className="text-sm font-black text-slate-800 uppercase tracking-wider">Watermark Settings</h3>
        </div>
        <button 
          onClick={onClose}
          className="p-2 text-slate-400 hover:text-slate-600 hover:bg-slate-100 rounded-xl transition-all"
        >
          <X size={18} strokeWidth={2.5} />
        </button>
      </div>

      <div className="flex-1 overflow-y-auto p-6 space-y-8">
        
        {/* Text Input */}
        <div className="space-y-3">
          <div className="flex items-center gap-2">
            <Type size={16} className="text-slate-400" />
            <span className="text-xs font-black text-slate-800 uppercase tracking-wider">Watermark Text</span>
          </div>
          <AutoResizeTextarea
            value={text}
            onChange={(e) => setText(e.target.value)}
            minHeight={44}
            className="w-full border border-slate-200 rounded-xl p-3 text-sm text-slate-700 focus:border-primary-500 focus:ring-4 focus:ring-primary-500/10 outline-none bg-slate-50/50 transition-all placeholder:text-slate-400 font-medium"
            placeholder="Enter watermark text..."
          />
        </div>

        {/* Position */}
        <div className="space-y-4">
          <div className="flex items-center gap-2">
            <Settings size={16} className="text-slate-400" />
            <span className="text-xs font-black text-slate-800 uppercase tracking-wider">Position</span>
          </div>
          
          <div className="flex p-1 bg-slate-100 rounded-xl">
            <button
              onClick={() => setLocationType('centered')}
              className={`flex-1 py-2 text-xs font-bold rounded-lg transition-all ${
                locationType === 'centered' 
                  ? 'bg-white text-primary-600 shadow-sm' 
                  : 'text-slate-500 hover:text-slate-700'
              }`}
            >
              Centered
            </button>
            <button
              onClick={() => setLocationType('custom')}
              className={`flex-1 py-2 text-xs font-bold rounded-lg transition-all ${
                locationType === 'custom' 
                  ? 'bg-white text-primary-600 shadow-sm' 
                  : 'text-slate-500 hover:text-slate-700'
              }`}
            >
              Custom
            </button>
          </div>

          {locationType === 'custom' && (
            <div className="grid grid-cols-2 gap-3 p-4 bg-slate-50 rounded-xl border border-slate-100">
              {['left', 'right', 'top', 'bottom'].map((pos) => (
                <div key={pos} className="flex items-center justify-between gap-2">
                  <span className="text-[11px] font-bold text-slate-500 uppercase tracking-wider">{pos}</span>
                  <input 
                    type="text" 
                    value={customLocation[pos]} 
                    onChange={e => setCustomLocation({...customLocation, [pos]: e.target.value})} 
                    className="w-16 h-8 border border-slate-200 rounded-lg px-2 text-center text-xs font-medium text-slate-700 focus:border-primary-500 focus:ring-2 focus:ring-primary-500/20 outline-none bg-white transition-all" 
                  />
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Appearance */}
        <div className="space-y-5">
          <div className="flex items-center gap-2">
            <Sliders size={16} className="text-slate-400" />
            <span className="text-xs font-black text-slate-800 uppercase tracking-wider">Appearance</span>
          </div>

          <div className="space-y-4 bg-slate-50 p-4 rounded-xl border border-slate-100">
            {/* Opacity */}
            <div className="space-y-3">
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold text-slate-600">Opacity</span>
                <span className="text-xs font-black text-primary-600 bg-primary-50 px-2 py-0.5 rounded-md">{opacity}%</span>
              </div>
              <input 
                type="range" 
                min="0" max="100" 
                value={opacity} 
                onChange={e => setOpacity(e.target.value)}
                className="w-full h-1.5 bg-slate-200 rounded-lg appearance-none cursor-pointer accent-primary-500"
              />
            </div>

            <div className="w-full h-px bg-slate-200/60" />

            {/* Rotation */}
            <div className="space-y-3">
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold text-slate-600">Rotation</span>
                <span className="text-xs font-black text-primary-600 bg-primary-50 px-2 py-0.5 rounded-md">{rotation}°</span>
              </div>
              <input 
                type="range" 
                min="-90" max="90" 
                value={rotation} 
                onChange={e => setRotation(e.target.value)}
                className="w-full h-1.5 bg-slate-200 rounded-lg appearance-none cursor-pointer accent-primary-500"
              />
            </div>
          </div>
        </div>

      </div>

      {/* Footer Actions */}
      <div className="pl-6 pr-8 pt-5 pb-16 border-t border-slate-100 bg-white flex items-center justify-start gap-3 shrink-0 w-full box-border mt-auto">
        <button 
          onClick={onClose}
          className="px-5 py-2.5 bg-white border border-slate-200 text-slate-600 text-xs font-black tracking-wider uppercase rounded-xl hover:bg-slate-50 hover:border-slate-300 transition-all shrink-0"
        >
          Cancel
        </button>
        <button 
          onClick={handleSave}
          className="flex items-center gap-2 px-5 py-2.5 bg-primary-600 text-white text-xs font-black tracking-wider uppercase rounded-xl hover:bg-primary-700 shadow-lg shadow-primary-600/20 transition-all shrink-0"
        >
          <Save size={16} strokeWidth={2.5} />
          Save
        </button>
      </div>

    </div>
  );
}
