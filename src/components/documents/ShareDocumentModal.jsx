import React, { useState } from 'react';
import { motion } from 'framer-motion';
import { X, Plus, Trash2, Link as LinkIcon, Loader2, Send } from 'lucide-react';
import APIbridge from '../../services/APIbridge';
import { flattenPdfAnnotations } from '../../utils/pdfFlattener';

function uint8ArrayToBase64(bytes) {
  let binary = '';
  const len = bytes.byteLength;
  for (let i = 0; i < len; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary);
}

export default function ShareDocumentModal({ isOpen, onClose, documentId, documentName, annotations }) {
  const [emails, setEmails] = useState([]);
  const [fileType, setFileType] = useState('Standard File');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);
  const [success, setSuccess] = useState(false);

  if (!isOpen) return null;

  const validateEmail = (email) => {
    return String(email)
      .toLowerCase()
      .match(/^[^\s@]+@[^\s@]+\.[^\s@]+$/);
  };

  const handleAddEmail = () => {
    if (emails.length < 5) {
      setEmails([...emails, '']);
    }
  };

  const handleRemoveEmail = (index) => {
    const newEmails = [...emails];
    newEmails.splice(index, 1);
    setEmails(newEmails);
  };

  const handleEmailChange = (index, value) => {
    const newEmails = [...emails];
    newEmails[index] = value;
    setEmails(newEmails);
  };

  const handleShare = async () => {
    setError(null);
    setSuccess(false);

    // Validation
    const validEmails = emails.filter(e => e.trim() !== '');
    if (validEmails.length === 0) {
      setError('Please add at least one email address');
      return;
    }

    if (validEmails.length > 5) {
      setError('Maximum 5 emails allowed');
      return;
    }

    for (let email of validEmails) {
      if (!validateEmail(email)) {
        setError(`Invalid email format: ${email}`);
        return;
      }
    }

    setLoading(true);
    try {
      let annotatedPdfBase64 = null;
      const activeAnns = (annotations || []).filter(a => a.id !== 'draft-watermark');
      if (activeAnns.length > 0) {
        try {
          const res = await fetch(`/api/documents/${documentId}/download`);
          if (res.ok) {
            const arrayBuffer = await res.arrayBuffer();
            const flattenedBytes = await flattenPdfAnnotations(arrayBuffer, annotations, documentName || documentId);
            if (flattenedBytes) {
              annotatedPdfBase64 = uint8ArrayToBase64(flattenedBytes);
            }
          }
        } catch (flattenErr) {
          console.error('Error flattening annotations for share:', flattenErr);
        }
      }

      await APIbridge.shareDocument(documentId, {
        emails: validEmails,
        fileType,
        annotatedPdfBase64
      });

      setSuccess(true);
      setTimeout(() => {
        onClose();
        setSuccess(false);
      }, 2000);
    } catch (err) {
      setError(err.response?.data?.message || err.message || 'Failed to share document');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="fixed inset-0 z-[100] flex items-center justify-center p-4 bg-slate-900/50 backdrop-blur-sm">
      <motion.div
        initial={{ opacity: 0, scale: 0.95 }}
        animate={{ opacity: 1, scale: 1 }}
        exit={{ opacity: 0, scale: 0.95 }}
        className="bg-white rounded-2xl shadow-xl w-full max-w-lg overflow-hidden flex flex-col"
      >
        <div className="flex items-center justify-between p-6 border-b border-slate-100 bg-slate-50/50">
          <div>
            <h2 className="text-xl font-bold text-slate-800 flex items-center gap-2">
              <LinkIcon className="text-indigo-600" size={24} />
              Share Document
            </h2>
            <p className="text-sm text-slate-500 mt-1">Send an expiring link via email</p>
          </div>
          <button
            onClick={onClose}
            className="p-2 text-slate-400 hover:text-slate-600 hover:bg-slate-100 rounded-full transition-colors"
          >
            <X size={20} />
          </button>
        </div>

        <div className="p-6 overflow-y-auto" style={{ maxHeight: 'calc(100vh - 200px)' }}>
          {error && (
            <div className="mb-4 p-3 bg-red-50 border border-red-200 text-red-700 text-sm rounded-lg">
              {error}
            </div>
          )}
          {success && (
            <div className="mb-4 p-3 bg-emerald-50 border border-emerald-200 text-emerald-700 text-sm rounded-lg flex items-center gap-2">
              <div className="w-2 h-2 bg-emerald-500 rounded-full animate-ping" />
              Document shared successfully! Emails have been sent.
            </div>
          )}

          <div className="space-y-5">
            {/* File Type */}
            <div>
              <label className="block text-sm font-semibold text-slate-700 mb-1.5">File Type</label>
              <select
                value={fileType}
                onChange={(e) => setFileType(e.target.value)}
                className="w-full px-4 py-2.5 bg-slate-50 border border-slate-200 rounded-xl focus:bg-white focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500 outline-none transition-all text-sm font-medium text-slate-700"
              >
                <option value="Standard File">Standard File</option>
                <option value="PDF with Audit Trail">PDF with Audit Trail</option>
                <option value="Original Format">Original Format</option>
              </select>
            </div>

            {/* Emails */}
            <div>
              <div className="flex items-center justify-between mb-1.5">
                <label className="block text-sm font-semibold text-slate-700">Recipient Emails</label>
                <span className="text-xs text-slate-400 font-medium">{emails.length}/5 max</span>
              </div>
              <div className="space-y-2">
                {emails.map((email, index) => (
                  <div key={index} className="flex items-center gap-2">
                    <input
                      type="email"
                      value={email}
                      onChange={(e) => handleEmailChange(index, e.target.value)}
                      placeholder="Enter email address"
                      className="flex-1 px-4 py-2.5 bg-slate-50 border border-slate-200 rounded-xl focus:bg-white focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500 outline-none transition-all text-sm font-medium text-slate-700"
                    />
                    {emails.length > 1 && (
                      <button
                        onClick={() => handleRemoveEmail(index)}
                        className="p-2.5 text-slate-400 hover:text-rose-500 hover:bg-rose-50 rounded-xl transition-colors border border-transparent hover:border-rose-100"
                      >
                        <Trash2 size={18} />
                      </button>
                    )}
                  </div>
                ))}
              </div>
              {emails.length < 5 && (
                <button
                  onClick={handleAddEmail}
                  className="mt-3 flex items-center gap-2 text-sm font-bold text-indigo-600 hover:text-indigo-700 transition-colors"
                >
                  <Plus size={16} /> Add Another Email
                </button>
              )}
            </div>
          </div>
        </div>

        <div className="p-6 border-t border-slate-100 bg-slate-50/50 flex justify-end gap-3">
          <button
            onClick={onClose}
            className="px-6 py-2.5 rounded-xl text-sm font-bold text-slate-600 hover:bg-slate-200/50 transition-colors"
          >
            Cancel
          </button>
          <button
            onClick={handleShare}
            disabled={loading}
            className="px-6 py-2.5 rounded-xl text-sm font-bold text-white bg-indigo-600 hover:bg-indigo-700 shadow-lg shadow-indigo-200 transition-all disabled:opacity-50 disabled:cursor-not-allowed flex items-center gap-2"
          >
            {loading ? <Loader2 className="animate-spin" size={18} /> : <Send size={18} />}
            Send Email
          </button>
        </div>
      </motion.div>
    </div>
  );
}
