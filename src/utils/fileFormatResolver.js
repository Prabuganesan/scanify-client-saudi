export function resolveFileFormat(fileName) {
  if (!fileName || typeof fileName !== 'string') return 'Not Available';

  let cleanName = fileName.trim();
  if (!cleanName) return 'Not Available';

  // Strip .aes encryption suffix case-insensitively
  if (cleanName.toLowerCase().endsWith('.aes')) {
    cleanName = cleanName.substring(0, cleanName.length - 4).trim();
  }

  // Strip trailing dots
  while (cleanName.endsWith('.')) {
    cleanName = cleanName.slice(0, -1).trim();
  }

  const dotIndex = cleanName.lastIndexOf('.');
  if (dotIndex === -1 || dotIndex === cleanName.length - 1) {
    return 'Not Available';
  }

  const ext = cleanName.substring(dotIndex + 1).toLowerCase();

  switch (ext) {
    case 'pdf':
      return 'PDF';
    case 'doc':
    case 'docx':
      return 'Word';
    case 'png':
      return 'PNG';
    case 'jpg':
    case 'jpeg':
      return 'JPEG';
    case 'xls':
    case 'xlsx':
      return 'Excel';
    case 'csv':
      return 'CSV';
    case 'txt':
      return 'TXT';
    case 'ppt':
    case 'pptx':
      return 'PowerPoint';
    default:
      return ext.toUpperCase();
  }
}

export function getCleanExtension(fileName) {
  if (!fileName || typeof fileName !== 'string') return '';
  let cleanName = fileName.trim();
  
  // 1. Strip query params and hash fragments (for URL-based scenarios)
  cleanName = cleanName.split('?')[0].split('#')[0];
  
  // 2. Extract only the last segment of a URL or file path to isolate the filename
  const lastSlash = Math.max(cleanName.lastIndexOf('/'), cleanName.lastIndexOf('\\'));
  if (lastSlash !== -1) {
    cleanName = cleanName.substring(lastSlash + 1);
  }
  
  // 3. Strip trailing dots or spaces
  while (cleanName.endsWith('.')) {
    cleanName = cleanName.slice(0, -1).trim();
  }
  
  // 4. Strip .aes encryption suffix case-insensitively
  if (cleanName.toLowerCase().endsWith('.aes')) {
    cleanName = cleanName.substring(0, cleanName.length - 4).trim();
  }
  
  // 5. Extract the extension (last segment after dot)
  const dotIndex = cleanName.lastIndexOf('.');
  if (dotIndex === -1 || dotIndex === cleanName.length - 1) {
    return '';
  }
  
  // 6. Return lowercase extension (handles mixed-case like .PDF, .DocX)
  return cleanName.substring(dotIndex + 1).toLowerCase();
}

