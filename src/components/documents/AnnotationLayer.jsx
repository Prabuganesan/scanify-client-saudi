import { useState, useRef, useEffect } from 'react';
import { AnimatePresence } from 'framer-motion';
import { Check, Edit, EyeOff, Move, RotateCw, Save, Settings2, Trash2, Type, Upload, X } from 'lucide-react';
import ConfirmDialog from '../common/ConfirmDialog';
import Tooltip from '../common/Tooltip';

const getLocalCoordinates = (e, container, rotation) => {
  if (!container) return { x: 0, y: 0 };
  const rect = container.getBoundingClientRect();
  const dx = e.clientX - rect.left;
  const dy = e.clientY - rect.top;
  const W = container.offsetWidth || rect.width || 1;
  const H = container.offsetHeight || rect.height || 1;
  
  const rot = ((rotation || 0) % 360 + 360) % 360;
  if (rot === 90) return { x: dy, y: H - dx };
  if (rot === 180) return { x: W - dx, y: H - dy };
  if (rot === 270) return { x: W - dy, y: dx };
  return { x: dx, y: dy };
};

export default function AnnotationLayer({ 
  annotations = [], 
  activeTool, 
  onAddAnnotation, 
  onUpdateAnnotation, 
  onDeleteAnnotation,
  onEdit,
  editingWatermarkId,
  zoom = 1,
  cssScale = 1,
  rotation = 0,
  highlightColor = '#facc15',
  highlightThickness = 10,
  isTextOnlyHighlight = false,
  isEraserActive = false,
  currentPage = 1,
  pageNum,
  isDocumentRendered = true,
  onReplaceSignature,
  children 
}) {
  const activePage = pageNum !== undefined ? pageNum : (currentPage || 1);
  const containerRef = useRef(null);
  const [isDrawing, setIsDrawing] = useState(false);
  const [startPos, setStartPos] = useState(null);
  const [selectedId, setSelectedId] = useState(null);
  const [activePopover, setActivePopover] = useState(null); // { id, type }
  const [scrollOffset, setScrollOffset] = useState({ x: 0, y: 0 });
  const [currentStroke, setCurrentStroke] = useState([]);

  useEffect(() => {
    const handleGlobalClick = () => setActivePopover(null);
    window.addEventListener('click', handleGlobalClick);
    return () => window.removeEventListener('click', handleGlobalClick);
  }, []);

  const contentRef = useRef(null);
  const [contentSize, setContentSize] = useState({ width: '100%', height: '100%' });
  const initialMainWidthRef = useRef(null);
  const initialMainHeightRef = useRef(null);

  useEffect(() => {
    if (!contentRef.current) return;
    const observer = new ResizeObserver((entries) => {
      for (let entry of entries) {
        const w = entry.contentRect.width;
        const h = entry.contentRect.height;
        setContentSize({ width: w, height: h });
        if (typeof w === 'number' && w > 100) {
          if (!initialMainWidthRef.current) {
            initialMainWidthRef.current = w;
          }
          if ((!initialMainHeightRef.current || initialMainHeightRef.current > 2000) && typeof h === 'number' && h > 100 && h < 2000) {
            initialMainHeightRef.current = h;
          }
        }
      }
    });
    observer.observe(contentRef.current);
    return () => observer.disconnect();
  }, [children]);

  useEffect(() => {
    const scrollContainer = document.getElementById('pdf-scroll-container');
    if (!scrollContainer) return;
    const handleScroll = () => {
      setScrollOffset({
        x: scrollContainer.scrollLeft,
        y: scrollContainer.scrollTop
      });
    };
    scrollContainer.addEventListener('scroll', handleScroll);
    handleScroll();
    return () => window.removeEventListener('scroll', handleScroll);
  }, [children]);

  const currentContainerWidth = typeof contentSize.width === 'number' ? contentSize.width : (containerRef.current?.offsetWidth || 0);
  const currentContainerHeight = typeof contentSize.height === 'number' ? contentSize.height : (containerRef.current?.offsetHeight || 0);
  const singlePageHeight = currentContainerHeight || initialMainHeightRef.current || 1050;

  const handleMouseDown = (e) => {
    if (!activeTool || activeTool === 'pointer' || activeTool === 'watermark') return;
    
    // Disable native drag for images to prevent breaking custom drag
    if (e.target.tagName.toLowerCase() === 'img') e.preventDefault();
    
    const { x, y } = getLocalCoordinates(e, containerRef.current, rotation);

    if (activeTool === 'highlight') {
      setIsDrawing(true);
      setStartPos({ x, y });
      if (!isTextOnlyHighlight && !isEraserActive) {
        setCurrentStroke([{ x, y }]);
      }
    } else if (activeTool === 'text') {
      const baseW = currentContainerWidth || initialMainWidthRef.current || 800;
      const baseH = singlePageHeight || 1050;
      onAddAnnotation({
        id: Date.now(),
        type: 'text',
        content: 'Type here...',
        x,
        y: y - 15,
        width: 150,
        height: 40,
        normX: x / baseW,
        normY: (y - 15) / baseH,
        normW: 150 / baseW,
        normH: 40 / baseH,
        page: activePage,
        containerWidth: baseW,
        containerHeight: baseH,
        color: '#000000',
        fontSize: 14,
        timestamp: new Date().toISOString()
      });
    }
  };

  const handleMouseMove = (e) => {
    if (!isDrawing || activeTool !== 'highlight') return;

    const { x: currentX, y: currentY } = getLocalCoordinates(e, containerRef.current, rotation);

    if (!isTextOnlyHighlight && !isEraserActive) {
      setCurrentStroke(prev => [...prev, { x: currentX, y: currentY }]);
    }
  };

  const handleMouseUp = (e) => {
    if (isDrawing && activeTool === 'highlight' && !isEraserActive) {
      const { x: endX, y: endY } = getLocalCoordinates(e, containerRef.current, rotation);
      const baseW = currentContainerWidth || initialMainWidthRef.current || 800;
      const baseH = singlePageHeight || 1050;

      if (isTextOnlyHighlight) {
        const width = Math.abs(endX - startPos.x);
        const height = Math.abs(endY - startPos.y);
        const x = Math.min(startPos.x, endX);
        const y = Math.min(startPos.y, endY);

        if (width > 5 && height > 5) {
          onAddAnnotation({
            id: Date.now(),
            type: 'highlight',
            x,
            y,
            width,
            height,
            normX: x / baseW,
            normY: y / baseH,
            normW: width / baseW,
            normH: height / baseH,
            page: activePage,
            containerWidth: baseW,
            containerHeight: baseH,
            color: highlightColor,
            opacity: 0.3,
            timestamp: new Date().toISOString()
          });
        }
      } else {
        if (currentStroke.length > 2) {
          // Calculate bounding box for the SVG container
          const xs = currentStroke.map(p => p.x);
          const ys = currentStroke.map(p => p.y);
          const minX = Math.min(...xs) - highlightThickness;
          const minY = Math.min(...ys) - highlightThickness;
          const maxX = Math.max(...xs) + highlightThickness;
          const maxY = Math.max(...ys) + highlightThickness;

          // Normalize points relative to bounding box
          const normalizedPoints = currentStroke.map(p => ({
            x: p.x - minX,
            y: p.y - minY
          }));

          const strokeWidth = maxX - minX;
          const strokeHeight = maxY - minY;

          onAddAnnotation({
            id: Date.now(),
            type: 'highlight_stroke',
            x: minX,
            y: minY,
            width: strokeWidth,
            height: strokeHeight,
            normX: minX / baseW,
            normY: minY / baseH,
            normW: strokeWidth / baseW,
            normH: strokeHeight / baseH,
            page: activePage,
            containerWidth: baseW,
            containerHeight: baseH,
            points: normalizedPoints,
            color: highlightColor,
            thickness: highlightThickness,
            opacity: 0.5,
            timestamp: new Date().toISOString()
          });
        }
      }
    }
    setIsDrawing(false);
    setStartPos(null);
    setCurrentStroke([]);
  };

  const isRotated = rotation % 180 !== 0;

  return (
    <div 
      className="relative mx-auto flex flex-col"
      style={{ 
        width: isRotated ? (typeof contentSize.height === 'number' ? `${contentSize.height}px` : contentSize.height) : 'fit-content',
        height: isRotated ? (typeof contentSize.width === 'number' ? `${contentSize.width}px` : contentSize.width) : 'fit-content'
      }}
    >
      <div 
        className="relative flex-none"
        style={{ 
          width: isRotated ? (typeof contentSize.width === 'number' ? `${contentSize.width}px` : contentSize.width) : 'fit-content',
          height: isRotated ? (typeof contentSize.height === 'number' ? `${contentSize.height}px` : contentSize.height) : 'fit-content',
          position: isRotated ? 'absolute' : 'relative',
          left: isRotated ? '50%' : 0,
          top: isRotated ? '50%' : 0,
          transformOrigin: 'center center',
          transform: isRotated ? `translate(-50%, -50%) rotate(${rotation}deg)` : `rotate(${rotation}deg)`
        }}
      >
        <div 
          ref={containerRef}
          className={`absolute inset-0 z-20 overflow-hidden ${activeTool && activeTool !== 'pointer' && activeTool !== 'watermark' ? (isEraserActive ? 'cursor-[url(data:image/svg+xml;base64,PHN2ZyB4bWxucz0iaHR0cDovL3d3dy53My5vcmcvMjAwMC9zdmciIHdpZHRoPSIyNCIgaGVpZ2h0PSIyNCIgdmlld0JveD0iMCAwIDI0IDI0IiBmaWxsPSJub25lIiBzdHJva2U9ImN1cnJlbnRDb2xvciIgc3Ryb2tlLXdpZHRoPSIyIiBzdHJva2UtbGluZWNhcD0icm91bmQiIHN0cm9rZS1saW5lam9pbj0icm91bmQiPjxwYXRoIGQ9Im03IDIxLTIuNy0yLjdhNC4zIDQuMyAwIDAgMSAwLTYuMWw5LjItOS4yYTIuNSAyLjUgMCAwIDEgMy42IDNsLTUuNiA1LjZMMTcgMjFoLTciLz48L3N2Zz4=),_crosshair]' : 'cursor-crosshair') + ' pointer-events-auto' : 'pointer-events-none'}`}
          style={{ visibility: isDocumentRendered ? 'visible' : 'hidden' }}
        onMouseDown={handleMouseDown}
        onMouseMove={handleMouseMove}
        onMouseUp={handleMouseUp}
        onMouseLeave={handleMouseUp}
      >
        {isDrawing && activeTool === 'highlight' && !isTextOnlyHighlight && currentStroke.length > 1 && (
          <svg className="absolute inset-0 pointer-events-none w-full h-full" style={{ zIndex: 100 }}>
            <path
              d={`M ${currentStroke.map(p => `${p.x},${p.y}`).join(' L ')}`}
              fill="none"
              stroke={highlightColor}
              strokeWidth={highlightThickness}
              strokeLinecap="round"
              strokeLinejoin="round"
              opacity="0.5"
            />
          </svg>
        )}
        <AnimatePresence>
          {annotations.filter(ann => {
            const targetPage = ann.pageIndex !== undefined ? ann.pageIndex : (ann.page !== undefined ? ann.page : 1);
            return targetPage === activePage;
          }).map((ann) => {
              const isEditable = activeTool && (
                activeTool === ann.type ||
                (activeTool === 'highlight' && (ann.type === 'highlight' || ann.type === 'highlight_stroke'))
              );
              
              return (
              <AnnotationItem
                key={ann.id}
                annotation={ann}
                zoom={zoom}
                currentContainerWidth={currentContainerWidth}
                currentContainerHeight={currentContainerHeight}
                initialMainWidthRef={initialMainWidthRef}
                initialMainHeightRef={initialMainHeightRef}
                isEditable={isEditable}
                isSelected={isEditable ? (ann.type === 'watermark' ? (editingWatermarkId === ann.id) : (selectedId === ann.id)) : false}
                isEditing={editingWatermarkId === ann.id}
                onSelect={(id) => {
                  if (id === null) {
                    setSelectedId(null);
                  } else {
                    if (!isEditable) return;
                    if (ann.type !== 'watermark') {
                      setSelectedId(ann.id);
                    }
                  }
                }}
                onUpdate={onUpdateAnnotation}
                onDelete={onDeleteAnnotation}
                onEdit={onEdit}
                activePopover={activePopover}
                setActivePopover={setActivePopover}
                isEraserActive={isEraserActive}
                rotation={rotation}
                onReplaceSignature={onReplaceSignature}
              />
              );
          })}
        </AnimatePresence>
      </div>
      
      {/* The actual document content (iframe/img) */}
      <div ref={contentRef} className="relative z-10 w-fit h-fit">
        {children}
      </div>
      </div>
    </div>
  );
}

