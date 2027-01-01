import { PDFDocument, rgb, degrees, StandardFonts } from 'pdf-lib';
import { toPng } from 'html-to-image';
import * as docx from 'docx-preview';

/**
 * Helper to convert hex color (#ffffff or #fff) to pdf-lib rgb object
 */
function hexToRgb(hex) {
  if (!hex) return rgb(0, 0, 0);
  let clean = hex.replace('#', '');
  if (clean.length === 3) {
    clean = clean.split('').map(c => c + c).join('');
  }
  const num = parseInt(clean, 16);
  if (isNaN(num)) return rgb(0, 0, 0);
  return rgb(
    ((num >> 16) & 255) / 255,
    ((num >> 8) & 255) / 255,
    (num & 255) / 255
  );
}

/**
 * Fetch image buffer from base64 data URL or HTTP URL
 */
async function fetchImageBuffer(urlOrBase64) {
  if (!urlOrBase64) return null;
  if (urlOrBase64.startsWith('data:')) {
    const base64Data = urlOrBase64.split(',')[1];
    const binaryStr = atob(base64Data);
    const len = binaryStr.length;
    const bytes = new Uint8Array(len);
    for (let i = 0; i < len; i++) {
      bytes[i] = binaryStr.charCodeAt(i);
    }
    return bytes;
  } else {
    const res = await fetch(urlOrBase64);
    const blob = await res.blob();
    return new Uint8Array(await blob.arrayBuffer());
  }
}

/**
 * Render DOCX ArrayBuffer into PNG image bytes using html-to-image & docx-preview
 */
async function renderDocxToPngBytes(fileArrayBuffer) {
  const existingDocxWrapper = document.querySelector('.docx-wrapper') || document.querySelector('.docx-preview-container');
  if (existingDocxWrapper) {
    try {
      const dataUrl = await toPng(existingDocxWrapper, {
        backgroundColor: '#ffffff',
        pixelRatio: 2,
        cacheBust: true
      });
      return await fetchImageBuffer(dataUrl);
    } catch (err) {
      console.warn('Failed to capture existing DOM docx wrapper with html-to-image:', err);
    }
  }

  const container = document.createElement('div');
  container.style.position = 'fixed';
  container.style.left = '-9999px';
  container.style.top = '-9999px';
  container.style.width = '800px';
  container.style.background = '#ffffff';
  document.body.appendChild(container);

  try {
    await docx.renderAsync(fileArrayBuffer, container, null, {
      className: 'docx',
      inWrapper: true,
      ignoreWidth: false,
      ignoreHeight: false
    });

    const targetEl = container.querySelector('.docx-wrapper') || container;
    const dataUrl = await toPng(targetEl, {
      backgroundColor: '#ffffff',
      pixelRatio: 2,
      cacheBust: true
    });
    
    document.body.removeChild(container);
    return await fetchImageBuffer(dataUrl);
  } catch (err) {
    console.error('Failed to render and capture DOCX offscreen:', err);
    if (document.body.contains(container)) document.body.removeChild(container);
    return null;
  }
}

/**
 * Flattens annotations onto an image file (PNG/JPG) and returns an Image Blob preserving original image format.
 */
