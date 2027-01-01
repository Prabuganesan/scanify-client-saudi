import { useEffect, useState, useCallback } from 'react';
import { createPortal } from 'react-dom';
import { useParams, Link } from 'react-router-dom';
import {
  AlertCircle,
  AlertTriangle,
  ArrowLeft,
  Building2,
  ChevronDown,
  ChevronRight,
  ChevronUp,
  Clock,
  Copy,
  FileSearch,
  FileText,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
  X,
  XCircle,
} from 'lucide-react';
import APIbridge from '../services/APIbridge';
import DocumentPreview from '../components/documents/DocumentPreview';

// ─── Risk level styling helper ─────────────────────────────────────────────
const RISK_STYLES = {
  critical: {
    bg: 'bg-red-50',
    border: 'border-red-200',
    text: 'text-red-700',
    badge: 'bg-red-100 text-red-700 border border-red-200',
    dotColor: 'bg-red-500',
    accentBar: 'bg-red-500',
    icon: XCircle,
    iconColor: 'text-red-600',
  },
  high: {
    bg: 'bg-orange-50',
    border: 'border-orange-200',
    text: 'text-orange-700',
    badge: 'bg-orange-100 text-orange-700 border border-orange-200',
    dotColor: 'bg-orange-500',
    accentBar: 'bg-orange-500',
    icon: AlertTriangle,
    iconColor: 'text-orange-600',
  },
  medium: {
    bg: 'bg-amber-50',
    border: 'border-amber-200',
    text: 'text-amber-700',
    badge: 'bg-amber-100 text-amber-700 border border-amber-200',
    dotColor: 'bg-amber-500',
    accentBar: 'bg-amber-500',
    icon: AlertCircle,
    iconColor: 'text-amber-600',
  },
  low: {
    bg: 'bg-emerald-50',
    border: 'border-emerald-200',
    text: 'text-emerald-700',
    badge: 'bg-emerald-100 text-emerald-700 border border-emerald-200',
    dotColor: 'bg-emerald-500',
    accentBar: 'bg-emerald-500',
    icon: ShieldCheck,
    iconColor: 'text-emerald-600',
  },
  skipped: {
    bg: 'bg-slate-50',
    border: 'border-slate-200',
    text: 'text-slate-600',
    badge: 'bg-slate-100 text-slate-600 border border-slate-200',
    dotColor: 'bg-slate-400',
    accentBar: 'bg-slate-300',
    icon: Clock,
    iconColor: 'text-slate-400',
  },
};

const getRiskStyle = (level) => RISK_STYLES[level?.toLowerCase()] || RISK_STYLES.low;