function AnnotationItem({ 
  annotation, 
  zoom, 
  currentContainerWidth,
  currentContainerHeight,
  initialMainWidthRef,
  initialMainHeightRef,
  isEditable, 
  isSelected, 
  isEditing, 
  onSelect, 
  onUpdate, 
  onDelete, 
  onEdit, 
  activePopover, 
  setActivePopover, 
  isEraserActive, 
  rotation, 
  onReplaceSignature 
}) {
  const [isDragging, setIsDragging] = useState(false);
  const [dragOffset, setDragOffset] = useState({ x: 0, y: 0 });
  const [backupState, setBackupState] = useState(null);
  const [hasUnsavedChanges, setHasUnsavedChanges] = useState(false);
  const [showDeleteConfirm, setShowDeleteConfirm] = useState(false);
  const fileInputRef = useRef(null);
  const itemRef = useRef(null);

  const baseWidth = annotation.containerWidth || initialMainWidthRef?.current || currentContainerWidth || 800;
  const baseHeight = annotation.containerHeight || initialMainHeightRef?.current || currentContainerHeight || 1050;

  const targetW = currentContainerWidth || baseWidth;
  const targetH = currentContainerHeight || baseHeight;

  const xRatio = annotation.xRatio !== undefined ? annotation.xRatio : (annotation.normX !== undefined ? annotation.normX : ((annotation.x || 0) / baseWidth));
  const yRatio = annotation.yRatio !== undefined ? annotation.yRatio : (annotation.normY !== undefined ? annotation.normY : ((annotation.y || 0) / baseHeight));
  const widthRatio = annotation.widthRatio !== undefined ? annotation.widthRatio : (annotation.normW !== undefined ? annotation.normW : ((annotation.width || 150) / baseWidth));
  const heightRatio = annotation.heightRatio !== undefined ? annotation.heightRatio : (annotation.normH !== undefined ? annotation.normH : ((annotation.height || 50) / baseHeight));

  useEffect(() => {
    if (isSelected && !backupState) {
      setBackupState({ ...annotation });
      setHasUnsavedChanges(false);
    } else if (!isSelected) {
      setBackupState(null);
      setHasUnsavedChanges(false);
    }
  }, [isSelected]);

  useEffect(() => {
    if (isSelected && backupState && annotation.content !== backupState.content) {
      setHasUnsavedChanges(true);
    }
  }, [annotation.content, isSelected]);

  const handleResizePointerDown = (e, corner) => {
    e.stopPropagation();
    e.preventDefault();
    setIsDragging(true);
    
    const startX = e.clientX;
    const startY = e.clientY;
    const rot = ((rotation || 0) % 360 + 360) % 360;

    const handlePointerMove = (moveEvent) => {
      const deltaX = moveEvent.clientX - startX;
      const deltaY = moveEvent.clientY - startY;
      let dx = deltaX, dy = deltaY;
      
      if (rot === 90) { dx = deltaY; dy = -deltaX; }
      else if (rot === 180) { dx = -deltaX; dy = -deltaY; }
      else if (rot === 270) { dx = -deltaY; dy = deltaX; }

      const startLeft = xRatio * targetW;
      const startTop = yRatio * targetH;
      const startW = widthRatio * targetW;
      const startH = heightRatio * targetH;

      const aspect = startW / (startH || 1);
      let newWidth = startW;
      let newHeight = startH;
      let newX = startLeft;
      let newY = startTop;

      if (corner.includes('e')) newWidth = Math.max(20, startW + dx);
      if (corner.includes('s')) newHeight = Math.max(20, startH + dy);
      if (corner.includes('w')) {
        const diff = Math.min(startW - 20, dx);
        newWidth = startW - diff;
        newX = startLeft + diff;
      }
      if (corner.includes('n')) {
        const diff = Math.min(startH - 20, dy);
        newHeight = startH - diff;
        newY = startTop + diff;
      }

      if (['se', 'sw', 'ne', 'nw'].includes(corner)) {
        if (corner.includes('e') || corner.includes('w')) {
          newHeight = newWidth / aspect;
          if (corner.includes('n')) newY = startTop + startH - newHeight;
        } else {
          newWidth = newHeight * aspect;
          if (corner.includes('w')) newX = startTop + startW - newWidth;
        }
      }

      setDragOffset({
        x: newX - startLeft,
        y: newY - startTop,
        w: newWidth - startW,
        h: newHeight - startH
      });
    };

    const handlePointerUp = () => {
      setIsDragging(false);
      window.removeEventListener('pointermove', handlePointerMove);
      window.removeEventListener('pointerup', handlePointerUp);
      
      setDragOffset(currentOffset => {
        if (currentOffset.x !== 0 || currentOffset.y !== 0 || currentOffset.w !== 0 || currentOffset.h !== 0) {
          const finalLeft = (xRatio * targetW) + (currentOffset.x || 0);
          const finalTop = (yRatio * targetH) + (currentOffset.y || 0);
          const finalW = (widthRatio * targetW) + (currentOffset.w || 0);
          const finalH = (heightRatio * targetH) + (currentOffset.h || 0);

          const newXRatio = finalLeft / targetW;
          const newYRatio = finalTop / targetH;
          const newWRatio = finalW / targetW;
          const newHRatio = finalH / targetH;

          onUpdate(annotation.id, {
            x: finalLeft,
            y: finalTop,
            width: finalW,
            height: finalH,
            xRatio: newXRatio,
            yRatio: newYRatio,
            widthRatio: newWRatio,
            heightRatio: newHRatio,
            normX: newXRatio,
            normY: newYRatio,
            normW: newWRatio,
            normH: newHRatio,
            containerWidth: targetW,
            containerHeight: targetH,
            skipSave: true
          });
          setHasUnsavedChanges(true);
        }
        return { x: 0, y: 0, w: 0, h: 0 };
      });
    };

    window.addEventListener('pointermove', handlePointerMove);
    window.addEventListener('pointerup', handlePointerUp);
  };


  const handlePointerDown = (e) => {
    const isTextOnlyHighlight = annotation.type === 'highlight' && annotation.opacity < 0.5;
    if (annotation.type === 'highlight' && !isTextOnlyHighlight) return;
    if (!isSelected && !isEditable) return;
    e.stopPropagation();
    e.preventDefault();
    setIsDragging(true);
    if (!isSelected) onSelect();
    
    const startX = e.clientX;
    const startY = e.clientY;
    const rot = ((rotation || 0) % 360 + 360) % 360;
    
    const handlePointerMove = (moveEvent) => {
      const deltaX = moveEvent.clientX - startX;
      const deltaY = moveEvent.clientY - startY;
      let dx = deltaX, dy = deltaY;
      
      if (rot === 90) { dx = deltaY; dy = -deltaX; }
      else if (rot === 180) { dx = -deltaX; dy = -deltaY; }
      else if (rot === 270) { dx = -deltaY; dy = deltaX; }

      const startLeft = xRatio * targetW;
      const startTop = yRatio * targetH;
      const curW = widthRatio * targetW;
      const curH = heightRatio * targetH;
      
      let newX = startLeft + dx;
      let newY = startTop + dy;
      
      if (newX < 0) newX = 0;
      if (newY < 0) newY = 0;
      if (newX + curW > targetW) newX = targetW - curW;
      if (newY + curH > targetH) newY = targetH - curH;

      dx = newX - startLeft;
      dy = newY - startTop;
      
      setDragOffset({
        x: dx,
        y: dy
      });
    };
    
    const handlePointerUp = () => {
      setIsDragging(false);
      window.removeEventListener('pointermove', handlePointerMove);
      window.removeEventListener('pointerup', handlePointerUp);
      
      setDragOffset(currentOffset => {
        if (currentOffset.x !== 0 || currentOffset.y !== 0) {
          const finalLeft = (xRatio * targetW) + (currentOffset.x || 0);
          const finalTop = (yRatio * targetH) + (currentOffset.y || 0);
          const finalW = widthRatio * targetW;
          const finalH = heightRatio * targetH;

          const newXRatio = finalLeft / targetW;
          const newYRatio = finalTop / targetH;

          onUpdate(annotation.id, {
            x: finalLeft,
            y: finalTop,
            width: finalW,
            height: finalH,
            xRatio: newXRatio,
            yRatio: newYRatio,
            widthRatio,
            heightRatio,
            normX: newXRatio,
            normY: newYRatio,
            normW: widthRatio,
            normH: heightRatio,
            containerWidth: targetW,
            containerHeight: targetH,
            skipSave: true
          });
          setHasUnsavedChanges(true);
        }
        return { x: 0, y: 0 };
      });
    };
    
    window.addEventListener('pointermove', handlePointerMove);
    window.addEventListener('pointerup', handlePointerUp);
  };

  const isWatermark = annotation.type === 'watermark';

  const currentLeft = (xRatio * targetW) + (dragOffset.x || 0);
  const currentTop = (yRatio * targetH) + (dragOffset.y || 0);
  const currentWidth = (widthRatio * targetW) + (dragOffset.w || 0);
  const currentHeight = (heightRatio * targetH) + (dragOffset.h || 0);
  
  const style = {
    left: `${currentLeft}px`,
    top: `${currentTop}px`,
    width: `${currentWidth}px`,
    height: `${currentHeight}px`,
    position: 'absolute',
    zIndex: isSelected ? 50 : 30,
    cursor: isDragging ? 'grabbing' : (isSelected && annotation.type !== 'highlight' ? 'grab' : 'default'),
    userSelect: 'none'
  };

  if (annotation.type === 'highlight') {
    return (
      <div
        onClick={(e) => { 
          e.stopPropagation(); 
          if (isEraserActive) {
            onDelete(annotation.id);
          } else {
            onSelect(); 
          }
        }}
        onMouseEnter={(e) => {
          if (isEraserActive && e.buttons === 1) onDelete(annotation.id);
        }}
        style={{
          ...style,
          backgroundColor: annotation.color,
          opacity: annotation.opacity,
          borderRadius: '2px',
          border: isSelected && !isEraserActive ? '1.5px solid #4f46e5' : 'none',
          boxShadow: isSelected && !isEraserActive ? '0 0 10px rgba(79, 70, 229, 0.4)' : 'none',
          pointerEvents: (isEditable || isEraserActive || isSelected) ? 'auto' : 'none'
        }}
      >
        {isSelected && !isEraserActive && (
          <div className="absolute -top-10 left-1/2 -translate-x-1/2 flex items-center gap-1.5 p-1.5 bg-white border border-slate-200 shadow-xl rounded-lg z-[100] pointer-events-auto">
             {['#facc15', '#4ade80', '#60a5fa', '#f87171'].map(color => (
               <button 
                 key={color} 
                 onClick={(e) => { e.stopPropagation(); onUpdate(annotation.id, { color }); }}
                 className="w-4 h-4 rounded-full border border-slate-200" 
                 style={{ background: color }} 
               />
             ))}
             <div className="w-px h-3 bg-slate-200 mx-1" />
             <button onClick={(e) => { e.stopPropagation(); onDelete(annotation.id); }} className="text-slate-400 hover:text-rose-500"><Trash2 size={14}/></button>
          </div>
        )}
      </div>
    );
  }

  if (annotation.type === 'highlight_stroke') {
    return (
      <div
        onClick={(e) => { 
          e.stopPropagation(); 
          if (isEraserActive) {
            onDelete(annotation.id);
          } else {
            onSelect(); 
          }
        }}
        onMouseEnter={(e) => {
          if (isEraserActive && e.buttons === 1) onDelete(annotation.id);
        }}
        style={{
          ...style,
          pointerEvents: (isEditable || isEraserActive || isSelected) ? 'auto' : 'none'
        }}
        className={isSelected && !isEraserActive ? 'ring-1 ring-indigo-500 rounded' : ''}
      >
        <svg className="w-full h-full pointer-events-none" viewBox={`0 0 ${annotation.width || 0} ${annotation.height || 0}`} preserveAspectRatio="none">
          <path
            d={`M ${annotation.points.map(p => `${p.x},${p.y}`).join(' L ')}`}
            fill="none"
            stroke={annotation.color}
            strokeWidth={annotation.thickness}
            strokeLinecap="round"
            strokeLinejoin="round"
            opacity={annotation.opacity}
          />
        </svg>
        {isSelected && !isEraserActive && (
          <div className="absolute -top-10 left-1/2 -translate-x-1/2 flex items-center gap-1.5 p-1.5 bg-white border border-slate-200 shadow-xl rounded-lg z-[100] pointer-events-auto">
             {['#facc15', '#4ade80', '#60a5fa', '#f472b6', '#ef4444'].map(color => (
               <button 
                 key={color} 
                 onClick={(e) => { e.stopPropagation(); onUpdate(annotation.id, { color }); }}
                 className="w-4 h-4 rounded-full border border-slate-200" 
                 style={{ background: color }} 
               />
             ))}
             <div className="w-px h-3 bg-slate-200 mx-1" />
             <button onClick={(e) => { e.stopPropagation(); onDelete(annotation.id); }} className="text-slate-400 hover:text-rose-500"><Trash2 size={14}/></button>
          </div>
        )}
      </div>
    );
  }

  if (annotation.type === 'text') {
    return (
      <div
        onClick={(e) => { e.stopPropagation(); onSelect(); }}
        onPointerDown={(e) => {
           if (isEraserActive) return;
           handlePointerDown(e);
        }}
        style={{ ...style, pointerEvents: (isEditable || isEraserActive || isSelected) ? 'auto' : 'none' }}
        className={`group p-1 rounded transition-shadow ${isSelected ? 'ring-1 ring-indigo-500 shadow-lg' : 'hover:ring-1 hover:ring-slate-300'}`}
      >
        <textarea
          value={annotation.content}
          onChange={(e) => onUpdate(annotation.id, { content: e.target.value })}
          className="w-full h-full bg-transparent border-none outline-none resize-none overflow-hidden font-medium text-slate-800 focus:ring-0"
          style={{ 
            fontSize: `${annotation.fontSize}px`, 
            color: annotation.color,
          }}
          spellCheck={false}
        />
        
        {isSelected && (
          <div className="absolute -right-2 -top-2 flex gap-1">
             <button onClick={(e) => { e.stopPropagation(); onDelete(annotation.id); }} 
               className="w-5 h-5 bg-white border border-slate-200 rounded-full flex items-center justify-center text-slate-400 hover:text-rose-500 hover:border-rose-200 shadow-sm transition-all">
               <Trash2 size={10} />
             </button>
          </div>
        )}
      </div>
    );
  }

  if (['signature', 'stamp', 'drawing'].includes(annotation.type)) {
    return (
      <div
        ref={itemRef}
        onClick={(e) => { 
          if (annotation.permanent) return;
          e.stopPropagation(); 
          onSelect(); 
        }}
        onPointerDown={!annotation.permanent ? handlePointerDown : undefined}
        style={{ ...style, pointerEvents: (isEditable || isEraserActive || isSelected) ? 'auto' : 'none' }}
        className={`group ${isSelected && !annotation.permanent ? 'ring-[2px] ring-blue-500 ring-offset-2 rounded shadow-2xl' : ''} ${annotation.permanent ? 'opacity-80' : ''}`}
      >
        {annotation.content?.startsWith('data:image') ? (
           <img src={annotation.content} alt={annotation.type} className="w-full h-full object-contain pointer-events-none" />
        ) : (
           <p className="text-[10px] text-slate-400 font-bold uppercase tracking-tighter w-full h-full flex items-center justify-center border-2 border-dashed border-slate-300">Signature</p>
        )}
        
        {/* Resize Handles */}
        {!annotation.permanent && isSelected && (
          <>
            <div className="absolute -top-1.5 -left-1.5 w-3.5 h-3.5 bg-white border-2 border-blue-500 rounded-full cursor-nwse-resize z-50 shadow-sm" onPointerDown={(e) => handleResizePointerDown(e, 'nw')} />
            <div className="absolute -top-1.5 -right-1.5 w-3.5 h-3.5 bg-white border-2 border-blue-500 rounded-full cursor-nesw-resize z-50 shadow-sm" onPointerDown={(e) => handleResizePointerDown(e, 'ne')} />
            <div className="absolute -bottom-1.5 -left-1.5 w-3.5 h-3.5 bg-white border-2 border-blue-500 rounded-full cursor-nesw-resize z-50 shadow-sm" onPointerDown={(e) => handleResizePointerDown(e, 'sw')} />
            <div className="absolute -bottom-1.5 -right-1.5 w-3.5 h-3.5 bg-white border-2 border-blue-500 rounded-full cursor-nwse-resize z-50 shadow-sm" onPointerDown={(e) => handleResizePointerDown(e, 'se')} />
          </>
        )}

        {/* Editing Toolbar */}
        {!annotation.permanent && isSelected && (
          <div className="absolute top-full left-1/2 -translate-x-1/2 mt-4 flex items-center gap-2 p-1.5 bg-white border border-slate-200 shadow-2xl rounded-xl z-[100] pointer-events-auto w-max" style={{ transform: `translateX(-50%) rotate(-${rotation}deg)` }}>
             <input 
               type="file" 
               ref={fileInputRef}
               className="hidden" 
               accept="image/png, image/jpeg, image/jpg" 
               onChange={(e) => {
                 const file = e.target.files[0];
                 if (file) {
                   const reader = new FileReader();
                   reader.onload = (ev) => {
                      onUpdate(annotation.id, { content: ev.target.result, skipSave: true });
                      setHasUnsavedChanges(true);
                   };
                   reader.readAsDataURL(file);
                 }
                 e.target.value = null;
               }} 
             />
             <Tooltip content="Replace">
               <button onClick={(e) => { 
                 e.stopPropagation(); 
                 if (onReplaceSignature) {
                   onReplaceSignature(annotation.id);
                 } else {
                   fileInputRef.current?.click(); 
                 }
               }} className="flex items-center gap-1.5 px-3 py-2 text-indigo-600 hover:bg-indigo-50 hover:text-indigo-700 font-bold text-[11px] uppercase tracking-wider rounded-lg transition-all" aria-label="Replace">
                 <Upload size={14} strokeWidth={2.5} /> Replace
               </button>
             </Tooltip>

             <Tooltip content="Cancel">
               <button onClick={(e) => { 
                  e.stopPropagation(); 
                  if (backupState) {
                     onUpdate(annotation.id, backupState);
                  }
                  if (annotation.isNew && !hasUnsavedChanges) {
                     onDelete(annotation.id);
                  } else if (annotation.isNew) {
                     onDelete(annotation.id);
                  }
                  onSelect(null);
                  setHasUnsavedChanges(false);
               }} className="flex items-center gap-1.5 px-3 py-2 text-slate-500 hover:bg-slate-100 hover:text-slate-700 font-bold text-[11px] uppercase tracking-wider rounded-lg transition-all" aria-label="Cancel">
                 <X size={14} strokeWidth={2.5} /> Cancel
               </button>
             </Tooltip>

             <Tooltip content="Save">
               <button 
                 onClick={(e) => { 
                   e.stopPropagation(); 
                   onSelect(null);
                   setHasUnsavedChanges(false);
                   onUpdate(annotation.id, { isNew: false, needsSaveCommit: true });
                 }} 
                 disabled={!hasUnsavedChanges && !annotation.isNew}
                 className={`flex items-center gap-1.5 px-3 py-2 font-bold text-[11px] uppercase tracking-wider rounded-lg transition-all shadow-sm ${(!hasUnsavedChanges && !annotation.isNew) ? 'bg-slate-100 text-slate-400 cursor-not-allowed' : 'bg-indigo-600 text-white hover:bg-indigo-700 hover:shadow-md'}`} aria-label="Save">
                 <Check size={14} strokeWidth={2.5} /> Save
               </button>
             </Tooltip>

             <div className="w-px h-5 bg-slate-200 mx-1" />

             <Tooltip content="Delete">
               <button onClick={(e) => { 
                  e.stopPropagation(); 
                  setShowDeleteConfirm(true);
               }} className="p-2 text-slate-400 hover:bg-rose-50 hover:text-rose-500 rounded-lg transition-all" aria-label="Delete">
                 <Trash2 size={16} strokeWidth={2.5} />
               </button>
             </Tooltip>
             
             <ConfirmDialog
               open={showDeleteConfirm}
               title="Remove Digital Signature"
               message="Are you sure you want to remove this digital signature?"
               confirmLabel="Remove"
               tone="rose"
               onConfirm={() => {
                 onDelete(annotation.id, { showToast: true });
                 setShowDeleteConfirm(false);
               }}
               onCancel={(e) => {
                 if (e) e.stopPropagation();
                 setShowDeleteConfirm(false);
               }}
             />
          </div>
        )}
      </div>
    );
  }

  if (annotation.type === 'watermark') {
    const isCentered = annotation.locationType !== 'custom';
    const formatLocX = (val) => (val !== undefined && val !== null && val !== '' && !isNaN(val)) ? `${(parseFloat(val) / baseWidth) * targetW}px` : (val || undefined);
    const formatLocY = (val) => (val !== undefined && val !== null && val !== '' && !isNaN(val)) ? `${(parseFloat(val) / baseHeight) * targetH}px` : (val || undefined);
    const left = isCentered ? '50%' : (xRatio !== undefined ? `${xRatio * targetW}px` : formatLocX(annotation.customLocation?.left));
    const right = isCentered ? undefined : formatLocX(annotation.customLocation?.right);
    const top = isCentered ? '50%' : (yRatio !== undefined ? `${yRatio * targetH}px` : formatLocY(annotation.customLocation?.top));
    const bottom = isCentered ? undefined : formatLocY(annotation.customLocation?.bottom);
    const transformX = left === '50%' ? '-50%' : '0%';
    const transformY = top === '50%' ? '-50%' : '0%';

    const baseFontSize = annotation.fontSize || 48;
    const scaledFontSize = Math.max(10, Math.round(baseFontSize * (targetW / baseWidth)));

    return (
      <div
        onClick={(e) => { e.stopPropagation(); onSelect(); }}
        style={{
          position: 'absolute',
          left, right, top, bottom,
          zIndex: isSelected ? 50 : 20,
          color: annotation.color,
          fontFamily: annotation.font,
          fontSize: `${scaledFontSize}px`,
          fontWeight: 'bold',
          pointerEvents: (isEditable || isEraserActive || isSelected) ? 'auto' : 'none',
          userSelect: 'none',
          whiteSpace: 'pre-wrap',
          textAlign: 'center',
          transformOrigin: 'center center',
          transform: `translate(${transformX}, ${transformY}) rotate(${annotation.rotation || 0}deg)`
        }}
        className={`group ${isSelected ? 'border-2 border-dashed border-blue-400 p-2' : ''}`}
      >
        <div style={{ opacity: annotation.opacity !== undefined ? annotation.opacity : 1 }}>
          {annotation.content?.startsWith('data:image') ? (
            <img src={annotation.content} alt="Watermark" style={{ maxWidth: '100%', height: 'auto' }} />
          ) : (
            annotation.content
          )}
        </div>
        
        {isSelected && (
          <>
            {/* Handles */}
            <div className="absolute -top-1.5 -left-1.5 w-3 h-3 bg-white border border-blue-400 pointer-events-none" />
            <div className="absolute -bottom-1.5 -right-1.5 w-3 h-3 bg-white border border-blue-400 pointer-events-none" />
            
            {/* Rotation Handle */}
            <div 
              className="absolute top-1/2 -right-6 -translate-y-1/2 w-6 h-6 bg-white border border-blue-400 rounded-full flex items-center justify-center text-blue-500 shadow-sm cursor-grab active:cursor-grabbing pointer-events-auto"
              onPointerDown={(e) => {
                e.stopPropagation();
                e.preventDefault();
                const rect = e.currentTarget.parentElement.getBoundingClientRect();
                const cx = rect.left + rect.width / 2;
                const cy = rect.top + rect.height / 2;
                
                const handleMove = (moveEvent) => {
                  const angle = Math.atan2(moveEvent.clientY - cy, moveEvent.clientX - cx) * (180 / Math.PI);
                  onUpdate(annotation.id, { rotation: Math.round(angle), skipSave: true });
                };
                
                const handleUp = () => {
                  window.removeEventListener('pointermove', handleMove);
                  window.removeEventListener('pointerup', handleUp);
                };
                
                window.addEventListener('pointermove', handleMove);
                window.addEventListener('pointerup', handleUp);
              }}
            >
               <RotateCw size={12} />
            </div>

            {/* Floating Toolbar */}
            <div 
              className="absolute top-full left-1/2 -translate-x-1/2 mt-4 flex items-center gap-1 p-1 bg-white border border-blue-400 rounded shadow-xl pointer-events-auto"
              style={{ transform: `translateX(-50%) rotate(-${annotation.rotation || 0}deg)` }} // Counter-rotate so it stays horizontal
            >
               {annotation.type !== 'watermark' && (
                 <>
                   <div className="relative">
                     <button 
                       onClick={(e) => { e.stopPropagation(); setActivePopover(p => p?.type === 'opacity' && p?.id === annotation.id ? null : { id: annotation.id, type: 'opacity' }); }}
                       className="flex items-center gap-1.5 px-3 py-1.5 text-blue-500 hover:bg-blue-50 rounded text-xs font-medium"
                     >
                       <EyeOff size={14} /> Opacity <span className="text-[10px]">▼</span>
                     </button>
                     {activePopover?.id === annotation.id && activePopover?.type === 'opacity' && (
                       <div 
                         className="absolute bottom-full left-1/2 -translate-x-1/2 mb-2 bg-white rounded shadow-xl border border-slate-200 p-3 w-32 z-50 flex items-center"
                         onClick={e => e.stopPropagation()}
                       >
                         <input 
                           type="range" min="0" max="100" 
                           value={Math.round((annotation.opacity !== undefined ? annotation.opacity : 1) * 100)}
                           onChange={(e) => onUpdate(annotation.id, { opacity: parseInt(e.target.value) / 100 })}
                           className="w-full h-1.5 bg-slate-300 rounded-lg appearance-none cursor-pointer accent-blue-500"
                         />
                       </div>
                     )}
                   </div>

                   <div className="w-px h-4 bg-slate-200" />
                   <div className="relative">
                     <button 
                       onClick={(e) => { e.stopPropagation(); setActivePopover(p => p?.type === 'color' && p?.id === annotation.id ? null : { id: annotation.id, type: 'color' }); }}
                       className="flex items-center gap-1.5 px-3 py-1.5 text-blue-500 hover:bg-blue-50 rounded text-xs font-medium"
                     >
                       <span className="w-3 h-3 rounded-full" style={{ background: annotation.color || '#ff0000' }} /> Color <span className="text-[10px]">▼</span>
                     </button>
                     {activePopover?.id === annotation.id && activePopover?.type === 'color' && (
                       <div 
                         className="absolute bottom-full left-1/2 -translate-x-1/2 mb-2 bg-white rounded shadow-xl border border-slate-200 p-2 grid grid-cols-5 gap-1 z-50"
                         onClick={e => e.stopPropagation()}
                       >
                          {['#ff0000', '#00ff00', '#0000ff', '#ffff00', '#ff00ff', '#00ffff', '#000000', '#ffffff', '#808080', '#c0c0c0'].map(c => (
                            <div 
                              key={c} 
                              className="w-5 h-5 cursor-pointer rounded-sm border border-slate-200 hover:scale-110 transition-transform" 
                              style={{ background: c }}
                              onClick={() => { onUpdate(annotation.id, { color: c }); setActivePopover(null); }}
                            />
                          ))}
                       </div>
                     )}
                   </div>

                   <div className="w-px h-4 bg-slate-200" />
                   <button 
                     onClick={(e) => { e.stopPropagation(); onUpdate(annotation.id, { locationType: 'centered', customLocation: { left: '', right: '', top: '', bottom: '' } }); }}
                     className="flex items-center gap-1.5 px-3 py-1.5 text-blue-500 hover:bg-blue-50 rounded text-xs font-medium"
                   >
                     <Move size={14} /> Recenter
                   </button>
                   
                   <div className="w-px h-4 bg-slate-200" />
                   <div className="relative">
                     <button 
                       onClick={(e) => { e.stopPropagation(); setActivePopover(p => p?.type === 'font' && p?.id === annotation.id ? null : { id: annotation.id, type: 'font' }); }}
                       className="flex items-center gap-1.5 px-3 py-1.5 text-blue-500 hover:bg-blue-50 rounded text-xs font-medium"
                     >
                       <Type size={14} /> Font <span className="text-[10px]">▼</span>
                     </button>
                     {activePopover?.id === annotation.id && activePopover?.type === 'font' && (
                       <div 
                         className="absolute bottom-full left-1/2 -translate-x-1/2 mb-2 bg-white rounded shadow-xl border border-slate-200 py-1 w-36 z-50 flex flex-col"
                         onClick={e => e.stopPropagation()}
                       >
                         {['Helvetica', 'Arial', 'Times New Roman', 'Courier New'].map(f => (
                           <button 
                             key={f}
                             className="text-left px-3 py-1.5 text-xs hover:bg-slate-100 text-slate-700 w-full"
                             style={{ fontFamily: f }}
                             onClick={() => { onUpdate(annotation.id, { font: f }); setActivePopover(null); }}
                           >
                             {f}
                           </button>
                         ))}
                       </div>
                     )}
                   </div>

                   <div className="w-px h-4 bg-slate-200" />
                 </>
               )}
               
               {/* Only show Edit if it's NOT a watermark or if we want to add an edit button for other annotations */}
               {annotation.type !== 'watermark' && (
                 <>
                   <button 
                     onClick={(e) => { e.stopPropagation(); if(onEdit) onEdit(annotation.id); setActivePopover(null); }}
                     className="flex items-center gap-1.5 px-3 py-1.5 text-blue-500 hover:bg-blue-50 rounded text-xs font-medium"
                   >
                     <Settings2 size={14} /> Edit
                   </button>
                   <div className="w-px h-4 bg-slate-200" />
                 </>
               )}

               {/* Delete is available for all when selected (for watermark, it's only selected during edit mode) */}
               <button 
                 onClick={(e) => { e.stopPropagation(); onDelete(annotation.id); }} 
                 className="flex items-center justify-center w-8 h-8 text-blue-500 hover:bg-blue-50 rounded"
               >
                 <Trash2 size={14} />
               </button>
            </div>
          </>
        )}
      </div>
    );
  }

  return null;
}