export async function flattenImageAnnotations(imageArrayBuffer, annotations = [], ext = '.png') {
  const blob = new Blob([imageArrayBuffer]);
  const imgUrl = URL.createObjectURL(blob);

  const img = new Image();
  await new Promise((resolve, reject) => {
    img.onload = resolve;
    img.onerror = reject;
    img.src = imgUrl;
  });

  const width = img.naturalWidth || img.width || 800;
  const height = img.naturalHeight || img.height || 1050;

  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');

  ctx.drawImage(img, 0, 0, width, height);
  URL.revokeObjectURL(imgUrl);

  const activeAnnotations = (annotations || []).filter(a => a.id !== 'draft-watermark');

  for (const ann of activeAnnotations) {
    try {
      const containerW = ann.containerWidth || 800;
      const containerH = ann.containerHeight || 1050;

      const normX = (ann.x || 0) / containerW;
      const normY = (ann.y || 0) / containerH;
      const normW = (ann.width || 150) / containerW;
      const normH = (ann.height || 50) / containerH;

      const imgX = normX * width;
      const imgY = normY * height;
      const imgW = normW * width;
      const imgH = normH * height;

      ctx.save();
      ctx.globalAlpha = ann.opacity !== undefined ? Number(ann.opacity) : 1;

      if (ann.rotation) {
        ctx.translate(imgX + imgW / 2, imgY + imgH / 2);
        ctx.rotate((ann.rotation * Math.PI) / 180);
        ctx.translate(-(imgX + imgW / 2), -(imgY + imgH / 2));
      }

      if (ann.type === 'watermark') {
        if (ann.text) {
          const fontSize = Math.max(14, Math.min(120, Math.round(normH * height * 0.5)));
          ctx.font = `bold ${fontSize}px sans-serif`;
          ctx.fillStyle = ann.color || '#64748b';
          ctx.textBaseline = 'top';
          ctx.fillText(ann.text, imgX, imgY);
        } else if (ann.url || ann.image) {
          const annImg = new Image();
          await new Promise(r => { annImg.onload = r; annImg.onerror = r; annImg.src = ann.url || ann.image; });
          if (annImg.complete && annImg.naturalWidth > 0) {
            ctx.drawImage(annImg, imgX, imgY, imgW, imgH);
          }
        }
      } else if (ann.type === 'signature' || ann.type === 'stamp' || ann.type === 'drawing') {
        const imgSrc = ann.content || ann.url || ann.image || ann.meta?.image;
        if (imgSrc) {
          const annImg = new Image();
          await new Promise(r => { annImg.onload = r; annImg.onerror = r; annImg.src = imgSrc; });
          if (annImg.complete && annImg.naturalWidth > 0) {
            ctx.drawImage(annImg, imgX, imgY, imgW, imgH);
          }
        }
      } else if (ann.type === 'text') {
        if (ann.content || ann.text) {
          const fontSize = ann.fontSize ? Math.round(ann.fontSize * (width / containerW)) : 14;
          ctx.font = `${fontSize}px sans-serif`;
          ctx.fillStyle = ann.color || '#000000';
          ctx.textBaseline = 'top';
          ctx.fillText(ann.content || ann.text, imgX, imgY);
        }
      } else if (ann.type === 'highlight' || ann.type === 'highlight_rect') {
        ctx.fillStyle = ann.color || '#facc15';
        ctx.globalAlpha = ann.opacity ?? 0.3;
        ctx.fillRect(imgX, imgY, imgW, imgH);
      }

      ctx.restore();
    } catch (annErr) {
      console.error('Error drawing annotation on image canvas:', annErr);
    }
  }

  const mimeType = (ext || '').endsWith('.jpg') || (ext || '').endsWith('.jpeg') ? 'image/jpeg' : 'image/png';
  return new Promise(resolve => canvas.toBlob(resolve, mimeType));
}

/**
 * Flattens annotations (watermark, signature, drawings, text, stamps) onto ANY document file (PDF, Image, Word, etc.).
 * @param {ArrayBuffer} fileArrayBuffer 
 * @param {Array} annotations 
 * @param {string} fileName
 * @returns {Promise<Uint8Array>}
 */