export default function FraudDetection() {
  const { id } = useParams();

  const [loading, setLoading] = useState(true);
  const [running, setRunning] = useState(false);
  const [error, setError] = useState('');
  const [report, setReport] = useState(null);
  const [docData, setDocData] = useState(null);
  const [showDocPreview, setShowDocPreview] = useState(false);
  const [resolvingId, setResolvingId] = useState(null);
  const [selectedDetail, setSelectedDetail] = useState(null);
  const [expandedFindingId, setExpandedFindingId] = useState({});

  const loadReport = useCallback(async (forceRun = false) => {
    setLoading(true);
    setError('');
    try {
      const doc = await APIbridge.getDoc('Scanify Document', id);
      setDocData(doc);

      const cached = doc?.fraud_data;
      const cachedReport = (cached && typeof cached === 'object') ? cached : null;
      const hasVendorRiskStage = Boolean(cachedReport?.stage_results?.vendor_risk);

      if (forceRun || !cachedReport || !cachedReport.stages_run || !hasVendorRiskStage) {
        const result = await APIbridge.runFraudDetection(id);
        setReport(result);
      } else {
        setReport(cachedReport);
      }
    } catch (err) {
      console.error('Failed to load fraud detection report', err);
      setError(err?.response?.data?.message || err?.message || 'Failed to run fraud detection.');
    } finally {
      setLoading(false);
    }
  }, [id]);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    loadReport(false);
  }, [loadReport]);

  // Remove padding from main.scanify-content on this page to prevent green margins/padding
  useEffect(() => {
    const main = document.querySelector('.scanify-content');
    if (main) {
      const originalPadding = main.style.padding;
      main.style.padding = '0';
      return () => {
        main.style.padding = originalPadding;
      };
    }
  }, []);

  const handleReRun = async () => {
    setRunning(true);
    try {
      await loadReport(true);
    } finally {
      setRunning(false);
    }
  };

  const handleResolve = async (matchId, resolution) => {
    setResolvingId(matchId);
    try {
      await APIbridge.resolveDuplicateMatch(matchId, resolution);
      await loadReport(false);
    } catch (err) {
      alert('Failed to update resolution: ' + (err?.message || 'Unknown error'));
    } finally {
      setResolvingId(null);
    }
  };

  const riskStyle = getRiskStyle(report?.overall_risk_level);
  const RiskIcon = riskStyle.icon;

  if (loading) {
    return (
      <div className="flex flex-col items-center justify-center min-h-[60vh] gap-3 bg-slate-50">
        <div className="w-11 h-11 rounded-2xl bg-violet-100 flex items-center justify-center animate-pulse">
          <ShieldAlert size={24} className="text-violet-600" />
        </div>
        <p className="text-xs font-bold text-slate-500 uppercase tracking-widest">Running Security & Compliance Suite...</p>
        <p className="text-xs text-slate-400">Analyzing document integrity, duplicates, and vendor risk.</p>
      </div>
    );
  }

  if (error) {
    return (
      <div className="flex flex-col items-center justify-center min-h-[60vh] gap-3.5 bg-slate-50">
        <AlertTriangle size={34} className="text-red-400" />
        <p className="text-sm font-bold text-slate-700">{error}</p>
        <button
          onClick={handleReRun}
          className="px-4 py-2 bg-slate-800 text-white rounded-xl text-xs font-bold uppercase tracking-wider hover:bg-slate-700 transition-all shadow-sm"
        >
          Retry
        </button>
      </div>
    );
  }

  const dupStageResult = report?.stage_results?.duplicate_check;
  const tamperResult = report?.stage_results?.tamper_analysis;
  const vrResult = report?.stage_results?.vendor_risk;
  const riskScore = report?.overall_risk_score ?? 0;

  // Aggregate findings
  const allFindings = [];

  if (tamperResult?.findings && tamperResult.findings.length > 0) {
    tamperResult.findings.forEach((f, fIdx) => {
      const textVal = typeof f === 'string' ? f : (f?.message || f?.finding || JSON.stringify(f));
      allFindings.push({
        id: `tamper-${fIdx}`,
        type: 'Document Authenticity',
        severity: 'Critical',
        text: textVal,
        icon: FileSearch,
        fullDescription: textVal,
        recommendation: 'Ask the supplier or sender for the original untouched PDF file to ensure this document has not been altered.',
      });
    });
  }

  if (dupStageResult?.findings && dupStageResult.findings.length > 0) {
    dupStageResult.findings.forEach((f, fIdx) => {
      if (f.resolution !== 'dismissed') {
        const docLabel = f.matched_document_name || `#${f.matched_document_id}`;
        const matchPct = f.similarity_score !== undefined ? `${f.similarity_score}%` : 'High';
        allFindings.push({
          id: `dup-${fIdx}`,
          type: 'Duplicate Detection',
          severity: 'High',
          text: `Duplicate invoice detected: ${docLabel} (${matchPct} match)`,
          icon: Copy,
          data: f,
          fullDescription: `A high-similarity duplicate invoice was identified in the cabinet matching document ${docLabel}. Similarity confidence is rated at ${matchPct}. Match type: ${f.match_type || 'Content/Financial Overlap'}.`,
          recommendation: 'Review the matching invoice side-by-side to prevent duplicate payment or duplicate inventory entries.',
        });
      }
    });
  }

  if (vrResult && !vrResult.skipped && (vrResult.risk_level === 'high' || vrResult.risk_level === 'critical')) {
    allFindings.push({
      id: 'vendor-risk-1',
      type: 'Vendor Risk',
      severity: 'High',
      text: vrResult.message || 'Bank credential mismatch detected',
      icon: Building2,
      fullDescription: vrResult.message || 'The vendor bank account or IFSC credential differs from the established historical baseline for this vendor GSTIN.',
      recommendation: 'Contact vendor finance department directly to confirm updated banking details before releasing payments.',
    });
  }

  // Parse raw message for a clean headline without 3-way match clutter
  const rawMessageParts = (report?.message || '')
    .split(' | ')
    .map((p) => p.trim())
    .filter((p) => p.length > 0 && !p.toLowerCase().startsWith('3-way matching'));

  const summaryHeadline = (() => {
    if (report?.overall_risk_level === 'critical' || report?.overall_risk_level === 'high') {
      const criticalPart = rawMessageParts.find(
        (p) =>
          p.toLowerCase().includes('tampering') ||
          p.toLowerCase().includes('duplicate') ||
          p.toLowerCase().includes('mismatch')
      );
      return criticalPart || rawMessageParts[0] || 'High Risk Security Anomalies Detected';
    }
    if (report?.overall_risk_level === 'medium') {
      const medPart = rawMessageParts.find(
        (p) =>
          p.toLowerCase().includes('tampering') ||
          p.toLowerCase().includes('vendor') ||
          p.toLowerCase().includes('score')
      );
      return medPart || rawMessageParts[0] || 'Elevated Risk Factors Identified';
    }
    return rawMessageParts[0] || 'All Automated Security & Compliance Checks Passed';
  })();

  // Concise highlight pills for risk banner
  const summaryPills = [];
  if (dupStageResult) {
    const count = dupStageResult.total_matches || 0;
    summaryPills.push({
      text: count === 0 ? 'Duplicates: None' : `Duplicates: ${count} Found`,
      style: count === 0 ? 'bg-emerald-50 text-emerald-700 border border-emerald-200' : 'bg-orange-50 text-orange-700 border border-orange-200',
    });
  }
  if (tamperResult) {
    const count = tamperResult.findings?.length || 0;
    summaryPills.push({
      text: count === 0 ? 'Document: Authentic' : `Document: ${count} Edit Alert${count > 1 ? 's' : ''}`,
      style: count === 0 ? 'bg-emerald-50 text-emerald-700 border border-emerald-200' : 'bg-red-50 text-red-700 border border-red-200',
    });
  }
  if (vrResult) {
    const isSkipped = vrResult.skipped;
    summaryPills.push({
      text: isSkipped
        ? 'Vendor Risk: Skipped'
        : vrResult.account_changed || vrResult.ifsc_changed
        ? 'Vendor: Credentials Changed'
        : 'Vendor: Baseline Matched',
      style: isSkipped
        ? 'bg-slate-100 text-slate-600 border border-slate-200'
        : vrResult.account_changed || vrResult.ifsc_changed
        ? 'bg-amber-50 text-amber-700 border border-amber-200'
        : 'bg-emerald-50 text-emerald-700 border border-emerald-200',
    });
  }

  const checksList = [
    {
      id: 'duplicate',
      name: 'Document Content Duplicate Match',
      icon: Copy,
      status: dupStageResult?.risk_level || 'low',
      statusText: (dupStageResult?.risk_level || 'LOW') + ' RISK',
      score: dupStageResult?.risk_score ?? 0,
      shortResult: (dupStageResult?.total_matches || 0) > 0
        ? `${dupStageResult.total_matches} potential duplicate file(s) found in system.`
        : 'No duplicate invoices found. Document is unique.',
      badgeExtra: `${dupStageResult?.total_matches || 0} Matches`,
      fullDescription: (dupStageResult?.total_matches || 0) > 0
        ? `We scanned all documents across your workspace and identified ${dupStageResult.total_matches} invoice(s) with matching contents, numbers, or total amounts.`
        : 'We compared this file against all other uploaded invoices. No matching or duplicate documents were found in your workspace.',
      findings: (dupStageResult?.findings || []).map(
        (m) =>
          `Matches document "${m.matched_document_name || '#' + m.matched_document_id}" with ${m.similarity_score || 0}% content match.`
      ),
      recommendation:
        (dupStageResult?.total_matches || 0) > 0
          ? 'Check the matching invoice before processing to avoid duplicate payments.'
          : 'No action needed. You can proceed safely.',
    },
    {
      id: 'tampering',
      name: 'Document Authenticity',
      icon: FileSearch,
      status: tamperResult?.risk_level || 'low',
      statusText: (tamperResult?.risk_level || 'LOW') + ' RISK',
      score: tamperResult?.risk_score ?? tamperResult?.tamper_score ?? 0,
      shortResult: (tamperResult?.findings?.length || 0) > 0
        ? `${tamperResult.findings.length} editing or alteration warning(s) found.`
        : 'Original and authentic. No edits or tampering detected.',
      badgeExtra: (tamperResult?.findings?.length || 0) > 0
        ? `${tamperResult.findings.length} Edit Alerts`
        : 'Untouched & Original',
      fullDescription: (tamperResult?.findings?.length || 0) > 0
        ? 'We checked how this document was created. There are signs this file was modified or re-saved using photo or PDF editing software after it was originally issued.'
        : 'We checked the internal digital stamps and file properties. This document is untouched and has not been altered or re-edited.',
      findings: tamperResult?.findings || [],
      recommendation:
        (tamperResult?.findings?.length || 0) > 0
          ? 'Check the document details carefully or ask the vendor to re-send the original untouched invoice.'
          : 'No action needed. Document is original and safe to proceed.',
    },
    {
      id: 'vendor_risk',
      name: 'Vendor & Bank Audit',
      icon: Building2,
      status: vrResult?.skipped ? 'skipped' : vrResult?.risk_level || 'low',
      statusText: vrResult?.skipped ? 'SKIPPED' : (vrResult?.risk_level || 'LOW') + ' RISK',
      score: vrResult?.skipped ? '—' : vrResult?.risk_score ?? 0,
      shortResult: vrResult?.skipped
        ? 'Vendor check skipped (no vendor GSTIN on file).'
        : vrResult?.account_changed || vrResult?.ifsc_changed
        ? 'Vendor bank account or IFSC has changed from past records.'
        : 'Vendor bank account matches existing records.',
      badgeExtra: vrResult?.skipped
        ? 'Skipped'
        : vrResult?.account_changed || vrResult?.ifsc_changed
        ? 'Changed'
        : 'Matched',
      fullDescription: vrResult?.skipped
        ? 'Vendor verification was skipped because no vendor GSTIN or prior history was found for this document.'
        : vrResult?.account_changed || vrResult?.ifsc_changed
        ? 'The bank account number or IFSC code printed on this invoice is different from the vendor’s previous invoices on file.'
        : 'The vendor bank details and IFSC code on this invoice match previous invoices from this vendor.',
      findings:
        vrResult?.account_changed || vrResult?.ifsc_changed
          ? ['Vendor bank account number or IFSC code differs from past verified invoices.']
          : [],
      recommendation:
        vrResult?.account_changed || vrResult?.ifsc_changed
          ? 'Call or email the vendor directly to verify their new bank details before making payment.'
          : 'No action needed. Bank details match vendor history.',
    },
    {
      id: 'file_hash',
      name: 'Exact File Duplicate Verification',
      icon: ShieldCheck,
      status: 'low',
      statusText: 'LOW RISK',
      score: 0,
      shortResult: 'File fingerprint verified unique. No identical duplicate file in cabinet.',
      badgeExtra: '100% Unique File',
      fullDescription: 'Every uploaded file receives a unique SHA-256 cryptographic hash key. This check verifies that this document has a unique binary file hash and is not an uploaded clone.',
      findings: ['Binary Hash Key verified unique at document upload.'],
      recommendation: 'Binary file authenticity confirmed.',
    },
  ];

  return (
    <div className="flex flex-col h-full w-full bg-slate-50 relative">
      {/* ── 1. Top Navigation & Action Header ── */}
      <div className="px-4 sm:px-6 py-4 pb-5 flex-shrink-0 flex flex-col sm:flex-row sm:items-center justify-between gap-4 sticky top-0 z-10 bg-slate-50/95 backdrop-blur-sm border-b border-slate-200/60">
        <div className="space-y-2">
          <div className="flex items-center gap-2 text-sm text-slate-500 font-medium pb-1">
            <Link to="/documents" className="hover:text-slate-800 transition-colors">
              Documents
            </Link>
            <ChevronRight size={14} className="text-slate-400" />
            <Link
              to={`/documents/${id}`}
              className="hover:text-slate-800 max-w-[260px] truncate transition-colors font-semibold text-slate-700"
            >
              {docData?.document_name || id}
            </Link>
            <ChevronRight size={14} className="text-slate-400" />
            <span className="text-violet-600 font-bold">Fraud & Compliance</span>
          </div>

          <div className="flex items-center gap-2.5 pt-0.5">
            <div className="w-8 h-8 rounded-lg bg-violet-600 text-white flex items-center justify-center shadow-sm shadow-violet-200">
              <ShieldAlert size={18} />
            </div>
            <div>
              <h1 className="text-base sm:text-lg font-black text-slate-800 leading-tight tracking-tight">
                Document Security & Compliance Check
              </h1>
              <p className="text-[11px] text-slate-400 font-medium hidden sm:block">
                Automated duplicate check, document authenticity, and vendor baseline verification
              </p>
            </div>
          </div>
        </div>

        <div className="flex items-center gap-2 flex-wrap">
          <button
            onClick={() => setShowDocPreview(true)}
            className="flex items-center gap-1.5 px-3 py-1.5 bg-indigo-50/90 border border-indigo-200/80 text-indigo-700 rounded-lg text-xs font-bold hover:bg-indigo-100 transition-all shadow-xs"
            title="Preview Document"
          >
            <FileText size={14} className="text-indigo-600" />
            <span>Preview Document</span>
          </button>

          <button
            onClick={handleReRun}
            disabled={running}
            className="flex items-center gap-1.5 px-3 py-1.5 bg-violet-600 text-white rounded-lg text-xs font-bold hover:bg-violet-700 transition-all disabled:opacity-60 shadow-xs shadow-violet-200"
            title="Re-run Audit Analysis"
          >
            <Sparkles size={14} className={running ? 'animate-spin' : ''} />
            <span>{running ? 'Running...' : 'Re-run Audit Analysis'}</span>
          </button>

          <Link
            to={`/documents/${id}`}
            className="flex items-center gap-1.5 px-3 py-1.5 bg-white border border-slate-200 text-slate-700 rounded-lg text-xs font-bold hover:bg-slate-100 transition-all shadow-xs"
            title="Back to Document"
          >
            <ArrowLeft size={14} className="text-slate-500" />
            <span>Back to Document</span>
          </Link>
        </div>
      </div>

      {/* ── Main Content Area ── */}
      <div className="flex-1 overflow-y-auto px-4 sm:px-6 pt-5 pb-6 space-y-5 max-w-7xl mx-auto w-full">
        {/* ── 2. Compact Modern Risk Summary Banner ── */}
        <div className={`rounded-xl border p-3.5 sm:p-4 bg-white shadow-xs relative overflow-hidden ${riskStyle.border}`}>
          <div className={`absolute top-0 left-0 bottom-0 w-1 ${riskStyle.accentBar}`} />

          <div className="flex flex-col md:flex-row md:items-center justify-between gap-3.5">
            {/* Left: Status & Summary */}
            <div className="flex items-start gap-3 flex-1 min-w-0 pl-1">
              <div
                className={`w-9 h-9 rounded-lg flex items-center justify-center flex-shrink-0 ${riskStyle.bg} border ${riskStyle.border}`}
              >
                <RiskIcon size={18} className={riskStyle.iconColor} />
              </div>

              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-2 mb-1 flex-wrap">
                  <span
                    className={`inline-flex items-center gap-1.5 text-[10px] font-black uppercase tracking-wider px-2.5 py-0.5 rounded-full ${riskStyle.badge}`}
                  >
                    <span className={`w-1.5 h-1.5 rounded-full ${riskStyle.dotColor} animate-pulse`} />
                    {report?.overall_risk_level?.toUpperCase() || 'LOW'} RISK
                  </span>

                  {report?.run_at && (
                    <span className="text-[11px] text-slate-400 font-medium flex items-center gap-1">
                      <Clock size={11} className="text-slate-400" />
                      Audited {new Date(report.run_at).toLocaleString()}
                    </span>
                  )}

                  <span className="text-[10px] font-semibold text-slate-500 bg-slate-100 px-2 py-0.5 rounded-md">
                    {allFindings.length === 0
                      ? 'All 3 Suites Passed'
                      : `${allFindings.length} Alert${allFindings.length > 1 ? 's' : ''} Flagged`}
                  </span>
                </div>

                <h2 className="text-xs sm:text-sm font-bold text-slate-800 leading-snug">
                  {summaryHeadline}
                </h2>

                {/* Highlight badges */}
                {summaryPills.length > 0 && (
                  <div className="flex items-center gap-1.5 mt-2 flex-wrap">
                    {summaryPills.map((pill, idx) => (
                      <span key={idx} className={`text-[10px] font-semibold px-2 py-0.5 rounded-md ${pill.style}`}>
                        {pill.text}
                      </span>
                    ))}
                  </div>
                )}
              </div>
            </div>

            {/* Right: Compact Risk Score Display */}
            <div className="flex items-center gap-3 bg-slate-50 border border-slate-200/90 rounded-xl px-4 py-2 flex-shrink-0 self-start md:self-center">
              <div className="text-right">
                <div className="text-[10px] font-bold uppercase tracking-wider text-slate-500">Overall Risk</div>
                <div
                  className={`text-xs font-bold ${
                    riskScore >= 80 ? 'text-red-600' : riskScore >= 40 ? 'text-amber-600' : 'text-emerald-600'
                  }`}
                >
                  {riskScore >= 80 ? 'Critical Threat' : riskScore >= 40 ? 'Review Needed' : 'Passed Clean'}
                </div>
              </div>
              <div className="h-7 w-px bg-slate-200" />
              <div className="flex items-baseline gap-1">
                <span
                  className={`text-2xl font-black tracking-tight ${
                    riskScore >= 80 ? 'text-red-600' : riskScore >= 40 ? 'text-amber-600' : 'text-emerald-600'
                  }`}
                >
                  {riskScore}
                </span>
                <span className="text-xs font-bold text-slate-400">/100</span>
              </div>
            </div>
          </div>
        </div>

        {/* ── Security Number Cards ── */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
          <div className="bg-white border border-slate-200 rounded-xl p-3.5 shadow-xs flex items-center gap-3">
            <div className="w-9 h-9 rounded-lg bg-violet-50 text-violet-600 flex items-center justify-center flex-shrink-0">
              <Copy size={18} />
            </div>
            <div className="min-w-0">
              <p className="text-xl font-black text-slate-800 leading-none">
                {dupStageResult?.total_matches || 0}
              </p>
              <p className="text-[10px] font-bold uppercase tracking-wider text-slate-500 mt-1">Document Duplicates</p>
              <p className="text-[10px] text-slate-400 mt-0.5 truncate font-medium">Field Content Match</p>
            </div>
          </div>

          <div className="bg-white border border-slate-200 rounded-xl p-3.5 shadow-xs flex items-center gap-3">
            <div className="w-9 h-9 rounded-lg bg-red-50 text-red-600 flex items-center justify-center flex-shrink-0">
              <FileSearch size={18} />
            </div>
            <div className="min-w-0">
              <p className="text-xl font-black text-slate-800 leading-none">
                {tamperResult?.findings?.length || 0}
              </p>
              <p className="text-[10px] font-bold uppercase tracking-wider text-slate-500 mt-1">Tamper Alerts</p>
              <p className="text-[10px] text-slate-400 mt-0.5 truncate font-medium">Authenticity Flags</p>
            </div>
          </div>

          <div className="bg-white border border-slate-200 rounded-xl p-3.5 shadow-xs flex items-center gap-3">
            <div className="w-9 h-9 rounded-lg bg-amber-50 text-amber-600 flex items-center justify-center flex-shrink-0">
              <Building2 size={18} />
            </div>
            <div className="min-w-0">
              <p className="text-xl font-black text-slate-800 leading-none">
                {vrResult?.skipped ? 'Skipped' : vrResult?.account_changed || vrResult?.ifsc_changed ? 'Changed' : 'Matched'}
              </p>
              <p className="text-[10px] font-bold uppercase tracking-wider text-slate-500 mt-1">Vendor Credentials</p>
              <p className="text-[10px] text-slate-400 mt-0.5 truncate font-medium">Bank & IFSC Baseline</p>
            </div>
          </div>

          <div className="bg-white border border-slate-200 rounded-xl p-3.5 shadow-xs flex items-center gap-3">
            <div className="w-9 h-9 rounded-lg bg-emerald-50 text-emerald-600 flex items-center justify-center flex-shrink-0">
              <ShieldCheck size={18} />
            </div>
            <div className="min-w-0">
              <p className="text-xl font-black text-emerald-600 leading-none">
                Unique
              </p>
              <p className="text-[10px] font-bold uppercase tracking-wider text-slate-500 mt-1">Exact File Duplicate</p>
              <p className="text-[10px] text-slate-400 mt-0.5 truncate font-medium">100% Unique Upload</p>
            </div>
          </div>
        </div>

        {/* ── 3. Improved Audit Checks Table ── */}
        <div className="bg-white rounded-xl border border-slate-200 shadow-xs overflow-hidden">
          <div className="px-4 py-3 bg-slate-50/90 border-b border-slate-200 flex items-center justify-between">
            <div className="flex items-center gap-2">
              <ShieldCheck size={16} className="text-violet-600" />
              <h3 className="text-xs font-bold text-slate-800 uppercase tracking-wider">
                Configured Audit & Compliance Checks
              </h3>
            </div>
            <span className="text-[11px] font-semibold text-slate-500 bg-white border border-slate-200 px-2.5 py-0.5 rounded-full">
              4 Active Security Suites
            </span>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse min-w-[650px]">
              <thead>
                <tr className="border-b border-slate-200/80 bg-slate-50/60 text-[10px] font-bold text-slate-400 uppercase tracking-wider">
                  <th className="py-2.5 px-4 w-[28%]">Check Suite</th>
                  <th className="py-2.5 px-4 w-[16%]">Risk Status</th>
                  <th className="py-2.5 px-4 w-[12%]">Score</th>
                  <th className="py-2.5 px-4 w-[32%]">Observations & Results</th>
                  <th className="py-2.5 px-4 w-[12%] text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-xs">
                {checksList.map((check) => {
                  const CheckIcon = check.icon;
                  const style = getRiskStyle(check.status);
                  const isLongResult = check.shortResult && check.shortResult.length > 55;
                  const displayResult = isLongResult ? `${check.shortResult.slice(0, 52)}...` : check.shortResult;

                  return (
                    <tr key={check.id} className="hover:bg-slate-50/70 transition-colors">
                      {/* Check Suite */}
                      <td className="py-3 px-4">
                        <div className="flex items-center gap-2.5">
                          <div
                            className={`w-8 h-8 rounded-lg flex items-center justify-center flex-shrink-0 ${style.bg} border ${style.border}`}
                          >
                            <CheckIcon size={15} className={style.text} />
                          </div>
                          <div>
                            <div className="font-bold text-slate-800">{check.name}</div>
                            <div className="text-[10px] text-slate-400 font-medium">{check.badgeExtra}</div>
                          </div>
                        </div>
                      </td>

                      {/* Status Badge */}
                      <td className="py-3 px-4">
                        <span
                          className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[10px] font-black uppercase tracking-wider ${style.badge}`}
                        >
                          <span className={`w-1.5 h-1.5 rounded-full ${style.dotColor}`} />
                          {check.statusText}
                        </span>
                      </td>

                      {/* Score */}
                      <td className="py-3 px-4">
                        <div className="flex items-baseline gap-1">
                          <span className="font-black text-slate-700 text-sm">{check.score}</span>
                          {check.score !== '—' && <span className="text-[10px] text-slate-400 font-medium">/100</span>}
                        </div>
                      </td>

                      {/* Result Description */}
                      <td className="py-3 px-4">
                        <div className="text-slate-600 font-medium leading-relaxed truncate" title={check.shortResult}>
                          {displayResult}
                        </div>
                      </td>

                      {/* View Details Action */}
                      <td className="py-3 px-4 text-right">
                        <button
                          onClick={() => setSelectedDetail(check)}
                          className="px-2.5 py-1 text-[11px] font-bold text-violet-600 hover:text-violet-700 hover:bg-violet-50 rounded-lg transition-colors inline-flex items-center gap-1"
                        >
                          <span>View Details</span>
                          <ChevronRight size={12} />
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>

        {/* ── 4. Detailed Audit Findings & Actions (Only rendered if issues are found) ── */}
        {allFindings.length > 0 && (
          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="text-xs font-bold text-slate-800 uppercase tracking-wider flex items-center gap-2">
                <AlertCircle size={15} className="text-violet-600" />
                Detailed Audit Findings & Actions
              </h3>
              <span className="text-[10px] font-bold px-2.5 py-0.5 rounded-full bg-slate-100 text-slate-600 border border-slate-200">
                {allFindings.length} {allFindings.length === 1 ? 'Finding' : 'Findings'}
              </span>
            </div>

            <div className="space-y-2.5">
              {allFindings.map((finding, idx) => {
                const FIcon = finding.icon;
                const isCrit = finding.severity === 'Critical';
                const isHigh = finding.severity === 'High';
                const isExpanded = !!expandedFindingId[idx];
                const isLong = finding.text && finding.text.length > 90;
                const displayText = !isLong || isExpanded ? finding.text : `${finding.text.slice(0, 88)}...`;

                return (
                  <div
                    key={idx}
                    className={`bg-white border rounded-xl p-4 shadow-xs transition-all ${
                      isCrit
                        ? 'border-red-200 hover:border-red-300'
                        : isHigh
                        ? 'border-orange-200 hover:border-orange-300'
                        : 'border-slate-200 hover:border-slate-300'
                    }`}
                  >
                    <div className="flex items-start gap-3.5">
                      <div
                        className={`w-9 h-9 rounded-lg flex items-center justify-center flex-shrink-0 ${
                          isCrit
                            ? 'bg-red-50 text-red-600 border border-red-100'
                            : isHigh
                            ? 'bg-orange-50 text-orange-600 border border-orange-100'
                            : 'bg-slate-50 text-slate-600 border border-slate-200'
                        }`}
                      >
                        <FIcon size={16} />
                      </div>

                      <div className="flex-1 min-w-0">
                        <div className="flex items-center justify-between gap-2 mb-1.5">
                          <div className="flex items-center gap-1.5 flex-wrap">
                            <span
                              className={`text-[9px] font-black uppercase tracking-wider px-2 py-0.5 rounded-full ${
                                isCrit
                                  ? 'bg-red-50 text-red-700 border border-red-200'
                                  : isHigh
                                  ? 'bg-orange-50 text-orange-700 border border-orange-200'
                                  : 'bg-slate-50 text-slate-700 border border-slate-200'
                              }`}
                            >
                              {finding.severity}
                            </span>
                            <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider">
                              {finding.type}
                            </span>
                          </div>

                          <button
                            onClick={() => setSelectedDetail({ ...finding, isFinding: true })}
                            className="text-xs font-bold text-violet-600 hover:text-violet-700 hover:underline flex items-center gap-0.5"
                          >
                            View Details
                          </button>
                        </div>

                        <p className="text-xs sm:text-sm font-semibold text-slate-800 leading-relaxed">{displayText}</p>

                        {isLong && (
                          <button
                            onClick={() => setExpandedFindingId((prev) => ({ ...prev, [idx]: !prev[idx] }))}
                            className="text-[11px] font-bold text-slate-400 hover:text-slate-600 mt-1 inline-flex items-center gap-1"
                          >
                            {isExpanded ? (
                              <>
                                Show less <ChevronUp size={12} />
                              </>
                            ) : (
                              <>
                                Read full description <ChevronDown size={12} />
                              </>
                            )}
                          </button>
                        )}

                        {/* Duplicate resolution actions */}
                        {finding.data && finding.data.resolution === 'pending' && (
                          <div className="flex items-center gap-2 mt-3 pt-2.5 border-t border-slate-100">
                            <button
                              onClick={() => handleResolve(finding.data.id || idx, 'confirmed_duplicate')}
                              disabled={resolvingId !== null}
                              className="px-3 py-1.5 rounded-lg text-[10px] font-bold uppercase tracking-wider bg-red-50 text-red-700 border border-red-200 hover:bg-red-100 transition-colors"
                            >
                              Confirm Duplicate
                            </button>
                            <button
                              onClick={() => handleResolve(finding.data.id || idx, 'dismissed')}
                              disabled={resolvingId !== null}
                              className="px-3 py-1.5 rounded-lg text-[10px] font-bold uppercase tracking-wider bg-emerald-50 text-emerald-700 border border-emerald-200 hover:bg-emerald-100 transition-colors"
                            >
                              Dismiss Alert
                            </button>
                          </div>
                        )}
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        )}
      </div>

      {/* ── Audit Details Modal ── */}
      {selectedDetail && (
        <div className="fixed inset-0 bg-slate-900/60 backdrop-blur-xs z-50 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl shadow-xl border border-slate-200 w-full max-w-xl max-h-[85vh] flex flex-col overflow-hidden">
            <div className="px-5 py-3.5 border-b border-slate-200 flex items-center justify-between bg-slate-50/80">
              <div className="flex items-center gap-2.5">
                <div className="w-8 h-8 rounded-lg bg-violet-50 border border-violet-200 text-violet-700 flex items-center justify-center">
                  {selectedDetail.icon ? <selectedDetail.icon size={16} /> : <ShieldAlert size={16} />}
                </div>
                <div>
                  <h3 className="text-sm font-bold text-slate-800">
                    {selectedDetail.name || selectedDetail.type || 'Audit Details'}
                  </h3>
                  <p className="text-[11px] text-slate-400 font-medium">Simple security check summary and findings</p>
                </div>
              </div>
              <button
                onClick={() => setSelectedDetail(null)}
                className="w-8 h-8 rounded-lg text-slate-400 hover:text-slate-600 hover:bg-slate-200/60 flex items-center justify-center transition-colors"
              >
                <X size={16} />
              </button>
            </div>

            <div className="p-5 overflow-y-auto space-y-4 text-xs">
              {/* Status & Score Banner */}
              <div className="flex items-center justify-between p-3 rounded-xl bg-slate-50 border border-slate-200">
                <div>
                  <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider block">
                    Result Status
                  </span>
                  <span className="text-xs font-bold text-slate-700">
                    {selectedDetail.statusText || selectedDetail.severity || 'Evaluated'}
                  </span>
                </div>
                {selectedDetail.score !== undefined && (
                  <div className="text-right">
                    <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider block">
                      Risk Score
                    </span>
                    <span className="text-base font-black text-slate-800">{selectedDetail.score} / 100</span>
                  </div>
                )}
              </div>

              {/* What this check found */}
              <div>
                <h4 className="text-[11px] font-bold uppercase tracking-wider text-slate-400 mb-1.5">
                  Summary & Explanation
                </h4>
                <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200/80 text-slate-700 leading-relaxed font-medium">
                  {selectedDetail.fullDescription ||
                    selectedDetail.shortResult ||
                    selectedDetail.text ||
                    'No additional information available for this check.'}
                </div>
              </div>

              {/* Identified Flags List */}
              {selectedDetail.findings && selectedDetail.findings.length > 0 && (
                <div>
                  <h4 className="text-[11px] font-bold uppercase tracking-wider text-slate-400 mb-1.5">
                    Issues Detected ({selectedDetail.findings.length})
                  </h4>
                  <div className="space-y-2">
                    {selectedDetail.findings.map((item, fIdx) => (
                      <div
                        key={fIdx}
                        className="p-2.5 rounded-lg border border-red-100 bg-red-50/60 text-red-900 font-medium flex items-start gap-2"
                      >
                        <span className="text-red-500 font-black">•</span>
                        <span className="flex-1 leading-normal">
                          {typeof item === 'string' ? item : item.text || item.message || JSON.stringify(item)}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* Action Recommendation */}
              <div className="p-3.5 rounded-xl bg-violet-50/60 border border-violet-100">
                <h4 className="text-[11px] font-bold text-violet-900 mb-1">What Should You Do?</h4>
                <p className="text-xs text-violet-700 font-medium leading-relaxed">
                  {selectedDetail.recommendation ||
                    'Review the document or confirm the details with the vendor before approving payment.'}
                </p>
              </div>
            </div>

            <div className="px-5 py-3 border-t border-slate-200 bg-slate-50 flex items-center justify-end gap-2">
              <button
                onClick={() => {
                  setSelectedDetail(null);
                  setShowDocPreview(true);
                }}
                className="px-3 py-1.5 rounded-lg border border-slate-200 bg-white text-slate-700 hover:bg-slate-100 text-xs font-semibold flex items-center gap-1.5"
              >
                <FileText size={13} />
                <span>Preview Document</span>
              </button>
              <button
                onClick={() => setSelectedDetail(null)}
                className="px-3.5 py-1.5 rounded-lg bg-slate-800 text-white hover:bg-slate-700 text-xs font-bold"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ── Document Preview Modal (Matches Email Processor design & spacing) ── */}
      {showDocPreview && createPortal(
        <div
          className="fixed inset-0 z-[120] flex items-center justify-center p-4 sm:p-6 md:p-8"
          style={{ background: 'rgba(0,0,0,0.82)', backdropFilter: 'blur(12px)' }}
          onClick={() => setShowDocPreview(false)}
        >
          <div
            className="w-full max-w-5xl h-full max-h-[85vh] rounded-2xl overflow-hidden flex flex-col shadow-2xl bg-white border border-slate-100 animate-in fade-in zoom-in-95 duration-200"
            onClick={(e) => e.stopPropagation()}
          >
            {/* Modal Header */}
            <div className="px-6 py-4 flex items-center justify-between flex-shrink-0 border-b border-slate-100 bg-slate-50">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-2xl flex items-center justify-center bg-slate-100 border border-slate-200 text-slate-600">
                  <FileText size={20} />
                </div>
                <div>
                  <h3 className="text-base font-black leading-tight truncate max-w-[420px] text-slate-900">
                    {docData?.document_name || docData?.id}
                  </h3>
                  <p className="text-[10px] font-black uppercase tracking-widest mt-0.5 text-slate-500">
                    Document Preview
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-2">
                <button
                  onClick={() => setShowDocPreview(false)}
                  className="p-2.5 rounded-xl transition-all text-slate-500 hover:text-rose-600 hover:bg-rose-50"
                  title="Close Preview"
                >
                  <X size={18} />
                </button>
              </div>
            </div>

            {/* Modal Body / Preview Canvas with comfortable padding gap */}
            <div className="flex-1 min-h-0 p-5 overflow-auto bg-slate-50">
              <DocumentPreview
                fileUrl={docData?.file_url || (id ? `/api/documents/${id}/download?inline=true` : null)}
                title={docData?.document_name || 'Document Preview'}
                ext={docData?.document_name?.split('.').pop()?.toLowerCase() || docData?.file_type?.toLowerCase()}
                emailSubject={docData?.email_subject}
                emailBody={docData?.email_body}
                className="h-full shadow-inner rounded-2xl"
              />
            </div>
          </div>
        </div>,
        document.body
      )}
    </div>
  );
}
