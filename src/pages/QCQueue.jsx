import { useCallback, useEffect, useMemo, useState } from 'react';
import { useSearchParams, useNavigate } from 'react-router-dom';
import { AlertTriangle, CheckCircle2, Edit, Eye, RefreshCw, XCircle, Zap, ArrowLeft } from 'lucide-react';
import { motion, AnimatePresence } from 'framer-motion';
import { useApp } from '../context/AppContext';
import APIbridge from '../services/APIbridge';
import DocumentPreview from '../components/documents/DocumentPreview';

const priorityColors = {
  Critical: 'bg-rose-50 text-rose-700 border-rose-200',
  High: 'bg-orange-50 text-orange-700 border-orange-200',
  Normal: 'bg-slate-50 text-slate-600 border-slate-200',
};

export default function QCQueue() {
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();
  const urlCabinet = searchParams.get('cabinet');
  const { activeWorkspace, activeCabinet, cabinets } = useApp();
  const effectiveCabinet = urlCabinet || activeCabinet;

  const [queue, setQueue] = useState([]);
  const [loading, setLoading] = useState(true);
  const [selected, setSelected] = useState(null);
  const [metadata, setMetadata] = useState([]);
  const [fields, setFields] = useState({});
  const [saving, setSaving] = useState(false);

  const getPriority = useCallback((confidence) => {
    const c = Number(confidence || 0);
    const pct = c <= 1 ? c * 100 : c;
    if (pct < 60) return 'Critical';
    if (pct < 80) return 'High';
    return 'Normal';
  }, []);

  const fetchQueue = useCallback(async () => {
    setLoading(true);
    try {
      const filters = {};
      if (effectiveCabinet) {
        filters.cabinet = effectiveCabinet;
      } else if (activeWorkspace) {
        filters.workspace = activeWorkspace;
      }

      const list = await APIbridge.getList('Scanify Document', {
        fields: '["name","document_name","workspace","cabinet","upload_date","creation","confidence","ai_status","workflow_status","file","file_url","email_subject","email_body"]',
        filters,
        order_by: 'modified desc',
        limit_page_length: 500
      });
      const valid = Array.isArray(list) ? list : [];
      // Filter for QC Pending or extracted documents awaiting QC
      const filtered = valid.filter(d => {
        const wf = String(d.workflow_status || '').toLowerCase();
        return wf.includes('qc') || wf === 'qc pending' || wf === 'extraction' || wf === 'pending';
      });
      setQueue(filtered.length > 0 ? filtered : valid);
    } catch (e) {
      console.error('QC queue fetch failed', e);
      setQueue([]);
    } finally {
      setLoading(false);
    }
  }, [effectiveCabinet, activeWorkspace]);

  useEffect(() => {
    fetchQueue();
  }, [fetchQueue]);

  const handleOpenReview = useCallback(async (doc) => {
    setSelected(doc);
    try {
      const list = await APIbridge.getList('Scanify Document Metadata', {
        fields: '["name","field_name","extracted_value","confidence","is_verified"]',
        filters: { document: doc.name },
        order_by: 'field_name asc',
        limit_page_length: 500
      });
      const valid = Array.isArray(list) ? list : [];
      setMetadata(valid);
      setFields(valid.reduce((acc, m) => ({ ...acc, [m.name]: m.extracted_value || '' }), {}));
    } catch (e) {
      console.error('Metadata fetch failed', e);
      setMetadata([]);
      setFields({});
    }
  }, []);

  const handleConfirmQC = useCallback(async () => {
    if (!selected) return;
    setSaving(true);
    try {
      for (const m of metadata) {
        const nextVal = fields[m.name] ?? '';
        // Update only if changed or not verified.
        if ((m.extracted_value || '') !== String(nextVal) || !m.is_verified) {
          await APIbridge.updateDoc('Scanify Document Metadata', m.name, {
            extracted_value: nextVal,
            is_verified: 1
          });
        }
      }
      await APIbridge.updateDoc('Scanify Document', selected.name, {
        workflow_status: 'Pending Approval'
      });
      setSelected(null);
      setMetadata([]);
      setFields({});
      await fetchQueue();
    } catch (e) {
      console.error('QC confirm failed', e);
      alert('Failed to confirm QC.');
    } finally {
      setSaving(false);
    }
  }, [fetchQueue, fields, metadata, selected]);

  const handleReject = useCallback(async () => {
    if (!selected) return;
    setSaving(true);
    try {
      await APIbridge.updateDoc('Scanify Document', selected.name, {
        ai_status: 'Pending',
        workflow_status: 'Extraction'
      });
      setSelected(null);
      setMetadata([]);
      setFields({});
      await fetchQueue();
    } catch (e) {
      console.error('QC reject failed', e);
      alert('Failed to reject document.');
    } finally {
      setSaving(false);
    }
  }, [fetchQueue, selected]);

  const pendingCount = queue.length;
  const emptyState = !loading && pendingCount === 0;
  const percentConfidence = useCallback((conf) => {
    const c = Number(conf || 0);
    return c <= 1 ? Math.round(c * 100) : Math.round(c);
  }, []);

  const selectedTitle = useMemo(() => {
    if (!selected) return '';
    return selected.document_name || selected.name;
  }, [selected]);

  return (
    <div className="space-y-8 w-full">
      <div className="flex justify-between items-center">
        <div>
          <button
            onClick={() => navigate('/dashboard')}
            className="inline-flex items-center gap-1.5 text-xs font-bold text-blue-600 hover:text-blue-700 transition-colors mb-2 cursor-pointer"
          >
            <ArrowLeft size={14} />
            <span>Back to Dashboard</span>
          </button>
          <h1 className="text-3xl font-bold text-slate-900">QC Queue</h1>
          <p className="text-slate-500 mt-1">Review and validate extracted data before documents proceed to approval.</p>
        </div>
        <div className="flex items-center gap-3">
          <button
            onClick={fetchQueue}
            className="p-2 text-slate-400 hover:text-primary-600 hover:bg-primary-50 rounded-xl transition-all"
            title="Refresh"
          >
            <RefreshCw size={18} className={loading ? "animate-spin" : ""} />
          </button>
          <div className="flex items-center gap-2 px-4 py-2 bg-orange-50 border border-orange-200 rounded-xl">
            <AlertTriangle size={15} className="text-orange-600" />
            <span className="text-sm font-bold text-orange-700">{pendingCount} pending</span>
          </div>
        </div>
      </div>

      {loading ? (
        <div className="flex flex-col items-center justify-center py-24 bg-white border border-slate-200 rounded-2xl">
          <div className="w-10 h-10 border-4 border-primary-100 border-t-primary-600 rounded-full animate-spin mb-4"></div>
          <p className="text-slate-400 font-black uppercase tracking-widest text-[10px]">Loading</p>
        </div>
      ) : emptyState ? (
        <div className="flex flex-col items-center justify-center py-24 bg-white border-2 border-dashed border-slate-200 rounded-2xl">
          <CheckCircle2 size={48} className="text-emerald-300 mb-4" />
          <h3 className="text-lg font-bold text-slate-700">All Clear!</h3>
          <p className="text-slate-400 mt-1">No documents awaiting QC review.</p>
        </div>
      ) : (
        <div className="space-y-3">
          {queue.map(doc => (
            <div key={doc.name} className="bg-white rounded-2xl border border-slate-200 shadow-sm p-5 flex flex-col md:flex-row justify-between gap-4 hover:shadow-md transition-shadow">
              <div className="flex items-center gap-4">
                <div className="w-12 h-12 bg-orange-50 text-orange-600 rounded-xl flex items-center justify-center font-bold uppercase text-[11px]">
                  {String(doc.cabinet || 'DOC').substring(0, 3)}
                </div>
                <div>
                  <h3 className="font-bold text-slate-800">{doc.document_name || doc.name}</h3>
                  <p className="text-xs text-slate-400 mt-0.5">
                    {doc.cabinet || 'Cabinet'} · {(() => {
                      const dt = doc.upload_date || doc.creation;
                      if (!dt) return 'Recently';
                      try {
                        const parsed = new Date(dt);
                        return isNaN(parsed.getTime()) ? String(dt) : parsed.toLocaleString();
                      } catch {
                        return String(dt);
                      }
                    })()}
                  </p>
                  <p className="text-xs text-slate-500 mt-0.5">
                    Doc ID: <span className="font-semibold">{doc.name}</span>
                  </p>
                </div>
              </div>
              <div className="flex items-center gap-3">
                <span className={`px-2.5 py-1 rounded-lg border text-[10px] font-bold ${priorityColors[getPriority(doc.confidence)]}`}>{getPriority(doc.confidence)}</span>
                <div className={`flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-semibold ${percentConfidence(doc.confidence) < 80 ? 'bg-rose-50 text-rose-600' : 'bg-emerald-50 text-emerald-600'}`}>
                  <Zap size={12} /> {percentConfidence(doc.confidence)}% confidence
                </div>
                <button onClick={() => handleOpenReview(doc)} className="btn-primary text-sm py-2">
                  <Eye size={14} /> Review
                </button>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* QC Review Modal */}
      <AnimatePresence>
        {selected && (
          <div className="fixed inset-0 z-[100] flex items-center justify-center p-4">
            <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={() => setSelected(null)} className="absolute inset-0 bg-slate-900/50 backdrop-blur-sm" />
            <motion.div initial={{ opacity: 0, scale: 0.95, y: 20 }} animate={{ opacity: 1, scale: 1, y: 0 }} exit={{ opacity: 0, scale: 0.95, y: 20 }} className="bg-white rounded-3xl w-full max-w-3xl max-h-[90vh] overflow-auto shadow-2xl relative z-10">
              {/* Header */}
              <div className="p-6 border-b border-slate-100 flex justify-between items-start sticky top-0 bg-white rounded-t-3xl">
                <div>
                  <h2 className="text-xl font-bold text-slate-900">{selectedTitle}</h2>
                  <p className="text-sm text-slate-500 mt-0.5">
                    QC Review · Doc ID: {selected.name} · Confidence: <span className="font-bold text-primary-600">{percentConfidence(selected.confidence)}%</span>
                  </p>
                </div>
                <button onClick={() => setSelected(null)} className="p-2 rounded-xl hover:bg-slate-100 transition-colors text-slate-400">✕</button>
              </div>

              <div className="p-6 space-y-6">
                {/* PDF Preview Placeholder */}
                <div className="h-64 bg-white rounded-xl border border-slate-200 overflow-hidden">
                  <DocumentPreview fileUrl={selected.file} title={selectedTitle} emailSubject={selected.email_subject} emailBody={selected.email_body} className="h-full" />
                </div>

                {/* Extracted Fields */}
                <div>
                  <h3 className="text-sm font-bold text-slate-700 mb-3">Extracted Fields (Edit to Correct)</h3>
                  <div className="space-y-3">
                    {(metadata.length ? metadata : [{ name: '__empty__', field_name: 'No data', extracted_value: 'Manual entry required', confidence: 0 }]).map((meta) => (
                      <div key={meta.name} className="flex items-center gap-3">
                        <label className="text-xs font-semibold text-slate-500 w-36 flex-shrink-0">{meta.field_name}</label>
                        <input
                          value={fields[meta.name] || ''}
                          onChange={e => setFields(p => ({ ...p, [meta.name]: e.target.value }))}
                          className="flex-1 bg-slate-50 border border-slate-200 rounded-lg px-3 py-2 text-sm outline-none focus:ring-2 focus:ring-primary-500/20 transition-all"
                        />
                        <span className={`text-[10px] font-bold px-2 py-1 rounded-lg ${percentConfidence(meta.confidence) >= 90 ? 'bg-emerald-50 text-emerald-600' : percentConfidence(meta.confidence) >= 75 ? 'bg-amber-50 text-amber-600' : 'bg-rose-50 text-rose-600'}`}>
                          {percentConfidence(meta.confidence)}%
                        </span>
                      </div>
                    ))}
                  </div>
                </div>

                {/* Actions */}
                <div className="flex gap-3 pt-2">
                  <button disabled={saving} onClick={handleReject} className="flex-1 flex items-center justify-center gap-2 py-3 bg-rose-50 text-rose-600 border border-rose-200 rounded-xl font-bold text-sm hover:bg-rose-100 transition-colors disabled:opacity-50">
                    <XCircle size={16} /> Reject
                  </button>
                  <button disabled={saving} onClick={handleConfirmQC} className="flex-1 flex items-center justify-center gap-2 py-3 bg-emerald-600 text-white rounded-xl font-bold text-sm hover:bg-emerald-700 transition-colors disabled:opacity-50">
                    {saving ? <RefreshCw size={16} className="animate-spin" /> : <CheckCircle2 size={16} />} {saving ? 'Saving...' : 'Confirm QC'}
                  </button>
                </div>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>
    </div>
  );
}