export async function flattenPdfAnnotations(fileArrayBuffer, annotations = [], fileName = '') {
  if (!fileArrayBuffer) return null;
  
  const activeAnnotations = (annotations || []).filter(a => a.id !== 'draft-watermark');
  if (activeAnnotations.length === 0) {
    return new Uint8Array(fileArrayBuffer);
  }

  let pdfDoc;
  try {
    pdfDoc = await PDFDocument.load(fileArrayBuffer);
  } catch (e) {
    // Non-PDF file (e.g., PNG, JPG image file, or DOCX Word document)
    try {
      pdfDoc = await PDFDocument.create();
      const bytes = new Uint8Array(fileArrayBuffer);
      let img = null;

      // Try direct image embedding (for PNG / JPG files)
      try {
        img = await pdfDoc.embedPng(bytes);
      } catch {
        try {
          img = await pdfDoc.embedJpg(bytes);
        } catch {
          img = null;
        }
      }

      // If direct image embedding failed (e.g. DOCX Word file), render DOCX to PNG via html-to-image
      if (!img) {
        const docxPngBytes = await renderDocxToPngBytes(fileArrayBuffer);
        if (docxPngBytes) {
          try {
            img = await pdfDoc.embedPng(docxPngBytes);
          } catch (embedErr) {
            console.error('Failed to embed rendered DOCX PNG:', embedErr);
          }
        }
      }

      if (img) {
        const page = pdfDoc.addPage([img.width, img.height]);
        page.drawImage(img, { x: 0, y: 0, width: img.width, height: img.height });
      } else {
        pdfDoc.addPage([800, 1050]);
      }
    } catch (imgErr) {
      console.error('Failed to convert file to PDF for annotations:', imgErr);
      return new Uint8Array(fileArrayBuffer);
    }
  }

  if (!pdfDoc) return new Uint8Array(fileArrayBuffer);

  const pages = pdfDoc.getPages();
  if (pages.length === 0) return new Uint8Array(fileArrayBuffer);

  let font;
  try {
    font = await pdfDoc.embedFont(StandardFonts.HelveticaBold);
  } catch (e) {
    console.error('Failed to embed standard font:', e);
  }

  for (const ann of activeAnnotations) {
    try {
      let targetPages = [];
      if (ann.type === 'watermark' && ann.applyToAllPages) {
        targetPages = pages;
      } else {
        const pageIdx = (ann.page || 1) - 1;
        if (pageIdx >= 0 && pageIdx < pages.length) {
          targetPages = [pages[pageIdx]];
        } else {
          targetPages = [pages[0]];
        }
      }

      for (const page of targetPages) {
        const { width: pdfWidth, height: pdfHeight } = page.getSize();
        
        const containerW = ann.containerWidth || 800;
        const containerH = ann.containerHeight || 1050;

        const normX = (ann.x || 0) / containerW;
        const normY = (ann.y || 0) / containerH;
        const normW = (ann.width || 150) / containerW;
        const normH = (ann.height || 50) / containerH;

        const pdfX = normX * pdfWidth;
        const pdfW = normW * pdfWidth;
        const pdfH = normH * pdfHeight;
        // In PDF, Y=0 is bottom-left, convert from DOM top-left Y:
        const pdfY = pdfHeight - (normY * pdfHeight) - pdfH;

        const opacity = ann.opacity !== undefined ? Number(ann.opacity) : 1;
        const rotationDeg = ann.rotation ? Number(ann.rotation) : 0;

        if (ann.type === 'watermark') {
          if (ann.text) {
            // Text watermark
            const fontSize = Math.max(14, Math.min(120, Math.round(normH * pdfHeight * 0.5)));
            page.drawText(ann.text, {
              x: pdfX,
              y: pdfY + (pdfH / 3),
              size: fontSize,
              font: font || undefined,
              color: hexToRgb(ann.color || '#64748b'),
              opacity: opacity,
              rotate: degrees(rotationDeg)
            });
          } else if (ann.url || ann.image) {
            // Image watermark
            const imgBytes = await fetchImageBuffer(ann.url || ann.image);
            if (imgBytes) {
              let img;
              try {
                img = await pdfDoc.embedPng(imgBytes);
              } catch {
                img = await pdfDoc.embedJpg(imgBytes);
              }
              if (img) {
                page.drawImage(img, {
                  x: pdfX,
                  y: pdfY,
                  width: pdfW,
                  height: pdfH,
                  opacity,
                  rotate: degrees(rotationDeg)
                });
              }
            }
          }
        } else if (ann.type === 'signature' || ann.type === 'stamp' || ann.type === 'drawing') {
          const imgSrc = ann.content || ann.url || ann.image || ann.meta?.image;
          if (imgSrc) {
            const imgBytes = await fetchImageBuffer(imgSrc);
            if (imgBytes) {
              let img;
              try {
                img = await pdfDoc.embedPng(imgBytes);
              } catch {
                img = await pdfDoc.embedJpg(imgBytes);
              }
              if (img) {
                page.drawImage(img, {
                  x: pdfX,
                  y: pdfY,
                  width: pdfW,
                  height: pdfH,
                  opacity,
                  rotate: degrees(rotationDeg)
                });
              }
            }
          }
        } else if (ann.type === 'text') {
          const textContent = ann.content || ann.text || '';
          if (textContent) {
            const fontSize = ann.fontSize ? Math.round(ann.fontSize * (pdfWidth / containerW)) : 14;
            page.drawText(textContent, {
              x: pdfX,
              y: pdfY + pdfH - fontSize,
              size: fontSize,
              font: font || undefined,
              color: hexToRgb(ann.color || '#000000'),
              opacity,
              rotate: degrees(rotationDeg)
            });
          }
        } else if (ann.type === 'highlight' || ann.type === 'highlight_rect') {
          page.drawRectangle({
            x: pdfX,
            y: pdfY,
            width: pdfW,
            height: pdfH,
            color: hexToRgb(ann.color || '#facc15'),
            opacity: ann.opacity ?? 0.3
          });
        }
      }
    } catch (annErr) {
      console.error('Error flattening single annotation:', ann, annErr);
    }
  }

  return await pdfDoc.save();
}
