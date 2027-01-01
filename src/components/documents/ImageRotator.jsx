import React, { useState, useRef, useEffect } from 'react';
import { Eye, EyeOff, Loader2, AlertCircle } from 'lucide-react';

export default function ImageRotator({ url, title, rotation, cssRotation, isEditMode, zoom = 1, ocrData }) {
  const [naturalSize, setNaturalSize] = useState({ width: 0, height: 0 });
  const [visible, setVisible] = useState(true);
  const [isLoaded, setIsLoaded] = useState(false);
  const [hasError, setHasError] = useState(false);

  useEffect(() => {
    setIsLoaded(false);
    setHasError(false);
    setNaturalSize({ width: 0, height: 0 });
  }, [url]);

  const containerRef = useRef(null);
  
  const [containerSize, setContainerSize] = useState({ width: 0, height: 0 });
  
  React.useEffect(() => {
    if (!containerRef.current) return;
    const parent = containerRef.current.closest('#pdf-scroll-container');
    if (!parent) return; // Only observe the stable outer container

    // Initial size
    setContainerSize({ width: parent.clientWidth, height: parent.clientHeight });
    
    const observer = new ResizeObserver((entries) => {
      for (let entry of entries) {
        if (entry.contentRect.width > 0) {
          setContainerSize({ width: entry.contentRect.width, height: entry.contentRect.height });
        }
      }
    });
    observer.observe(parent);
    
    return () => observer.disconnect();
  }, []);

  const handleImageLoad = (e) => {
    setNaturalSize({
      width: e.target.naturalWidth,
      height: e.target.naturalHeight
    });
    if (containerRef.current) {
      const parent = containerRef.current.closest('#pdf-scroll-container');
      if (parent && parent.clientWidth > 0) {
        setContainerSize({ width: parent.clientWidth, height: parent.clientHeight });
      }
    }
    
    setHasError(false);
    setIsLoaded(true);
  };

  const handleImageError = () => {
    setHasError(true);
    setIsLoaded(true);
  };

  const isRotated = rotation % 180 !== 0;
  let imgSize = { width: naturalSize.width, height: naturalSize.height };
  
  if (naturalSize.width > 0 && containerSize.width > 0) {
    const nw = naturalSize.width;
    const nh = naturalSize.height;
    
    const padding = 16; // minimize unnecessary empty space
    const availableWidth = Math.max(1, containerSize.width - padding);
    const availableHeight = Math.max(1, containerSize.height - padding);
    
    // In edit mode, the wrapper handles rotation so ImageRotator receives rotation=0,
    // but we still need the true rotation (cssRotation) to calculate the visual bounds correctly!
    const trueRotation = cssRotation !== undefined ? cssRotation : rotation;
    const isRotatedVisually = trueRotation % 180 !== 0;
    
    const visualWidth = isRotatedVisually ? nh : nw;
    const visualHeight = isRotatedVisually ? nw : nh;
    
    const scaleX = availableWidth / visualWidth;
    const scaleY = availableHeight / visualHeight;
    
    // Scale image to fill available width of the viewer (matching PDF viewer behavior),
    // and when visually rotated, fit both width and height so it doesn't get cut off.
    const baseScale = isRotatedVisually ? Math.min(scaleX, Math.max(0.3, scaleY)) : scaleX;
    
    imgSize = {
      width: nw * baseScale,
      height: nh * baseScale
    };
  }

  return (
    <div ref={containerRef} className="flex flex-col w-fit h-fit p-4 mx-auto">
      {ocrData && ocrData.length > 0 && (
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
      )}

      {!isLoaded && !hasError && (
        <div className="absolute inset-0 flex flex-col items-center justify-center p-12 text-slate-400 z-10 bg-[#f1f5f9]">
          <Loader2 size={32} className="animate-spin mb-4" />
          <p className="text-sm font-medium">Loading image...</p>
        </div>
      )}

      {hasError ? (
        <div className="flex flex-col items-center justify-center p-12 text-rose-500">
          <AlertCircle size={32} className="mb-3" />
          <p className="text-sm font-bold">Failed to load image</p>
        </div>
      ) : (
        <>

      {/* The bounding box that reserves layout space for scrollbars */}
      <div 
        style={{
          width: isRotated ? (imgSize.height * zoom) : (imgSize.width * zoom),
          height: isRotated ? (imgSize.width * zoom) : (imgSize.height * zoom),
          position: 'relative',
          visibility: isLoaded ? 'visible' : 'hidden'
        }}
      >
        {/* The actual content that gets visually rotated */}
        <div 
          style={{
            width: imgSize.width * zoom,
            height: imgSize.height * zoom,
            position: isRotated ? 'absolute' : 'relative',
            left: isRotated ? '50%' : 0,
            top: isRotated ? '50%' : 0,
            transform: isRotated 
              ? `translate(-50%, -50%) rotate(${rotation}deg)` 
              : (rotation ? `rotate(${rotation}deg)` : 'none'),
            transformOrigin: 'center center'
          }}
        >
          <img 
            src={url} 
            alt={title} 
            onLoad={handleImageLoad}
            onError={handleImageError}
            style={{ width: '100%', height: '100%', display: 'block' }} 
            className="select-none" 
          />
          
          {visible && ocrData && ocrData.length > 0 && (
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
        </div>
      </div>
        </>
      )}
    </div>
  );
}
