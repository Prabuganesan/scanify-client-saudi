import { LayoutGrid, FileText, FilePenLine, FileSpreadsheet, Image, Mail, FileType } from 'lucide-react';
import { getCleanExtension } from './fileFormatResolver';

export const ALLOWED_FORMAT_CARDS = [
  { type: 'all', extensions: ['*'], label: 'All Formats', ext: '.*', desc: 'No format restrictions', icon: LayoutGrid, colorClass: 'text-slate-600 bg-slate-50 border-slate-200' },
  { type: 'pdf', extensions: ['pdf'], label: 'PDF', ext: '.pdf', desc: 'Adobe Portable Document', icon: FileText, colorClass: 'text-rose-600 bg-rose-50 border-rose-200' },
  { type: 'word', extensions: ['docx'], label: 'Word', ext: '.docx', desc: 'Microsoft Word Document', icon: FilePenLine, colorClass: 'text-blue-600 bg-blue-50 border-blue-200' },
  { type: 'excel', extensions: ['xlsx', 'csv'], label: 'Excel', ext: '.xlsx, .csv', desc: 'Microsoft Excel Spreadsheet', icon: FileSpreadsheet, colorClass: 'text-emerald-600 bg-emerald-50 border-emerald-200' },
  { type: 'image', extensions: ['png', 'jpg', 'jpeg', 'webp', 'tiff', 'bmp', 'svg'], label: 'Image', ext: '.png, .jpg, .jpeg, .webp, .tiff, .bmp, .svg', desc: 'Images and Scans', icon: Image, colorClass: 'text-amber-600 bg-amber-50 border-amber-200' },
  { type: 'email', extensions: ['msg', 'eml'], label: 'Email', ext: '.msg, .eml', desc: 'Email Messages', icon: Mail, colorClass: 'text-violet-600 bg-violet-50 border-violet-200' },
  { type: 'other', extensions: ['txt'], label: 'Other', ext: '.txt', desc: 'Plain Text Documents', icon: FileType, colorClass: 'text-slate-600 bg-slate-50 border-slate-200' },
];

export const ALL_SUPPORTED_ACCEPT = '.pdf,.docx,.xlsx,.csv,.png,.jpg,.jpeg,.webp,.tiff,.tif,.bmp,.svg,.msg,.eml,.txt';

export const ALLOWED_MIME_MAPPING = {
  pdf: ['application/pdf'],
  docx: ['application/vnd.openxmlformats-officedocument.wordprocessingml.document', 'application/msword'],
  xlsx: ['application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', 'application/vnd.ms-excel'],
  csv: ['text/csv', 'application/csv', 'text/plain', 'application/vnd.ms-excel'],
  png: ['image/png'],
  jpg: ['image/jpeg', 'image/jpg', 'image/pjpeg'],
  jpeg: ['image/jpeg', 'image/jpg', 'image/pjpeg'],
  webp: ['image/webp'],
  tiff: ['image/tiff', 'image/x-tiff'],
  tif: ['image/tiff', 'image/x-tiff'],
  bmp: ['image/bmp', 'image/x-ms-bmp'],
  svg: ['image/svg+xml'],
  msg: ['application/vnd.ms-outlook', 'application/octet-stream', 'message/rfc822'],
  eml: ['message/rfc822', 'application/octet-stream'],
  txt: ['text/plain'],
};

export function isFileAllowedInCabinet(file, allowedTypes) {
  if (!allowedTypes || allowedTypes.length === 0 || allowedTypes.includes('*')) {
    return true;
  }
  const normalizedAllowed = allowedTypes.map((t) => t.toLowerCase());
  const ext = getCleanExtension(file.name);
  const mime = (file.type || '').toLowerCase();

  const isAllowedExt = normalizedAllowed.includes(ext) || (ext === 'tif' && normalizedAllowed.includes('tiff'));
  const expectedMimes = ALLOWED_MIME_MAPPING[ext] || [];
  const isMimeValid = mime === '' || expectedMimes.length === 0 || expectedMimes.includes(mime);

  return isAllowedExt && isMimeValid;
}
