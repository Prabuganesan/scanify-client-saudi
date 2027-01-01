import { useState, useEffect } from 'react';
import { AlertTriangle, Check, CheckCircle, Database, FileText, Save, X, Zap } from 'lucide-react';
import { motion } from 'framer-motion';
import APIbridge from '../../services/APIbridge';
import DocumentPreview from './DocumentPreview';
import DocumentToolbar from './DocumentToolbar';
import AnnotationLayer from './AnnotationLayer';
import SignaturePad from './SignaturePad';

const ExtractionModal = ({ isOpen, onClose, document: doc, onSaved }) => {
    const [metadata, setMetadata] = useState([]);
    const [loading, setLoading] = useState(true);
    const [saving, setSaving] = useState(false);
    const [isVerified, setIsVerified] = useState(false);

    const [ocrData, setOcrData] = useState(null);

    // Annotation States
    const [activeTool, setActiveTool] = useState(null);
    const [isSignatureMode, setIsSignatureMode] = useState(false);
    const [showSignaturePad, setShowSignaturePad] = useState(false);
    const [replacingSignatureId, setReplacingSignatureId] = useState(null);
    const [annotations, setAnnotations] = useState([]);
    const [rotation, setRotation] = useState(0);
    const [zoom, setZoom] = useState(1);
    const [currentPage, setCurrentPage] = useState(1);
    const [totalPages, setTotalPages] = useState(1);
    const [isDocumentRendered, setIsDocumentRendered] = useState(false);

    const handleAddAnnotation = (ann) => {
        setAnnotations(prev => {
            const next = [...prev, ann];
            if (doc?.name) localStorage.setItem(`scanify_annotations_${doc.name}`, JSON.stringify(next.filter(a => a.id !== 'draft-watermark')));
            return next;
        });
    };
    const handleUpdateAnnotation = (id, data) => {
        let shouldCommit = data.skipSave !== true;
        setAnnotations(prev => {
            const next = prev.map(a => a.id === id ? { ...a, ...data } : a);
            if (shouldCommit && doc?.name) localStorage.setItem(`scanify_annotations_${doc.name}`, JSON.stringify(next.filter(a => a.id !== 'draft-watermark')));
            return next;
        });

        if (data.needsSaveCommit) {
            setIsSignatureMode(false);
            setActiveTool(null);
        }
    };
    const handleDeleteAnnotation = (id) => {
        setAnnotations(prev => {
            const next = prev.filter(a => a.id !== id);
            if (doc?.name) localStorage.setItem(`scanify_annotations_${doc.name}`, JSON.stringify(next.filter(a => a.id !== 'draft-watermark')));
            return next;
        });
    };

    const handleToolSelect = (tool) => {
        if (tool === 'signature') {
            setIsSignatureMode(true);
            setActiveTool(tool);
        } else {
            setActiveTool(activeTool === tool ? null : tool);
        }
    };

    const handleSaveSignature = (sigData) => {
        if (replacingSignatureId) {
            handleUpdateAnnotation(replacingSignatureId, { content: sigData, skipSave: true });
            setReplacingSignatureId(null);
        } else {
            handleAddAnnotation({
                id: Date.now(),
                type: 'signature',
                content: sigData,
                x: 100,
                y: 100,
                width: 150,
                height: 75,
                timestamp: new Date().toISOString(),
                isNew: true
            });
        }
        setShowSignaturePad(false);
    };

    useEffect(() => {
        if (isOpen && doc) {
            fetchMetadata();
            fetchOcrData();
            const saved = localStorage.getItem(`scanify_annotations_${doc.name}`);
            if (saved) {
                setAnnotations(JSON.parse(saved).filter(a => a.id !== 'draft-watermark'));
            } else {
                setAnnotations([]);
            }
        }
    }, [isOpen, doc]);

    const fetchOcrData = async () => {
        try {
            const results = await APIbridge.getList('Scanify Extraction Result', {
                fields: '["extracted_json"]',
                filters: { scanify_document: doc.name },
                limit: 1
            });
            if (results && results.length > 0) {
                const json = JSON.parse(results[0].extracted_json);
                // Extract coordinates from Unstructured metadata if present
                // This assumes the agent returns the metadata or we have a specific field
                setOcrData(json.ocr_coordinates || json.metadata?.coordinates || []);
            }
        } catch (error) {
            console.error("Fetch OCR Data Error:", error);
        }
    };

    const fetchMetadata = async () => {
        setLoading(true);
        try {
            const data = await APIbridge.getList('Scanify Document Metadata', {
                fields: '["name", "field_name", "extracted_value", "confidence", "is_verified"]',
                filters: { document: doc.name }
            });
            setMetadata(data);
            setIsVerified(data.every(m => m.is_verified));
        } catch (error) {
            console.error("Fetch Metadata Error:", error);
        } finally {
            setLoading(false);
        }
    };

    const handleValueChange = (name, newValue) => {
        setMetadata(prev => prev.map(m => m.name === name ? { ...m, extracted_value: newValue } : m));
    };

    const handleSave = async () => {
        setSaving(true);
        try {
            for (const item of metadata) {
                await APIbridge.updateDoc('Scanify Document Metadata', item.name, {
                    extracted_value: item.extracted_value,
                    is_verified: 1
                });
            }

            // Move document forward in the workflow once values are verified.
            // `status` is a strict Select; do not write ad-hoc values here.
            await APIbridge.updateDoc('Scanify Document', doc.name, {
                ai_status: 'Completed',
                workflow_status: 'QC Pending'
            });

            onSaved?.();
            onClose();
        } catch (error) {
            alert("Failed to save metadata updates.");
        } finally {
            setSaving(false);
        }
    };

    if (!isOpen) return null;

    return (
        <div className="fixed inset-0 z-[100] flex items-center justify-center p-4">
            <motion.div
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                className="absolute inset-0 bg-slate-900/60 backdrop-blur-sm"
                onClick={onClose}
            />

            <motion.div
                initial={{ scale: 0.95, opacity: 0, y: 20 }}
                animate={{ scale: 1, opacity: 1, y: 0 }}
                className="relative w-full max-w-7xl h-[90vh] bg-white rounded-3xl shadow-2xl flex flex-col overflow-hidden"
            >
                {/* Header */}
                <div className="p-6 border-b border-slate-100 flex items-center justify-between bg-white/80 glass sticky top-0 z-10">
                    <div className="flex items-center gap-4">
                        <div className="p-2 bg-primary-50 text-primary-600 rounded-xl">
                            <Zap size={24} />
                        </div>
                        <div>
                            <h3 className="text-xl font-bold text-slate-800">Review Extraction</h3>
                            <p className="text-sm text-slate-400 font-medium">{doc?.document_name} • {doc?.name}</p>
                        </div>
                    </div>
                    <div className="flex items-center gap-3">
                        <button
                            onClick={handleSave}
                            disabled={saving || loading}
                            className="btn-primary"
                        >
                            <Save size={18} />
                            {saving ? 'Saving...' : 'Verify & Save'}
                        </button>
                        <button
                            onClick={onClose}
                            className="p-2.5 text-slate-400 hover:text-slate-600 hover:bg-slate-100 rounded-xl transition-all"
                        >
                            <X size={20} />
                        </button>
                    </div>
                </div>

                {/* Content Area */}
                <div className="flex-1 flex overflow-hidden">
                    {/* Left: Document Preview */}
                    <div className="flex-1 bg-slate-50 border-r border-slate-100 relative flex flex-col">
                        <div className="h-16 border-b border-slate-200 bg-white flex items-center justify-between px-4 z-20 shrink-0">
                            <DocumentToolbar
                                activeTool={activeTool}
                                onToolSelect={handleToolSelect}
                                onRotate={() => setRotation(r => r + 90)}
                                isAnnotationSupported={['pdf', 'png', 'jpg', 'jpeg', 'webp', 'gif', 'bmp', 'tiff', 'svg'].includes((doc?.document_name || doc?.file || doc?.name || '').split('.').pop().toLowerCase())}
                                isSignatureMode={isSignatureMode}
                                setIsSignatureMode={setIsSignatureMode}
                                currentPage={currentPage}
                                setCurrentPage={setCurrentPage}
                                totalPages={totalPages}
                                onAddSignature={() => setShowSignaturePad(true)}
                                onSaveSignatures={() => setIsSignatureMode(false)}
                            />
                        </div>

                        <div className="flex-1 relative overflow-hidden bg-slate-100/50">
                            <div className="absolute top-4 left-4 p-3 bg-white/90 backdrop-blur rounded-2xl border border-white shadow-sm flex items-center gap-3 z-30 pointer-events-none">
                                <FileText className="text-primary-600" size={18} />
                                <span className="text-sm font-bold text-slate-700">Document View</span>
                            </div>

                            <div className="absolute inset-0 p-4">
                                <div className="w-full h-full bg-white rounded-2xl shadow-sm border border-slate-200 overflow-hidden">
                                    <DocumentPreview
                                        fileUrl={`/api/documents/${doc.name}/download`}
                                        title={doc?.document_name || doc?.name || 'Document'}
                                        ext={doc?.file?.split('.').pop()}
                                        ocrData={ocrData}
                                        emailSubject={doc?.email_subject}
                                        emailBody={doc?.email_body}
                                        className="h-full w-full"
                                        page={currentPage}
                                        onLoadSuccess={({ numPages }) => setTotalPages(numPages)}
                                        onRenderSuccess={() => setIsDocumentRendered(true)}
                                        annotationWrapper={(content, extraProps = {}) => (
                                            <AnnotationLayer
                                                annotations={annotations}
                                                activeTool={activeTool}
                                                onAddAnnotation={handleAddAnnotation}
                                                onUpdateAnnotation={handleUpdateAnnotation}
                                                onDeleteAnnotation={handleDeleteAnnotation}
                                                zoom={zoom}
                                                rotation={rotation}
                                                isDocumentRendered={isDocumentRendered}
                                                onReplaceSignature={(id) => {
                                                    setReplacingSignatureId(id);
                                                    setShowSignaturePad(true);
                                                }}
                                                {...extraProps}
                                            >
                                                {content}
                                            </AnnotationLayer>
                                        )}
                                    />
                                </div>
                            </div>
                        </div>
                    </div>

                    {/* Right: Data Editor */}
                    <div className="w-[480px] bg-white flex flex-col">
                        <div className="p-6 bg-slate-50/50 border-b border-slate-100 flex items-center justify-between">
                            <div className="flex items-center gap-2 font-bold text-slate-700">
                                <Database size={18} className="text-slate-400" />
                                <span>Extracted Data</span>
                            </div>
                            <div className="flex items-center gap-1.5 px-2.5 py-1 bg-emerald-50 text-emerald-600 text-[10px] font-bold rounded-lg uppercase">
                                <CheckCircle size={12} />
                                confidence match
                            </div>
                        </div>

                        <div className="flex-1 overflow-y-auto p-6 space-y-6 no-scrollbar">
                            {loading ? (
                                <div className="text-center py-20 text-slate-400">Loading extracted data...</div>
                            ) : metadata.length === 0 ? (
                                <div className="text-center py-20 text-slate-400">No metadata found.</div>
                            ) : metadata.map((item) => (
                                <div key={item.name} className="space-y-2 group">
                                    <div className="flex items-center justify-between">
                                        <label className="text-[10px] font-bold text-slate-400 uppercase tracking-widest">{item.field_name}</label>
                                        {(() => {
                                            // Support either 0..1 or 0..100 confidence scales.
                                            const conf = Number(item.confidence || 0);
                                            const pct = conf <= 1 ? conf * 100 : conf;
                                            return pct < 80;
                                        })() && (
                                                <div className="flex items-center gap-1 text-[10px] font-bold text-amber-500 bg-amber-50 px-1.5 py-0.5 rounded">
                                                    <AlertTriangle size={10} />
                                                    LOW CONFIDENCE
                                                </div>
                                            )}
                                    </div>
                                    <div className="relative group">
                                        <input
                                            type="text"
                                            value={item.extracted_value}
                                            onChange={(e) => handleValueChange(item.name, e.target.value)}
                                            className="w-full bg-slate-50 border-2 border-transparent border-b-slate-200 p-4 font-bold text-slate-800 outline-none focus:border-b-primary-500 focus:bg-primary-50/10 transition-all rounded-t-xl group-hover:bg-slate-100"
                                            data-testid={`input-${item.field_name}`}
                                        />
                                        <div className="absolute right-4 top-1/2 -translate-y-1/2 text-[10px] font-bold text-slate-300 group-hover:text-primary-400 transition-colors">
                                            {(() => {
                                                const conf = Number(item.confidence || 0);
                                                const pct = conf <= 1 ? conf * 100 : conf;
                                                return `${Math.round(pct)}% Match`;
                                            })()}
                                        </div>
                                    </div>
                                </div>
                            ))}

                            <div className="pt-6">
                                <div className="p-4 bg-primary-50/50 rounded-2xl border border-primary-100/50">
                                    <div className="flex gap-4">
                                        <div className="w-10 h-10 bg-primary-600 rounded-xl flex items-center justify-center text-white shrink-0 shadow-lg shadow-primary-200">
                                            <Zap size={20} />
                                        </div>
                                        <div>
                                            <h5 className="text-sm font-bold text-slate-800">AI Validation Check</h5>
                                            <p className="text-xs text-slate-500 mt-1 leading-relaxed">
                                                By saving, you verify that the extracted values accurately match the document on the left.
                                            </p>
                                        </div>
                                    </div>
                                </div>
                            </div>
                        </div>
                    </div>
                </div>
            </motion.div>

            {showSignaturePad && (
                <SignaturePad
                    onClose={() => setShowSignaturePad(false)}
                    onSave={handleSaveSignature}
                />
            )}
        </div>
    );
};

export default ExtractionModal;
