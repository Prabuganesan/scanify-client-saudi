import { useEffect, useState, useMemo, useRef, Fragment } from "react";
import { createPortal } from "react-dom";
import { Link, useSearchParams } from "react-router-dom";
import {
  AlertTriangle, Building2, Check, CheckCircle2, ChevronDown, Clock, Copy,
  Download, ExternalLink, Eye, FileSearch, FileText, Files, FolderOpen, RefreshCw,
  RotateCw, Search, ShieldAlert, ShieldCheck, SlidersHorizontal, X,
} from "lucide-react";
import APIbridge from "../services/APIbridge";
import { useApp } from "../context/AppContext";
import DocumentPreview from "../components/documents/DocumentPreview";
import DuplicateScanCompleteModal from "../components/common/DuplicateScanCompleteModal";

const MATCH_TYPE_LABELS = {
  exact: { label: "Exact File Duplicate (100% Match)", color: "bg-red-50 text-red-700 border border-red-200" },
  hash: { label: "Exact File Copy (Identical)", color: "bg-indigo-50 text-indigo-700 border border-indigo-200" },
  fuzzy: { label: "Fuzzy / Text Match", color: "bg-amber-50 text-amber-700 border border-amber-200" },
  financial_overlap: { label: "Financial Overlap", color: "bg-yellow-50 text-yellow-800 border border-yellow-200" },
};

const AUDIT_STATUS_COLORS = {
  "Critical": "bg-red-50 text-red-700 border-red-200",
  "High Risk": "bg-red-50 text-red-700 border-red-200",
  "Medium Risk": "bg-amber-50 text-amber-700 border-amber-200",
  "Low Risk": "bg-blue-50 text-blue-700 border-blue-200",
  "Clear": "bg-emerald-50 text-emerald-700 border-emerald-200",
  "Clean": "bg-emerald-50 text-emerald-700 border-emerald-200",
  "Not Run": "bg-slate-50 text-slate-500 border-slate-200",
  "Not Enabled": "bg-slate-50 text-slate-400 border-slate-200",
};

const STATUS_FILTER_OPTIONS = [
  { value: "", label: "All Statuses", dot: "bg-slate-400" },
  { value: "Critical", label: "Critical", dot: "bg-red-500" },
  { value: "High Risk", label: "High Risk", dot: "bg-red-500" },
  { value: "Medium Risk", label: "Medium Risk", dot: "bg-amber-500" },
  { value: "Clear", label: "Clear", dot: "bg-emerald-500" },
  { value: "Not Run", label: "Not Run", dot: "bg-slate-400" },
];

function safeParseJson(val, fallback = null) {
  if (!val) return fallback;
  if (typeof val === "object") return val;
  try {
    return JSON.parse(val);
  } catch {
    return fallback;
  }
}

function fmtDate(d) {
  if (!d) return "—";
  return new Date(d).toLocaleDateString("en-IN", { day: "2-digit", month: "short", year: "numeric" });
}

function getDocType(doc) {
  const name = (doc.document_name || "").toLowerCase();
  if (name.endsWith(".pdf")) return "PDF";
  if (name.endsWith(".png") || name.endsWith(".jpg") || name.endsWith(".jpeg")) return "Image";
  if (name.endsWith(".xlsx") || name.endsWith(".xls")) return "Excel";
  if (name.endsWith(".docx") || name.endsWith(".doc")) return "Word";
  if (name.endsWith(".csv")) return "CSV";
  return "Document";
}

function simplifyFinding(finding) {
  if (!finding) return "";
  const s = String(finding);
  if (/font mismatch/i.test(s)) return "Font mismatch: Characters look different from original layout";
  if (/metadata/i.test(s) && /alter|mod/i.test(s)) return "File history shows recent edits after creation";
  if (/compression|ela/i.test(s)) return "Image artifacts suggest numbers or text were copied/pasted";
  if (/hash/i.test(s)) return "Document content has been altered from baseline";
  if (/account/i.test(s) && /mismatch|diff/i.test(s)) return "Bank account differs from verified vendor record";
  if (/ifsc/i.test(s)) return "Bank branch IFSC code does not match vendor baseline";
  return s;
}

export default function FraudDashboard() {
  const [searchParams, setSearchParams] = useSearchParams();
  const initialCabinet = searchParams.get("cabinet") || "";
  const initialTab = (() => {
    const t = searchParams.get("tab") || "";
    if (t === "3way") return "hash_duplicate";
    return t || "hash_duplicate";
  })();

  const [activeTab, setActiveTab] = useState(initialTab);
  const [selectedCabinet, setSelectedCabinet] = useState(initialCabinet);
  const [cabinetsList, setCabinetsList] = useState([]);
  const [fullCabinetsList, setFullCabinetsList] = useState([]);
  const [loading, setLoading] = useState(true);
  const [scanning, setScanning] = useState(false);
  const [data, setData] = useState(null);
  const [page, setPage] = useState(1);
  const [resolvingId, setResolvingId] = useState(null);
  const [runningDocId, setRunningDocId] = useState(null);
  const [scanCompleteModal, setScanCompleteModal] = useState({ open: false, scanned: 0, matches: 0 });
  const [previewDoc, setPreviewDoc] = useState(null);

  // Cabinet Dropdown
  const [cabinetOpen, setCabinetOpen] = useState(false);
  const [cabinetSearch, setCabinetSearch] = useState("");
  const cabinetRef = useRef(null);

  // Status Filter Custom Dropdown
  const [statusDropdownOpen, setStatusDropdownOpen] = useState(false);
  const statusDropdownRef = useRef(null);

  // Filters
  const [tableSearch, setTableSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("");
  const [dateFilter, setDateFilter] = useState("");
  const PAGE_SIZE = 20;

  // Cabinet-level Quick Fraud Config Modal
  const [showFraudConfigModal, setShowFraudConfigModal] = useState(false);
  const [fraudConfigSaving, setFraudConfigSaving] = useState(false);
  const [modalEngineOn, setModalEngineOn] = useState(false);
  const [modalStages, setModalStages] = useState([]);
  const [modalScope, setModalScope] = useState("cabinet");
  const [modalThreshold, setModalThreshold] = useState(80);

  const { cabinets: appCabinets } = useApp();

  // Helper to match cabinet by id, name, or cabinet_name
  const findCabinet = (key, list = cabinetsList) => {
    if (!key) return null;
    const str = String(key).trim();
    return (list || []).find(c =>
      String(c.id) === str ||
      String(c.name || "").toLowerCase() === str.toLowerCase() ||
      String(c.cabinet_name || "").toLowerCase() === str.toLowerCase()
    );
  };

  useEffect(() => {
    function handleClick(e) {
      if (cabinetRef.current && !cabinetRef.current.contains(e.target)) setCabinetOpen(false);
      if (statusDropdownRef.current && !statusDropdownRef.current.contains(e.target)) setStatusDropdownOpen(false);
    }
    document.addEventListener("mousedown", handleClick);
    return () => document.removeEventListener("mousedown", handleClick);
  }, []);

  useEffect(() => {
    async function fetchCabinets() {
      try {
        const cabs = await APIbridge.getCabinets();
        if (Array.isArray(cabs) && cabs.length > 0) {
          setFullCabinetsList(cabs);
          setCabinetsList(cabs);
        } else if (Array.isArray(appCabinets) && appCabinets.length > 0) {
          setCabinetsList(appCabinets);
        }
      } catch (err) {
        console.error("Failed to load cabinets", err);
        if (Array.isArray(appCabinets)) setCabinetsList(appCabinets);
      }
    }
    fetchCabinets();
  }, [appCabinets]);

  // When cabinets list is loaded, resolve numeric cabinet ID (e.g. 25) to its real cabinet name
  useEffect(() => {
    if (selectedCabinet && cabinetsList.length > 0) {
      const match = findCabinet(selectedCabinet, cabinetsList);
      if (match) {
        const canonical = match.cabinet_name || match.name;
        if (canonical && canonical !== selectedCabinet) {
          setSelectedCabinet(canonical);
          setSearchParams(params => {
            params.set("cabinet", canonical);
            return params;
          }, { replace: true });
        }
      }
    }
  }, [cabinetsList, selectedCabinet, setSearchParams]);

  const load = async (p = 1, cabId = selectedCabinet) => {
    setLoading(true);
    try {
      const result = await APIbridge.getFraudDashboard(p, PAGE_SIZE, cabId);
      setData(result);
      setPage(p);
    } catch (err) {
      console.error("Failed to load cabinet fraud dashboard", err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    let mounted = true;
    (async () => {
      try {
        setLoading(true);
        const result = await APIbridge.getFraudDashboard(1, PAGE_SIZE, selectedCabinet);
        if (mounted) {
          setData(result);
          setPage(1);
        }
      } catch (err) {
        console.error("Failed to load cabinet fraud dashboard", err);
      } finally {
        if (mounted) setLoading(false);
      }
    })();
    return () => { mounted = false; };
  }, [selectedCabinet]);

  const currentCabinetObj = useMemo(() => {
    if (!selectedCabinet) return null;
    return findCabinet(selectedCabinet, fullCabinetsList.length > 0 ? fullCabinetsList : cabinetsList);
  }, [selectedCabinet, fullCabinetsList, cabinetsList]);

  const isCabinetSelected = Boolean(selectedCabinet && currentCabinetObj);
  const isCabinetEngineOn = isCabinetSelected
    ? Boolean(Number(currentCabinetObj.enable_fraud_detection))
    : true;

  const checkCabStage = (cab, stageKey) => {
    if (!cab) return false;
    if (!Boolean(Number(cab.enable_fraud_detection))) return false;
    const stages = cab.fraud_detection_config?.enabled_stages || [];
    if (stageKey === "hash_duplicate" || stageKey === "exact_file_duplicate") {
      return stages.includes("exact_file_duplicate") || stages.includes("duplicate_check");
    }
    if (stageKey === "duplicate" || stageKey === "content_duplicate") {
      return stages.includes("content_duplicate") || stages.includes("duplicate_check");
    }
    if (stageKey === "tampering" || stageKey === "tamper_analysis") {
      return stages.includes("tamper_analysis");
    }
    if (stageKey === "vendor_bank" || stageKey === "vendor_risk") {
      return stages.includes("vendor_risk");
    }
    return false;
  };

  const isExactDuplicateEnabled = isCabinetSelected
    ? checkCabStage(currentCabinetObj, "hash_duplicate")
    : true; // Default ON for all cabinets in global view

  const isContentDuplicateEnabled = isCabinetSelected
    ? checkCabStage(currentCabinetObj, "duplicate")
    : (cabinetsList.length > 0 ? cabinetsList.some(c => checkCabStage(c, "duplicate")) : false);

  const isTamperingEnabled = isCabinetSelected
    ? checkCabStage(currentCabinetObj, "tampering")
    : (cabinetsList.length > 0 ? cabinetsList.some(c => checkCabStage(c, "tampering")) : true);

  const isVendorRiskEnabled = isCabinetSelected
    ? checkCabStage(currentCabinetObj, "vendor_bank")
    : (cabinetsList.length > 0 ? cabinetsList.some(c => checkCabStage(c, "vendor_bank")) : false);

  function changeTab(tabId) {
    setActiveTab(tabId);
    setTableSearch("");
    setStatusFilter("");
    setDateFilter("");
    setSearchParams(params => { params.set("tab", tabId); return params; });
  }

  useEffect(() => {
    if (!loading && cabinetsList.length > 0) {
      const enabledCardIds = QUEUE_CARDS.filter(c => c.enabled).map(c => c.id);
      if (enabledCardIds.length > 0 && !enabledCardIds.includes(activeTab)) {
        changeTab(enabledCardIds[0]);
      }
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedCabinet, cabinetsList, loading, isExactDuplicateEnabled, isContentDuplicateEnabled, isTamperingEnabled, isVendorRiskEnabled, activeTab]);

  function selectCabinet(cab) {
    const val = cab ? (cab.cabinet_name || cab.name || cab.id || "") : "";
    setSelectedCabinet(val);
    setCabinetOpen(false);
    setCabinetSearch("");
    setSearchParams(params => {
      if (val) params.set("cabinet", val); else params.delete("cabinet");
      return params;
    });
  }

  const handleScanDuplicates = async () => {
    setScanning(true);
    try {
      const res = await APIbridge.runCabinetDuplicateScan(selectedCabinet);
      setScanCompleteModal({ open: true, scanned: res.scanned_documents || 0, matches: res.matches_found || 0 });
      await load(1, selectedCabinet);
    } catch (err) {
      alert("Duplicate scan failed: " + (err?.message || "Unknown error"));
    } finally {
      setScanning(false);
    }
  };

  const handleRunSingleDocScan = async (docId) => {
    setRunningDocId(docId);
    try {
      await APIbridge.runFraudDetection(docId);
      await load(page, selectedCabinet);
    } catch (err) {
      alert("Fraud scan failed: " + (err?.response?.data?.message || err?.message || "Error running scan"));
    } finally {
      setRunningDocId(null);
    }
  };

  const handleResolve = async (matchId, resolution) => {
    setResolvingId(matchId);
    try {
      await APIbridge.resolveDuplicateMatch(matchId, resolution);
      await load(page, selectedCabinet);
    } catch (err) {
      alert("Failed to update resolution: " + (err?.message || "Unknown error"));
    } finally {
      setResolvingId(null);
    }
  };

  const handleOpenFraudConfig = () => {
    if (!currentCabinetObj) return;
    const isEngineOn = Boolean(Number(currentCabinetObj.enable_fraud_detection));
    const cfg = currentCabinetObj.fraud_detection_config || {};
    let stages = Array.isArray(cfg.enabled_stages) ? [...cfg.enabled_stages] : [];
    if (stages.length === 0 && isEngineOn) {
      stages = ["exact_file_duplicate"];
    }
    setModalEngineOn(isEngineOn);
    setModalStages(stages);
    setModalScope(cfg.duplicate_scope || "cabinet");
    setModalThreshold(cfg.duplicate_threshold ?? 80);
    setShowFraudConfigModal(true);
  };

  const handleSaveFraudConfig = async () => {
    if (!currentCabinetObj?.id) return;
    setFraudConfigSaving(true);
    try {
      const payload = {
        ...currentCabinetObj,
        cabinet_name: currentCabinetObj.cabinet_name || currentCabinetObj.name,
        enable_fraud_detection: modalEngineOn ? 1 : 0,
        fraud_detection_config: {
          enabled_stages: modalStages,
          duplicate_scope: modalScope,
          duplicate_threshold: Number(modalThreshold),
          auto_run_on_extract: false,
        },
      };

      await APIbridge.updateDoc("Scanify Cabinet", currentCabinetObj.id, payload);

      const updatedCabs = await APIbridge.getCabinets();
      if (Array.isArray(updatedCabs)) {
        setFullCabinetsList(updatedCabs);
        setCabinetsList(updatedCabs);
      }

      await load(1, selectedCabinet);
      setShowFraudConfigModal(false);
    } catch (err) {
      alert("Failed to save fraud detection settings: " + (err?.message || "Unknown error"));
    } finally {
      setFraudConfigSaving(false);
    }
  };

  const handleQuickEnableEngine = async () => {
    if (!currentCabinetObj?.id) return;
    setFraudConfigSaving(true);
    try {
      const cfg = currentCabinetObj.fraud_detection_config || {};
      const stages = Array.isArray(cfg.enabled_stages) && cfg.enabled_stages.length > 0
        ? cfg.enabled_stages
        : ["exact_file_duplicate"];
      const payload = {
        ...currentCabinetObj,
        cabinet_name: currentCabinetObj.cabinet_name || currentCabinetObj.name,
        enable_fraud_detection: 1,
        fraud_detection_config: {
          ...cfg,
          enabled_stages: stages,
        },
      };
      await APIbridge.updateDoc("Scanify Cabinet", currentCabinetObj.id, payload);
      const updatedCabs = await APIbridge.getCabinets();
      if (Array.isArray(updatedCabs)) {
        setFullCabinetsList(updatedCabs);
        setCabinetsList(updatedCabs);
      }
      await load(1, selectedCabinet);
    } catch (err) {
      alert("Failed to enable fraud detection engine: " + (err?.message || "Unknown error"));
    } finally {
      setFraudConfigSaving(false);
    }
  };

  const kpi = data?.kpi || {};
  const totalPages = Math.ceil((data?.duplicate_queue_total || 0) / PAGE_SIZE);

  const totalDocsCount = kpi.total_documents ?? (currentCabinetObj?.documents_count ?? kpi.total_checked ?? 0);
  const auditedDocsCount = kpi.total_checked ?? 0;
  const pendingScanDocsCount = Math.max(0, totalDocsCount - auditedDocsCount);
  const cleanDocsCount = kpi.cleared ?? 0;
  const flaggedDocsCount = Math.max(0, auditedDocsCount - cleanDocsCount);

  // Exact binary copies (exact match type or 100% similarity score or hash match)
  const allDuplicateMatches = data?.duplicate_queue || [];
  const hashMatches = useMemo(() => {
    return allDuplicateMatches.filter(m =>
      m.match_type === "exact" ||
      m.match_type === "hash" ||
      m.match_type === "binary_hash" ||
      Number(m.similarity_score) === 100
    );
  }, [allDuplicateMatches]);

  const contentMatches = useMemo(() => {
    return allDuplicateMatches.filter(m =>
      m.match_type !== "exact" &&
      m.match_type !== "hash" &&
      m.match_type !== "binary_hash" &&
      Number(m.similarity_score) !== 100
    );
  }, [allDuplicateMatches]);

  const duplicateDocsFromRuns = useMemo(() => {
    return (data?.recent_fraud_runs || []).filter(doc => {
      const pf = safeParseJson(doc.fraud_data);
      const dc = pf?.stage_results?.duplicate_check;
      const findings = dc?.findings || [];
      const score = dc?.risk_score ?? 0;
      const hasDupFinding = (findings && findings.length > 0) || (dc?.total_matches > 0);
      const isDupRisk = dc && !dc.skipped && (dc.risk_level === "high" || dc.risk_level === "critical" || dc.risk_level === "medium" || score > 0);
      return hasDupFinding || isDupRisk;
    });
  }, [data?.recent_fraud_runs]);

  const vendorRiskDocsCount = useMemo(() => {
    return (data?.recent_fraud_runs || []).filter(doc => {
      const pf = safeParseJson(doc.fraud_data);
      const vr = pf?.stage_results?.vendor_risk;
      return vr && !vr.skipped && (vr.risk_level === "high" || vr.risk_level === "critical");
    }).length;
  }, [data?.recent_fraud_runs]);

  const tamperDocsCount = useMemo(() => {
    const listCount = (data?.recent_fraud_runs || []).filter(doc => {
      const pf = safeParseJson(doc.fraud_data);
      const ts = pf?.stage_results?.tamper_analysis;
      const findings = ts?.findings || (pf?.message ? [pf.message] : []);
      const score = ts?.tamper_score || ts?.risk_score || 0;
      const isHR = ts?.risk_level === "high" || ts?.risk_level === "critical" || doc.fraud_status === "High Risk" || doc.fraud_status === "Critical" || ts?.is_edited;
      return isHR || (findings && findings.length > 0) || score > 0;
    }).length;
    return listCount || (kpi.high_risk ?? 0);
  }, [data?.recent_fraud_runs, kpi.high_risk]);

  // Specific breakdown of flagged non-tamper documents for the Document Balance equation
  const totalDuplicateRisk = (contentMatches.length > 0 || hashMatches.length > 0 || duplicateDocsFromRuns.length > 0)
    ? Math.max(contentMatches.length + hashMatches.length, duplicateDocsFromRuns.length)
    : Math.max(0, flaggedDocsCount - tamperDocsCount);
  const exactCloneDocsCount = hashMatches.length;
  const contentDupDocsCount = contentMatches.length > 0
    ? contentMatches.length
    : (duplicateDocsFromRuns.length > 0 ? duplicateDocsFromRuns.length : Math.max(0, totalDuplicateRisk - exactCloneDocsCount));
  const pendingMatchesCount = data?.duplicate_queue_total ?? (data?.duplicate_queue?.length || (contentMatches.length + hashMatches.length));
  const confirmedDuplicatesCount = useMemo(() => {
    if (data?.duplicate_confirmed_total !== undefined) return Number(data.duplicate_confirmed_total);
    let count = 0;
    (data?.recent_fraud_runs || []).forEach(doc => {
      const pf = safeParseJson(doc.fraud_data);
      const findings = pf?.stage_results?.duplicate_check?.findings || [];
      findings.forEach(f => {
        if (f.resolution === 'confirmed_duplicate') count++;
      });
    });
    return count;
  }, [data?.recent_fraud_runs, data?.duplicate_confirmed_total]);

  const flaggedSubtext = useMemo(() => {
    if (isCabinetSelected && !isCabinetEngineOn) {
      return "Engine Inactive";
    }
    if (flaggedDocsCount === 0) {
      return "No Issues Detected";
    }
    return "Requires Review";
  }, [isCabinetSelected, isCabinetEngineOn, flaggedDocsCount]);

  const detectionFindingsList = useMemo(() => {
    const list = [];
    if (isTamperingEnabled && tamperDocsCount > 0) {
      list.push({
        key: "tamper",
        label: `Tamper: ${tamperDocsCount} files`,
        colorClass: "bg-red-50 text-red-700 border-red-200",
        count: tamperDocsCount,
      });
    }
    if (isExactDuplicateEnabled && exactCloneDocsCount > 0) {
      list.push({
        key: "exact",
        label: `Exact File Copies: ${exactCloneDocsCount} matching pairs`,
        colorClass: "bg-indigo-50 text-indigo-700 border-indigo-200",
        count: exactCloneDocsCount,
      });
    }
    if (isContentDuplicateEnabled && contentDupDocsCount > 0) {
      list.push({
        key: "content",
        label: `Content Duplicates: ${contentDupDocsCount} matching pairs`,
        colorClass: "bg-violet-50 text-violet-700 border-violet-200",
        count: contentDupDocsCount,
      });
    }
    if (isVendorRiskEnabled && vendorRiskDocsCount > 0) {
      list.push({
        key: "vendor",
        label: `Vendor Risk: ${vendorRiskDocsCount} files`,
        colorClass: "bg-amber-50 text-amber-800 border-amber-200",
        count: vendorRiskDocsCount,
      });
    }
    return list;
  }, [
    isTamperingEnabled,
    tamperDocsCount,
    isExactDuplicateEnabled,
    exactCloneDocsCount,
    isContentDuplicateEnabled,
    contentDupDocsCount,
    isVendorRiskEnabled,
    vendorRiskDocsCount,
  ]);

  const filteredCabinets = useMemo(() => {
    if (!cabinetSearch) return cabinetsList;
    const q = cabinetSearch.toLowerCase();
    return cabinetsList.filter(c => (c.cabinet_name || c.name || "").toLowerCase().includes(q));
  }, [cabinetsList, cabinetSearch]);

  const selectedCabinetLabel = useMemo(() => {
    if (!selectedCabinet) return "All Cabinets";
    const found = findCabinet(selectedCabinet, cabinetsList.length > 0 ? cabinetsList : (fullCabinetsList.length > 0 ? fullCabinetsList : appCabinets));
    return found ? (found.cabinet_name || found.name) : selectedCabinet;
  }, [selectedCabinet, cabinetsList, fullCabinetsList, appCabinets]);

  const QUEUE_CARDS = [
    {
      id: "hash_duplicate",
      label: "Exact File Duplicate (Clone)",
      description: "100% identical re-uploaded files & exact duplicate copies",
      icon: Copy,
      enabled: isExactDuplicateEnabled,
      count: hashMatches.length,
      badgeText: hashMatches.length > 0 ? "Pending" : "All Clear",
      badgeClass: hashMatches.length > 0 ? "bg-indigo-100 text-indigo-700" : "bg-emerald-100 text-emerald-700",
      activeClass: "border-indigo-500 bg-indigo-50",
      activeLabelClass: "text-indigo-700",
      iconClass: "text-indigo-600 bg-indigo-100",
    },
    {
      id: "duplicate",
      label: "Document Content Duplicate",
      description: "Matching text & invoice field values (Invoice #, Amount, Vendor)",
      icon: Files,
      enabled: isContentDuplicateEnabled,
      count: contentMatches.length > 0
        ? contentMatches.length
        : (duplicateDocsFromRuns.length > 0 ? duplicateDocsFromRuns.length : (data?.duplicate_queue_total ?? 0)),
      badgeText: (contentMatches.length > 0 || duplicateDocsFromRuns.length > 0 || (data?.duplicate_queue_total ?? 0) > 0) ? "Pending" : "All Clear",
      badgeClass: (contentMatches.length > 0 || duplicateDocsFromRuns.length > 0 || (data?.duplicate_queue_total ?? 0) > 0) ? "bg-violet-100 text-violet-700" : "bg-emerald-100 text-emerald-700",
      activeClass: "border-violet-500 bg-violet-50",
      activeLabelClass: "text-violet-700",
      iconClass: "text-violet-600 bg-violet-100",
    },
    {
      id: "tampering",
      label: "Document Integrity & Tamper",
      description: "File authenticity, font & layout modifications",
      icon: FileSearch,
      enabled: isTamperingEnabled,
      count: tamperDocsCount,
      badgeText: "Flagged",
      badgeClass: "bg-red-100 text-red-700",
      activeClass: "border-red-500 bg-red-50",
      activeLabelClass: "text-red-700",
      iconClass: "text-red-600 bg-red-100",
    },
    {
      id: "vendor_bank",
      label: "Vendor Risk & Bank Audit",
      description: "Bank account & IFSC credential mismatches",
      icon: Building2,
      enabled: isVendorRiskEnabled,
      count: vendorRiskDocsCount,
      badgeText: "Flagged",
      badgeClass: "bg-amber-100 text-amber-800",
      activeClass: "border-amber-500 bg-amber-50",
      activeLabelClass: "text-amber-800",
      iconClass: "text-amber-700 bg-amber-100",
    },
  ];

  const activeRows = useMemo(() => {
    let rows = [];
    if (activeTab === "duplicate") {
      if (contentMatches.length > 0) {
        rows = contentMatches.map(match => ({
          _type: "duplicate",
          _raw: match,
          id: match.match_id,
          doc_id: match.source_document_id,
          document_name: match.source_document_name,
          type_label: "Document",
          cabinet: match.source_cabinet_name,
          upload_date: match.created_at,
          fraud_status: match.match_type === "exact" ? "Critical" : "High Risk",
        }));
      } else if (duplicateDocsFromRuns.length > 0) {
        rows = duplicateDocsFromRuns.map(doc => ({
          _type: "duplicate",
          _raw: doc,
          id: doc.id,
          doc_id: doc.id,
          document_name: doc.document_name,
          type_label: getDocType(doc),
          cabinet: doc.cabinet_display_name || doc.cabinet_name,
          upload_date: doc.updated_at,
          fraud_status: doc.fraud_status || "High Risk",
        }));
      }
    } else if (activeTab === "hash_duplicate") {
      rows = hashMatches.map(match => ({
        _type: "hash_duplicate",
        _raw: match,
        id: match.match_id,
        doc_id: match.source_document_id,
        document_name: match.source_document_name,
        type_label: "Exact File Copy",
        cabinet: match.source_cabinet_name,
        upload_date: match.created_at,
        fraud_status: "Critical",
      }));
    } else if (activeTab === "tampering") {
      rows = (data?.recent_fraud_runs || []).filter(doc => {
        const pf = safeParseJson(doc.fraud_data);
        const ts = pf?.stage_results?.tamper_analysis;
        const findings = ts?.findings || (pf?.message ? [pf.message] : []);
        const score = ts?.tamper_score || ts?.risk_score || 0;
        const isHR = ts?.risk_level === "high" || ts?.risk_level === "critical" || doc.fraud_status === "High Risk" || doc.fraud_status === "Critical" || ts?.is_edited;
        return isHR || (findings && findings.length > 0) || score > 0;
      }).map(doc => ({
        _type: "tampering",
        _raw: doc,
        id: doc.id,
        doc_id: doc.id,
        document_name: doc.document_name,
        type_label: getDocType(doc),
        cabinet: doc.cabinet_display_name || doc.cabinet_name,
        upload_date: doc.updated_at,
        fraud_status: doc.fraud_status || "High Risk",
      }));
    } else if (activeTab === "vendor_bank") {
      rows = (data?.recent_fraud_runs || []).filter(doc => {
        const pf = safeParseJson(doc.fraud_data);
        const vr = pf?.stage_results?.vendor_risk;
        return vr && !vr.skipped && (vr.risk_level === "high" || vr.risk_level === "critical");
      }).map(doc => ({
        _type: "vendor_bank",
        _raw: doc,
        id: doc.id,
        doc_id: doc.id,
        document_name: doc.document_name,
        type_label: getDocType(doc),
        cabinet: doc.cabinet_display_name || doc.cabinet_name,
        upload_date: doc.updated_at,
        fraud_status: doc.fraud_status || "High Risk",
      }));
    }

    if (tableSearch) {
      const q = tableSearch.toLowerCase();
      rows = rows.filter(r =>
        (r.document_name || "").toLowerCase().includes(q) ||
        (r.cabinet || "").toLowerCase().includes(q) ||
        (r.type_label || "").toLowerCase().includes(q));
    }
    if (statusFilter) {
      rows = rows.filter(r => (r.fraud_status || "").toLowerCase() === statusFilter.toLowerCase());
    }
    if (dateFilter) {
      rows = rows.filter(r => {
        const d = new Date(r.upload_date);
        const f = new Date(dateFilter);
        return d.toDateString() === f.toDateString();
      });
    }
    return rows;
  }, [activeTab, contentMatches, hashMatches, data, tableSearch, statusFilter, dateFilter]);

  const handleOpenPreview = (docInfo) => {
    setPreviewDoc(docInfo);
  };

  const hasActiveFilters = Boolean(tableSearch || statusFilter || dateFilter);
  const currentStatusObj = STATUS_FILTER_OPTIONS.find(o => o.value === statusFilter) || STATUS_FILTER_OPTIONS[0];

  return (
    <div className="flex flex-col h-full overflow-y-auto bg-slate-50">
      <style>{`
        @keyframes fadeSlideDown {
          from { opacity: 0; transform: translateY(-6px); }
          to { opacity: 1; transform: translateY(0); }
        }
        .cab-dd-anim { animation: fadeSlideDown 0.15s ease-out; }
      `}</style>

      {/* Page Header */}
      <div className="bg-white border-b border-slate-200 px-6 py-4 flex flex-col md:flex-row md:items-center justify-between gap-3 flex-shrink-0">
        <div>
          <h1 className="text-xl font-black text-slate-800 flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-lg bg-violet-100 flex items-center justify-center">
              <ShieldAlert size={18} className="text-violet-600" />
            </div>
            AI Fraud &amp; Audit Suite
          </h1>
          <p className="text-xs text-slate-400 mt-0.5 pl-10">
            Centralized cabinet audit — duplicate detection, document integrity &amp; vendor risk.
          </p>
        </div>

        <div className="flex items-center gap-2.5">
          {selectedCabinet ? (
            <span className="hidden sm:inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-semibold bg-violet-50 text-violet-700 border border-violet-200 shadow-xs">
              <FolderOpen size={13} className="text-violet-600" />
              <span>Cabinet View</span>
              {isCabinetEngineOn ? (
                <span className="w-2 h-2 rounded-full bg-emerald-500" title="Engine Active" />
              ) : (
                <span className="w-2 h-2 rounded-full bg-slate-400" title="Engine Inactive" />
              )}
            </span>
          ) : (
            <span className="hidden sm:inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-semibold bg-slate-50 text-slate-700 border border-slate-200 shadow-xs">
              <Building2 size={13} className="text-slate-500" />
              <span>All Cabinets (Global View)</span>
            </span>
          )}
          {/* Searchable Cabinet Dropdown */}
          <div ref={cabinetRef} className="relative">
            <button
              onClick={() => setCabinetOpen(o => !o)}
              className="flex items-center gap-2 bg-white border border-slate-200 rounded-xl px-3.5 py-2 text-sm font-semibold text-slate-700 hover:border-violet-300 hover:bg-violet-50/40 transition-all shadow-sm min-w-[170px] justify-between"
            >
              <span className="flex items-center gap-2 truncate">
                <FolderOpen size={14} className="text-violet-500 flex-shrink-0" />
                <span className="truncate max-w-[130px]">{selectedCabinetLabel}</span>
              </span>
              <ChevronDown size={14} className={"text-slate-400 flex-shrink-0 transition-transform duration-200" + (cabinetOpen ? " rotate-180" : "")} />
            </button>

            {cabinetOpen && (
              <div className="cab-dd-anim absolute right-0 mt-1.5 w-72 bg-white border border-slate-200 rounded-2xl shadow-xl z-50 overflow-hidden">
                <div className="p-2 border-b border-slate-100">
                  <div className="flex items-center gap-2 bg-slate-50 border border-slate-200 rounded-xl px-3 py-1.5">
                    <Search size={13} className="text-slate-400 flex-shrink-0" />
                    <input
                      autoFocus
                      type="text"
                      value={cabinetSearch}
                      onChange={e => setCabinetSearch(e.target.value)}
                      placeholder="Search cabinets..."
                      className="bg-transparent text-xs text-slate-700 outline-none flex-1 placeholder-slate-400"
                    />
                    {cabinetSearch && (
                      <button onClick={() => setCabinetSearch("")}>
                        <X size={12} className="text-slate-400 hover:text-slate-600" />
                      </button>
                    )}
                  </div>
                </div>
                <div className="max-h-64 overflow-y-auto">
                  <button
                    onClick={() => selectCabinet(null)}
                    className={"w-full flex items-center gap-2.5 px-4 py-2.5 text-sm hover:bg-slate-50 transition-colors " + (!selectedCabinet ? "bg-violet-50 text-violet-700 font-semibold" : "text-slate-700")}
                  >
                    <div className={"w-6 h-6 rounded-md flex items-center justify-center flex-shrink-0 " + (!selectedCabinet ? "bg-violet-100" : "bg-slate-100")}>
                      <FolderOpen size={12} className={!selectedCabinet ? "text-violet-600" : "text-slate-500"} />
                    </div>
                    <span>All Cabinets</span>
                    {!selectedCabinet && <CheckCircle2 size={13} className="ml-auto text-violet-500" />}
                  </button>
                  {filteredCabinets.length === 0 ? (
                    <p className="text-xs text-slate-400 text-center py-4">No cabinets found</p>
                  ) : filteredCabinets.map(cab => {
                    const val = cab.cabinet_name || cab.name || cab.id || "";
                    const label = cab.cabinet_name || cab.name;
                    const isAct = Boolean(
                      selectedCabinet &&
                      (String(selectedCabinet).toLowerCase() === String(cab.name || "").toLowerCase() ||
                        String(selectedCabinet).toLowerCase() === String(cab.cabinet_name || "").toLowerCase() ||
                        String(selectedCabinet) === String(cab.id))
                    );
                    return (
                      <button
                        key={cab.id || val}
                        onClick={() => selectCabinet(cab)}
                        className={"w-full flex items-center gap-2.5 px-4 py-2.5 text-sm hover:bg-slate-50 transition-colors " + (isAct ? "bg-violet-50 text-violet-700 font-semibold" : "text-slate-700")}
                      >
                        <div className={"w-6 h-6 rounded-md flex items-center justify-center flex-shrink-0 " + (isAct ? "bg-violet-100" : "bg-slate-100")}>
                          <FolderOpen size={12} className={isAct ? "text-violet-600" : "text-slate-500"} />
                        </div>
                        <span className="truncate">{label}</span>
                        {isAct && <CheckCircle2 size={13} className="ml-auto text-violet-500 flex-shrink-0" />}
                      </button>
                    );
                  })}
                </div>
              </div>
            )}
          </div>

          <button
            onClick={() => load(1, selectedCabinet)}
            disabled={loading}
            className="flex items-center gap-2 px-4 py-2 bg-violet-600 text-white rounded-xl text-xs font-bold uppercase tracking-wider hover:bg-violet-700 transition-all shadow-md disabled:opacity-60"
          >
            <RefreshCw size={13} className={loading ? "animate-spin" : ""} />
            Refresh
          </button>
        </div>
      </div>

      <div className="p-5 space-y-5 max-w-[1400px] mx-auto w-full">

        {/* Top 5 Summary Cards */}
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3">
          {[
            {
              id: "overall",
              label: selectedCabinet ? "Cabinet Documents" : "Overall Documents",
              value: totalDocsCount,
              subtext: `${auditedDocsCount} Audited • ${pendingScanDocsCount} Pending`,
              icon: Files,
              iconBg: "bg-sky-50 text-sky-600 border border-sky-100",
              iconColor: "text-sky-600",
              valueColor: "text-slate-900",
              border: "border-slate-200 hover:border-sky-300",
            },
            {
              id: "audited",
              label: "Documents Audited",
              value: auditedDocsCount,
              subtext: `${flaggedDocsCount} Flagged • ${cleanDocsCount} Clean`,
              icon: ShieldCheck,
              iconBg: "bg-indigo-50 text-indigo-600 border border-indigo-100",
              iconColor: "text-indigo-600",
              valueColor: "text-indigo-900",
              border: "border-slate-200 hover:border-indigo-300",
            },
            {
              id: "pending_audit",
              label: "Pending Document Audit",
              value: pendingScanDocsCount,
              subtext: pendingScanDocsCount > 0 ? "Awaiting Audit Scan" : "All Documents Audited",
              icon: Clock,
              iconBg: "bg-slate-100 text-slate-600 border border-slate-200",
              iconColor: "text-slate-600",
              valueColor: "text-slate-800",
              border: "border-slate-200 hover:border-slate-400",
            },
            {
              id: "flagged",
              label: "Flagged Issues",
              value: flaggedDocsCount,
              subtext: flaggedSubtext,
              icon: AlertTriangle,
              iconBg: "bg-amber-50 text-amber-600 border border-amber-100",
              iconColor: "text-amber-600",
              valueColor: "text-amber-700",
              border: "border-slate-200 hover:border-amber-300",
            },
            {
              id: "clean",
              label: "Clean Documents",
              value: cleanDocsCount,
              subtext: "100% Passed All Checks",
              icon: CheckCircle2,
              iconBg: "bg-emerald-50 text-emerald-600 border border-emerald-100",
              iconColor: "text-emerald-600",
              valueColor: "text-emerald-700",
              border: "border-slate-200 hover:border-emerald-300",
            },
          ].map(card => {
            const Icon = card.icon;
            return (
              <div
                key={card.id || card.label}
                className={"bg-white border rounded-xl p-3.5 flex flex-col justify-between shadow-xs hover:shadow-md transition-all relative group " + card.border}
              >
                {/* Header row: Label + Category Icon */}
                <div className="flex items-start justify-between gap-2 mb-2">
                  <span className="text-[11px] font-bold uppercase tracking-wider text-slate-500 leading-tight">
                    {card.label}
                  </span>
                  <div className={"w-7 h-7 rounded-lg flex items-center justify-center flex-shrink-0 " + card.iconBg}>
                    <Icon size={14} className={card.iconColor} />
                  </div>
                </div>

                {/* Metric value & optional badge */}
                <div>
                  <div className="flex items-baseline gap-2 flex-wrap">
                    <p className={"text-2xl font-black leading-none tracking-tight " + card.valueColor}>
                      {loading ? "—" : card.value}
                    </p>
                    {card.badge && (
                      <span className={"text-[10px] font-bold px-2 py-0.5 rounded-full " + card.badgeClass}>
                        {card.badge}
                      </span>
                    )}
                  </div>
                  {card.subtext && (
                    <p className="text-[11px] text-slate-600 mt-1.5 font-medium leading-snug">
                      {card.subtext}
                    </p>
                  )}
                </div>
              </div>
            );
          })}
        </div>

        {/* Fraud Detection Findings Bar */}
        <div className="bg-white border border-slate-200 rounded-xl px-4 py-3 flex flex-col md:flex-row md:items-center justify-between gap-3 shadow-xs">
          <div className="flex items-center gap-2.5 flex-wrap text-xs">
            <span className="font-bold text-slate-800 flex-shrink-0">
              Fraud Detection Findings:
            </span>

            {!isCabinetEngineOn ? (
              <span className="px-2.5 py-1 rounded-md bg-slate-100 text-slate-500 font-semibold border border-slate-200">
                Engine Paused (0 Active Checks)
              </span>
            ) : detectionFindingsList.length > 0 ? (
              detectionFindingsList.map(item => (
                <span
                  key={item.key}
                  className={`px-2.5 py-1 rounded-md font-semibold border shadow-2xs ${item.colorClass}`}
                >
                  {item.label}
                </span>
              ))
            ) : (
              <span className="px-2.5 py-1 rounded-md bg-emerald-50 text-emerald-700 font-semibold border border-emerald-200">
                0 Issues Detected (All Cleared)
              </span>
            )}

            <span className="text-[11px] text-slate-500 italic ml-1">
              (A document may have multiple detection findings)
            </span>
          </div>

          {isCabinetSelected && currentCabinetObj?.id && (
            <button
              type="button"
              onClick={handleOpenFraudConfig}
              className="flex items-center gap-1.5 px-3 py-1.5 bg-slate-100 hover:bg-violet-50 hover:text-violet-700 text-slate-700 rounded-lg text-xs font-bold transition-all border border-slate-200 hover:border-violet-300 flex-shrink-0 self-start md:self-auto"
            >
              <SlidersHorizontal size={12} />
              <span>Configure Settings</span>
            </button>
          )}
        </div>

        {/* Dynamic Clickable Audit Queue Cards or Inactive Engine Banner */}
        {isCabinetSelected && !isCabinetEngineOn ? (
          <div className="rounded-2xl border border-amber-200 bg-amber-50/80 p-5 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 shadow-xs">
            <div className="flex items-start gap-3.5">
              <div className="w-10 h-10 rounded-xl bg-amber-100 flex items-center justify-center flex-shrink-0 text-amber-700">
                <AlertTriangle size={20} />
              </div>
              <div>
                <div className="flex items-center gap-2 flex-wrap">
                  <h3 className="text-sm font-black text-slate-800">
                    Fraud Detection Engine Disabled for {selectedCabinetLabel}
                  </h3>
                  <span className="px-2 py-0.5 rounded-full text-[9px] font-black uppercase tracking-wider bg-slate-200 text-slate-700">
                    Engine Inactive
                  </span>
                </div>
                <p className="text-xs text-slate-600 mt-1 max-w-2xl">
                  Automated duplicate detection, tamper integrity, and vendor credential scans are currently turned off for this cabinet.
                </p>
              </div>
            </div>
            {currentCabinetObj?.id && (
              <div className="flex items-center gap-2 flex-wrap flex-shrink-0">
                <button
                  type="button"
                  onClick={handleQuickEnableEngine}
                  disabled={fraudConfigSaving}
                  className="px-3.5 py-2 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl text-xs font-bold uppercase tracking-wider transition-all shadow-xs flex items-center gap-2 flex-shrink-0 disabled:opacity-60"
                >
                  <ShieldCheck size={13} />
                  <span>Enable Engine</span>
                </button>
                <button
                  type="button"
                  onClick={handleOpenFraudConfig}
                  className="px-3.5 py-2 bg-violet-600 hover:bg-violet-700 text-white rounded-xl text-xs font-bold uppercase tracking-wider transition-all shadow-xs flex items-center gap-2 flex-shrink-0"
                >
                  <SlidersHorizontal size={13} />
                  <span>Configure Settings</span>
                </button>
              </div>
            )}
          </div>
        ) : (
          <div className={"grid gap-3 " + (
            QUEUE_CARDS.filter(c => c.enabled).length === 1 ? "grid-cols-1 max-w-md" :
              QUEUE_CARDS.filter(c => c.enabled).length === 2 ? "grid-cols-1 sm:grid-cols-2 max-w-2xl" :
                QUEUE_CARDS.filter(c => c.enabled).length === 3 ? "grid-cols-1 sm:grid-cols-3" :
                  "grid-cols-1 sm:grid-cols-2 lg:grid-cols-4"
          )}>
            {QUEUE_CARDS.filter(c => c.enabled).map(card => {
              const Icon = card.icon;
              const isActive = activeTab === card.id;
              return (
                <button
                  key={card.id}
                  onClick={() => changeTab(card.id)}
                  className={"text-left border-2 rounded-xl p-4 transition-all hover:shadow-md " + (isActive ? card.activeClass + " shadow-md" : "border-slate-200 bg-white hover:border-slate-300")}
                >
                  <div className="flex items-center justify-between mb-2">
                    <div className={"w-9 h-9 rounded-lg flex items-center justify-center flex-shrink-0 " + card.iconClass}>
                      <Icon size={18} />
                    </div>
                    {card.count > 0 ? (
                      <span className={"text-[10px] font-black uppercase tracking-wider px-2.5 py-0.5 rounded-full " + card.badgeClass}>
                        {card.count} {card.badgeText}
                      </span>
                    ) : !loading ? (
                      <span className="text-[10px] font-bold text-slate-400 bg-slate-100 px-2.5 py-0.5 rounded-full">All Clear</span>
                    ) : null}
                  </div>
                  <p className={"text-sm font-black " + (isActive ? card.activeLabelClass : "text-slate-700")}>{card.label}</p>
                  <p className="text-[11px] text-slate-400 mt-0.5 line-clamp-2">{card.description}</p>
                </button>
              );
            })}
          </div>
        )}

        {/* Active Queue Table Panel */}
        <div className="bg-white border border-slate-200 rounded-xl shadow-sm overflow-hidden">
          {/* Panel header */}
          <div className="px-5 py-3.5 border-b border-slate-100 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              {QUEUE_CARDS.map(c => activeTab === c.id ? (
                <div key={c.id} className="flex items-center gap-2">
                  <c.icon size={16} className={c.activeLabelClass} />
                  <h3 className={"text-sm font-black uppercase tracking-wider " + c.activeLabelClass}>{c.label}</h3>
                </div>
              ) : null)}
            </div>
            {(activeTab === "duplicate" || activeTab === "hash_duplicate") && (
              <button
                onClick={handleScanDuplicates}
                disabled={scanning}
                className="flex items-center gap-2 px-3.5 py-1.5 bg-violet-600 hover:bg-violet-700 text-white rounded-lg text-xs font-bold uppercase tracking-wider transition-all shadow-sm disabled:opacity-60"
              >
                <RefreshCw size={12} className={scanning ? "animate-spin" : ""} />
                {scanning ? "Scanning..." : activeTab === "hash_duplicate" ? "Run Exact File Scan" : "Run Duplicate Scan"}
              </button>
            )}
          </div>

          {/* Table search & quick filters */}
          <div className="px-5 py-3.5 border-b border-slate-100 bg-slate-50/60 flex flex-col sm:flex-row gap-3 items-stretch sm:items-center">
            {/* Expanded Search Bar */}
            <div className="flex items-center gap-2.5 bg-white border border-slate-200 rounded-xl px-4 py-2.5 flex-1 min-w-0 shadow-sm focus-within:border-violet-500 focus-within:ring-2 focus-within:ring-violet-500/15 transition-all">
              <Search size={16} className="text-slate-400 flex-shrink-0" />
              <input
                type="text"
                value={tableSearch}
                onChange={e => setTableSearch(e.target.value)}
                placeholder="Search documents, cabinets..."
                className="bg-transparent text-sm text-slate-700 outline-none flex-1 placeholder:text-slate-400 font-medium"
              />
              {tableSearch && (
                <button onClick={() => setTableSearch("")} className="p-0.5 hover:bg-slate-100 rounded text-slate-400 hover:text-slate-600 transition-colors">
                  <X size={14} />
                </button>
              )}
            </div>

            {/* Custom Modern Status Dropdown */}
            <div ref={statusDropdownRef} className="relative">
              <button
                type="button"
                onClick={() => setStatusDropdownOpen(o => !o)}
                className="flex items-center gap-2.5 bg-white border border-slate-200 rounded-xl px-3.5 py-2.5 text-sm font-semibold text-slate-700 hover:border-violet-300 hover:bg-violet-50/30 transition-all shadow-sm focus:outline-none min-w-[155px] justify-between"
              >
                <span className="flex items-center gap-2 min-w-0">
                  <SlidersHorizontal size={14} className="text-slate-400 flex-shrink-0" />
                  <span className="flex items-center gap-1.5 truncate">
                    {currentStatusObj.value && (
                      <span className={"w-2 h-2 rounded-full flex-shrink-0 " + currentStatusObj.dot} />
                    )}
                    <span className="text-slate-700 font-medium truncate">{currentStatusObj.label}</span>
                  </span>
                </span>
                <ChevronDown
                  size={14}
                  className={"text-slate-400 flex-shrink-0 transition-transform duration-200" + (statusDropdownOpen ? " rotate-180 text-violet-600" : "")}
                />
              </button>

              {statusDropdownOpen && (
                <div className="cab-dd-anim absolute left-0 sm:left-auto sm:right-0 mt-1.5 w-48 bg-white border border-slate-200 rounded-2xl shadow-xl z-50 p-1.5 overflow-hidden">
                  {STATUS_FILTER_OPTIONS.map(opt => {
                    const isSelected = statusFilter === opt.value;
                    return (
                      <button
                        key={opt.value}
                        type="button"
                        onClick={() => {
                          setStatusFilter(opt.value);
                          setStatusDropdownOpen(false);
                        }}
                        className={"w-full flex items-center justify-between px-3 py-2 text-xs font-semibold rounded-xl transition-colors " +
                          (isSelected
                            ? "bg-violet-50 text-violet-700 font-bold"
                            : "text-slate-700 hover:bg-slate-50")
                        }
                      >
                        <span className="flex items-center gap-2">
                          <span className={"w-2 h-2 rounded-full " + opt.dot} />
                          <span>{opt.label}</span>
                        </span>
                        {isSelected && <Check size={13} className="text-violet-600" />}
                      </button>
                    );
                  })}
                </div>
              )}
            </div>

            {/* Date Filter (Capital DD-MM-YYYY) */}
            <div className="flex items-center gap-2 bg-white border border-slate-200 rounded-xl px-3.5 py-2.5 shadow-sm focus-within:border-violet-500 focus-within:ring-2 focus-within:ring-violet-500/15 transition-all">
              <Clock size={15} className="text-slate-400 flex-shrink-0" />
              <input
                type="date"
                value={dateFilter}
                onChange={e => setDateFilter(e.target.value)}
                className="bg-transparent text-sm font-medium text-slate-700 outline-none cursor-pointer uppercase tracking-wider [&::-webkit-datetime-edit]:uppercase [&::-webkit-datetime-edit-fields-wrapper]:uppercase [&::-webkit-datetime-edit-text]:uppercase [&::-webkit-datetime-edit-month-field]:uppercase [&::-webkit-datetime-edit-day-field]:uppercase [&::-webkit-datetime-edit-year-field]:uppercase"
                style={{ textTransform: 'uppercase' }}
              />
              {dateFilter && (
                <button onClick={() => setDateFilter("")} className="p-0.5 hover:bg-slate-100 rounded text-slate-400 hover:text-slate-600 transition-colors">
                  <X size={14} />
                </button>
              )}
            </div>

            {hasActiveFilters && (
              <button
                onClick={() => { setTableSearch(""); setStatusFilter(""); setDateFilter(""); }}
                className="text-[11px] font-bold text-violet-600 hover:text-violet-800 px-2 py-1 rounded hover:bg-violet-50 transition-colors whitespace-nowrap"
              >
                Clear Filters
              </button>
            )}

            {!loading && (
              <span className="text-[11px] text-slate-400 font-medium whitespace-nowrap">
                {activeRows.length} result{activeRows.length !== 1 ? "s" : ""}
              </span>
            )}
          </div>

          {/* Full-width Table */}
          {loading ? (
            <div className="p-12 text-center">
              <RefreshCw size={24} className="animate-spin text-slate-300 mx-auto mb-2" />
              <p className="text-sm text-slate-400">Loading audit data...</p>
            </div>
          ) : activeRows.length === 0 ? (
            <div className="p-12 text-center space-y-3">
              <ShieldCheck size={36} className="text-emerald-400 mx-auto" />
              <p className="text-sm font-bold text-slate-700">
                {hasActiveFilters ? "No results match your filters"
                  : activeTab === "duplicate" ? "No pending duplicate document alerts"
                    : activeTab === "hash_duplicate" ? "All document files verified unique"
                      : activeTab === "tampering" ? "No tampered or flagged documents found"
                        : "No bank credential mismatches found"}
              </p>
              {!hasActiveFilters && (activeTab === "duplicate" || activeTab === "hash_duplicate") && (
                <>
                  <p className="text-xs text-slate-400 max-w-md mx-auto">
                    {activeTab === "hash_duplicate"
                      ? "Every uploaded file has a verified unique binary fingerprint. No identical duplicate copies or clone documents found."
                      : "Run a scan across cabinet documents to detect duplicate document numbers, matching fields, and content overlaps."}
                  </p>
                  <button
                    onClick={handleScanDuplicates}
                    disabled={scanning}
                    className="inline-flex items-center gap-2 px-4 py-2 bg-violet-600 hover:bg-violet-700 text-white rounded-xl text-xs font-bold uppercase tracking-wider transition-all shadow-md disabled:opacity-60"
                  >
                    <RefreshCw size={13} className={scanning ? "animate-spin" : ""} />
                    {scanning ? "Scanning..." : activeTab === "hash_duplicate" ? "Run Exact File Scan" : "Run Duplicate Scan"}
                  </button>
                </>
              )}
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="bg-slate-50 border-b border-slate-100">
                    <th className="px-5 py-3 text-left text-[10px] font-black uppercase tracking-wider text-slate-500">Document Name</th>
                    <th className="px-4 py-3 text-left text-[10px] font-black uppercase tracking-wider text-slate-500">Type</th>
                    <th className="px-4 py-3 text-left text-[10px] font-black uppercase tracking-wider text-slate-500">Cabinet</th>
                    <th className="px-4 py-3 text-left text-[10px] font-black uppercase tracking-wider text-slate-500">Upload Date</th>
                    <th className="px-4 py-3 text-left text-[10px] font-black uppercase tracking-wider text-slate-500">Audit Status</th>
                    <th className="px-5 py-3 text-right text-[10px] font-black uppercase tracking-wider text-slate-500">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-50">
                  {activeRows.map(row => (
                    <TableRow
                      key={row._type + "-" + row.id}
                      row={row}
                      activeTab={activeTab}
                      resolvingId={resolvingId}
                      runningDocId={runningDocId}
                      handleResolve={handleResolve}
                      handleRunSingleDocScan={handleRunSingleDocScan}
                      onPreview={handleOpenPreview}
                    />
                  ))}
                </tbody>
              </table>

              {(activeTab === "duplicate" || activeTab === "hash_duplicate") && totalPages > 1 && (
                <div className="flex items-center justify-center gap-3 px-5 py-3 border-t border-slate-100">
                  <button
                    onClick={() => load(Math.max(1, page - 1), selectedCabinet)}
                    disabled={page === 1}
                    className="px-3 py-1.5 rounded-lg bg-slate-100 text-slate-600 text-xs font-bold disabled:opacity-40 hover:bg-slate-200 transition-colors"
                  >
                    Previous
                  </button>
                  <span className="text-xs text-slate-500 font-medium">Page {page} of {totalPages}</span>
                  <button
                    onClick={() => load(Math.min(totalPages, page + 1), selectedCabinet)}
                    disabled={page === totalPages}
                    className="px-3 py-1.5 rounded-lg bg-slate-100 text-slate-600 text-xs font-bold disabled:opacity-40 hover:bg-slate-200 transition-colors"
                  >
                    Next
                  </button>
                </div>
              )}
            </div>
          )}
        </div>
      </div>

      {/* Duplicate Scan Finished Modal */}
      <DuplicateScanCompleteModal
        open={scanCompleteModal.open}
        scanned={scanCompleteModal.scanned}
        matches={scanCompleteModal.matches}
        onClose={() => setScanCompleteModal(prev => ({ ...prev, open: false }))}
        onViewDuplicates={() => changeTab("duplicate")}
      />

      {/* Modern Enterprise Document Preview Modal */}
      {previewDoc && createPortal(
        <div
          className="fixed inset-0 z-[120] flex items-center justify-center p-4 md:p-8"
          style={{ background: "rgba(15, 23, 42, 0.75)", backdropFilter: "blur(10px)" }}
        >
          <div className="w-full max-w-5xl h-full max-h-[86vh] rounded-2xl overflow-hidden flex flex-col shadow-2xl bg-white border border-slate-100 animate-in fade-in zoom-in-95 duration-200">
            {/* Header */}
            <div className="px-6 py-4 flex items-center justify-between flex-shrink-0 border-b border-slate-100 bg-slate-50">
              <div className="flex items-center gap-3 min-w-0">
                <div className="w-10 h-10 rounded-xl flex items-center justify-center bg-violet-100 text-violet-600 flex-shrink-0 border border-violet-200">
                  <FileText size={20} />
                </div>
                <div className="min-w-0">
                  <h3 className="text-base font-black text-slate-800 leading-tight truncate max-w-[420px]">
                    {previewDoc.document_name}
                  </h3>
                  <p className="text-[10px] font-black uppercase tracking-widest mt-0.5 text-slate-500">
                    Document Preview &bull; {previewDoc.cabinet || "Audit Suite"}
                  </p>
                </div>
              </div>
              <div className="flex items-center gap-2">
                {previewDoc.id && (
                  <Link
                    to={"/documents/" + previewDoc.id}
                    className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-slate-200 text-slate-600 hover:text-violet-700 hover:bg-violet-50 text-xs font-bold transition-all"
                    title="Open Full Document Review"
                  >
                    <ExternalLink size={14} />
                    <span>Open Details</span>
                  </Link>
                )}
                {previewDoc.file_url && (
                  <a
                    href={previewDoc.file_url}
                    download={previewDoc.document_name}
                    target="_blank"
                    rel="noreferrer"
                    className="p-2 rounded-xl border border-slate-200 text-slate-500 hover:text-slate-800 hover:bg-slate-100 transition-all"
                    title="Download"
                  >
                    <Download size={16} />
                  </a>
                )}
                <button
                  onClick={() => setPreviewDoc(null)}
                  className="p-2 rounded-xl text-slate-400 hover:text-rose-600 hover:bg-rose-50 transition-all"
                  title="Close Preview"
                >
                  <X size={18} />
                </button>
              </div>
            </div>

            {/* Preview Canvas */}
            <div className="flex-1 min-h-0 p-5 overflow-auto bg-slate-100/60">
              <DocumentPreview
                fileUrl={previewDoc.file_url || (previewDoc.id ? `/api/documents/${previewDoc.id}/download?inline=true` : null)}
                title={previewDoc.document_name}
                ext={(previewDoc.document_name?.split(".").pop() || previewDoc.file_type || "pdf").toLowerCase()}
                className="h-full shadow-inner rounded-2xl"
              />
            </div>
          </div>
        </div>,
        document.body
      )}

      {/* Cabinet Fraud Detection Settings Quick Modal */}
      {showFraudConfigModal && createPortal(
        <div
          className="fixed inset-0 z-[110] flex items-center justify-center p-4"
          style={{ background: "rgba(15, 23, 42, 0.7)", backdropFilter: "blur(6px)" }}
        >
          <div className="bg-white rounded-2xl shadow-2xl border border-slate-200 max-w-xl w-full max-h-[90vh] overflow-hidden flex flex-col animate-in fade-in zoom-in-95 duration-200">
            {/* Modal Header */}
            <div className="flex items-center justify-between p-5 border-b border-slate-100 bg-slate-50/70">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-xl bg-violet-100 flex items-center justify-center text-violet-700 flex-shrink-0 border border-violet-200">
                  <SlidersHorizontal size={18} />
                </div>
                <div>
                  <h3 className="text-base font-black text-slate-800">
                    Fraud Detection Settings
                  </h3>
                  <p className="text-xs text-slate-500 font-medium">
                    Cabinet: <span className="font-bold text-slate-700">{selectedCabinetLabel}</span>
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setShowFraudConfigModal(false)}
                className="p-1.5 rounded-lg text-slate-400 hover:text-slate-600 hover:bg-slate-100 transition-colors"
              >
                <X size={18} />
              </button>
            </div>

            {/* Modal Scrollable Body */}
            <div className="p-5 overflow-y-auto space-y-4">
              {/* Master Engine Toggle */}
              <div className="flex items-center justify-between p-4 rounded-xl border border-slate-200 bg-slate-50/70">
                <div>
                  <div className="flex items-center gap-2">
                    <h4 className="text-xs font-black uppercase tracking-wider text-slate-800">
                      Enable AI Fraud Detection Engine
                    </h4>
                    <span className={`px-2 py-0.5 rounded-full text-[9px] font-black uppercase tracking-wider ${
                      modalEngineOn ? "bg-emerald-100 text-emerald-800" : "bg-slate-200 text-slate-700"
                    }`}>
                      {modalEngineOn ? "Engine Active" : "Engine Inactive"}
                    </span>
                  </div>
                  <p className="text-[11px] text-slate-500 mt-0.5">
                    Comprehensive security pipeline including Duplicate Detection, Tamper Analysis, and Vendor Risk Audit.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setModalEngineOn(!modalEngineOn)}
                  className={`relative inline-flex h-6 w-11 flex-shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors duration-200 ease-in-out focus:outline-hidden ${
                    modalEngineOn ? "bg-violet-600" : "bg-slate-300"
                  }`}
                >
                  <span
                    className={`pointer-events-none inline-block h-5 w-5 transform rounded-full bg-white shadow-sm ring-0 transition duration-200 ease-in-out ${
                      modalEngineOn ? "translate-x-5" : "translate-x-0"
                    }`}
                  />
                </button>
              </div>

              {/* Active Detection Stages */}
              <div className={`space-y-3 transition-opacity ${!modalEngineOn ? "opacity-50 pointer-events-none" : ""}`}>
                <h5 className="text-[11px] font-black uppercase tracking-wider text-slate-600">
                  Active Detection Stages
                </h5>

                {/* Stage 1: Exact File Duplicate */}
                <label className="flex items-start gap-3 p-3.5 rounded-xl border border-slate-200 bg-white hover:border-indigo-300 cursor-pointer transition-all">
                  <input
                    type="checkbox"
                    checked={modalStages.includes("exact_file_duplicate")}
                    onChange={(e) => {
                      if (e.target.checked) setModalStages([...modalStages, "exact_file_duplicate"]);
                      else setModalStages(modalStages.filter(s => s !== "exact_file_duplicate"));
                    }}
                    className="mt-0.5 w-4 h-4 rounded text-indigo-600 focus:ring-indigo-500 accent-indigo-600"
                  />
                  <div className="flex-1">
                    <div className="flex items-center gap-2">
                      <span className="text-xs font-bold text-slate-800">Exact File Duplicate (Clone)</span>
                      <span className="px-2 py-0.5 rounded-full text-[9px] font-bold bg-indigo-50 text-indigo-700 border border-indigo-200">Stage 1</span>
                    </div>
                    <p className="text-[11px] text-slate-500 mt-0.5">
                      100% binary identical re-uploaded files & exact duplicate copies.
                    </p>
                  </div>
                </label>

                {/* Stage 2: Document Content Duplicate */}
                <div className="p-3.5 rounded-xl border border-slate-200 bg-white hover:border-violet-300 transition-all space-y-3">
                  <label className="flex items-start gap-3 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={modalStages.includes("content_duplicate") || modalStages.includes("duplicate_check")}
                      onChange={(e) => {
                        const isChecked = e.target.checked;
                        let next = modalStages.filter(s => s !== "content_duplicate" && s !== "duplicate_check");
                        if (isChecked) next.push("content_duplicate");
                        setModalStages(next);
                      }}
                      className="mt-0.5 w-4 h-4 rounded text-violet-600 focus:ring-violet-500 accent-violet-600"
                    />
                    <div className="flex-1">
                      <div className="flex items-center gap-2">
                        <span className="text-xs font-bold text-slate-800">Document Content Duplicate</span>
                        <span className="px-2 py-0.5 rounded-full text-[9px] font-bold bg-violet-50 text-violet-700 border border-violet-200">Stage 2</span>
                      </div>
                      <p className="text-[11px] text-slate-500 mt-0.5">
                        Matching text & invoice field values (Invoice #, Amount, Vendor).
                      </p>
                    </div>
                  </label>

                  {(modalStages.includes("content_duplicate") || modalStages.includes("duplicate_check")) && (
                    <div className="pl-7 pt-2 border-t border-slate-100 grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <div>
                        <label className="block text-[10px] font-bold uppercase tracking-wider text-slate-600 mb-1">
                          Check Scope
                        </label>
                        <select
                          value={modalScope}
                          onChange={(e) => setModalScope(e.target.value)}
                          className="w-full text-xs rounded-lg border border-slate-300 p-2 bg-white outline-hidden focus:border-violet-500"
                        >
                          <option value="cabinet">This Cabinet Only</option>
                          <option value="org">Entire Organization</option>
                        </select>
                      </div>
                      <div>
                        <label className="block text-[10px] font-bold uppercase tracking-wider text-slate-600 mb-1">
                          Similarity Threshold (%)
                        </label>
                        <input
                          type="number"
                          min="50"
                          max="100"
                          value={modalThreshold}
                          onChange={(e) => setModalThreshold(Number(e.target.value))}
                          className="w-full text-xs rounded-lg border border-slate-300 p-2 bg-white outline-hidden focus:border-violet-500"
                        />
                      </div>
                    </div>
                  )}
                </div>

                {/* Stage 3: Tamper & Edit Detection */}
                <label className="flex items-start gap-3 p-3.5 rounded-xl border border-slate-200 bg-white hover:border-red-300 cursor-pointer transition-all">
                  <input
                    type="checkbox"
                    checked={modalStages.includes("tamper_analysis")}
                    onChange={(e) => {
                      if (e.target.checked) setModalStages([...modalStages, "tamper_analysis"]);
                      else setModalStages(modalStages.filter(s => s !== "tamper_analysis"));
                    }}
                    className="mt-0.5 w-4 h-4 rounded text-red-600 focus:ring-red-500 accent-red-600"
                  />
                  <div className="flex-1">
                    <div className="flex items-center gap-2">
                      <span className="text-xs font-bold text-slate-800">Document Integrity & Tamper</span>
                      <span className="px-2 py-0.5 rounded-full text-[9px] font-bold bg-red-50 text-red-700 border border-red-200">Stage 3</span>
                    </div>
                    <p className="text-[11px] text-slate-500 mt-0.5">
                      Detect Photoshop / PDF24 modifications, font & layout modifications.
                    </p>
                  </div>
                </label>

                {/* Stage 4: Vendor Risk & Bank Details */}
                <label className="flex items-start gap-3 p-3.5 rounded-xl border border-slate-200 bg-white hover:border-amber-300 cursor-pointer transition-all">
                  <input
                    type="checkbox"
                    checked={modalStages.includes("vendor_risk")}
                    onChange={(e) => {
                      if (e.target.checked) setModalStages([...modalStages, "vendor_risk"]);
                      else setModalStages(modalStages.filter(s => s !== "vendor_risk"));
                    }}
                    className="mt-0.5 w-4 h-4 rounded text-amber-600 focus:ring-amber-500 accent-amber-600"
                  />
                  <div className="flex-1">
                    <div className="flex items-center gap-2">
                      <span className="text-xs font-bold text-slate-800">Vendor Risk & Bank Audit</span>
                      <span className="px-2 py-0.5 rounded-full text-[9px] font-bold bg-amber-50 text-amber-800 border border-amber-200">Stage 4</span>
                    </div>
                    <p className="text-[11px] text-slate-500 mt-0.5">
                      Detect bank account & IFSC credential mismatches relative to baseline.
                    </p>
                  </div>
                </label>
              </div>
            </div>

            {/* Modal Footer */}
            <div className="flex items-center justify-end gap-2.5 p-4 border-t border-slate-100 bg-slate-50 rounded-b-2xl">
              <button
                type="button"
                onClick={() => setShowFraudConfigModal(false)}
                disabled={fraudConfigSaving}
                className="px-4 py-2 text-xs font-bold uppercase tracking-wider text-slate-600 hover:text-slate-800 hover:bg-slate-200/60 rounded-xl transition-all"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleSaveFraudConfig}
                disabled={fraudConfigSaving}
                className="px-5 py-2 bg-violet-600 hover:bg-violet-700 text-white text-xs font-bold uppercase tracking-wider rounded-xl transition-all shadow-md flex items-center gap-2 disabled:opacity-60"
              >
                {fraudConfigSaving ? <RefreshCw size={13} className="animate-spin" /> : <Check size={13} />}
                <span>{fraudConfigSaving ? "Saving..." : "Save Settings"}</span>
              </button>
            </div>
          </div>
        </div>,
        document.body
      )}
    </div>
  );
}

function TableRow({ row, activeTab, resolvingId, runningDocId, handleResolve, handleRunSingleDocScan, onPreview }) {
  const statusClass = AUDIT_STATUS_COLORS[row.fraud_status] || AUDIT_STATUS_COLORS["Not Run"];
  const [expanded, setExpanded] = useState(false);

  let detailBlock = null;

  if (activeTab === "duplicate" || activeTab === "hash_duplicate") {
    const match = row._raw;
    const isHashTab = activeTab === "hash_duplicate";
    const matchTypeMeta = MATCH_TYPE_LABELS[match.match_type] || {
      label: isHashTab ? "Exact File Duplicate (100% Match)" : (match.match_type || "Content Duplicate"),
      color: isHashTab ? "bg-indigo-50 text-indigo-700 border-indigo-200" : "bg-slate-100 text-slate-700"
    };
    const matchFields = safeParseJson(match.match_fields, {});

    detailBlock = (
      <td colSpan={6} className="px-5 pb-4">
        <div className="bg-slate-50 rounded-xl border border-slate-100 p-4 space-y-3">
          <div className="flex items-center gap-2 flex-wrap">
            <span className={"text-[10px] font-black uppercase tracking-wider px-2.5 py-0.5 rounded-full " + matchTypeMeta.color}>
              {matchTypeMeta.label}
            </span>
            <span className="text-[10px] font-bold text-slate-600 bg-white px-2.5 py-0.5 rounded-full border border-slate-200">
              {match.similarity_score}% similarity score
            </span>
            {isHashTab && (
              <span className="text-[10px] font-bold text-indigo-700 bg-indigo-50 px-2.5 py-0.5 rounded-full border border-indigo-200">
                100% Identical File Upload
              </span>
            )}
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs">
            {/* Source Document Card */}
            <div className="space-y-1.5 bg-white rounded-xl border border-slate-200 p-3.5 shadow-sm">
              <div className="flex items-center justify-between">
                <span className="text-[9px] text-slate-400 font-black uppercase tracking-wider">Source Document</span>
                <button
                  type="button"
                  onClick={() => onPreview({ id: match.source_document_id, document_name: match.source_document_name, cabinet: match.source_cabinet_name })}
                  className="inline-flex items-center gap-1 text-[10px] font-bold text-violet-600 hover:text-violet-800 hover:underline"
                >
                  <Eye size={11} /> Preview
                </button>
              </div>
              <p className="font-bold text-slate-800 truncate">{match.source_document_name}</p>
              {matchFields.source_invoice_number && (
                <p className="text-slate-500 text-xs">Document / Invoice #: <strong className="font-mono text-slate-700">{matchFields.source_invoice_number}</strong></p>
              )}
              <p className="text-[11px] text-slate-400 flex items-center gap-1">
                <FolderOpen size={11} /> {match.source_cabinet_name}
              </p>
            </div>

            {/* Matched Document Card */}
            <div className="space-y-1.5 bg-white rounded-xl border border-slate-200 p-3.5 shadow-sm">
              <div className="flex items-center justify-between">
                <span className="text-[9px] text-slate-400 font-black uppercase tracking-wider">
                  {isHashTab ? "Matched Duplicate File (Exact Copy)" : "Matched Duplicate"}
                </span>
                <button
                  type="button"
                  onClick={() => onPreview({ id: match.matched_document_id, document_name: match.matched_document_name, cabinet: match.matched_cabinet_name })}
                  className="inline-flex items-center gap-1 text-[10px] font-bold text-violet-600 hover:text-violet-800 hover:underline"
                >
                  <Eye size={11} /> Preview
                </button>
              </div>
              <p className="font-bold text-slate-800 truncate">{match.matched_document_name}</p>
              {matchFields.matched_invoice_number && (
                <p className="text-slate-500 text-xs">Document / Invoice #: <strong className="font-mono text-slate-700">{matchFields.matched_invoice_number}</strong></p>
              )}
              <p className="text-[11px] text-slate-400 flex items-center gap-1">
                <FolderOpen size={11} /> {match.matched_cabinet_name}
              </p>
            </div>
          </div>

          {/* Action Row */}
          <div className="flex items-center gap-2 flex-wrap pt-1 border-t border-slate-200/60">
            <button
              onClick={() => onPreview({ id: match.source_document_id, document_name: match.source_document_name, cabinet: match.source_cabinet_name })}
              className="flex items-center gap-1.5 px-3 py-1.5 bg-violet-50 hover:bg-violet-100 text-violet-700 border border-violet-200 rounded-lg text-[10px] font-bold uppercase tracking-wider transition-colors"
            >
              <Eye size={11} /> Preview Source
            </button>
            <button
              onClick={() => onPreview({ id: match.matched_document_id, document_name: match.matched_document_name, cabinet: match.matched_cabinet_name })}
              className="flex items-center gap-1.5 px-3 py-1.5 bg-violet-50 hover:bg-violet-100 text-violet-700 border border-violet-200 rounded-lg text-[10px] font-bold uppercase tracking-wider transition-colors"
            >
              <Eye size={11} /> Preview Matched
            </button>
            <Link
              to={"/documents/" + match.source_document_id}
              className="flex items-center gap-1.5 px-3 py-1.5 bg-white border border-slate-200 hover:bg-slate-100 text-slate-700 rounded-lg text-[10px] font-bold uppercase tracking-wider transition-colors"
            >
              <ExternalLink size={11} /> View Source Document
            </Link>
            <button
              onClick={() => handleResolve(match.match_id, "confirmed_duplicate")}
              disabled={resolvingId !== null}
              className="px-3.5 py-1.5 rounded-lg text-[10px] font-bold uppercase tracking-wider bg-red-600 hover:bg-red-700 text-white shadow-sm disabled:opacity-50 transition-all"
            >
              Confirm Duplicate
            </button>
            <button
              onClick={() => handleResolve(match.match_id, "dismissed")}
              disabled={resolvingId !== null}
              className="px-3.5 py-1.5 rounded-lg text-[10px] font-bold uppercase tracking-wider bg-emerald-600 hover:bg-emerald-700 text-white shadow-sm disabled:opacity-50 transition-all"
            >
              Dismiss
            </button>
          </div>
        </div>
      </td>
    );
  } else if (activeTab === "tampering") {
    const doc = row._raw;
    const pf = safeParseJson(doc.fraud_data);
    const ts = pf?.stage_results?.tamper_analysis;
    const rawFindings = ts?.findings || [];
    const score = ts?.tamper_score || ts?.risk_score || 0;

    detailBlock = (
      <td colSpan={6} className="px-5 pb-4">
        <div className="bg-slate-50 rounded-xl border border-slate-100 p-4 space-y-3">
          {rawFindings.length > 0 && (
            <div className="bg-red-50 border border-red-200 rounded-xl p-3.5 text-xs space-y-1.5">
              <span className="text-[10px] font-black uppercase tracking-wider text-red-700 flex items-center gap-1.5">
                <AlertTriangle size={13} className="text-red-500" /> Document Integrity Findings
              </span>
              <div className="space-y-1 pl-1">
                {rawFindings.map((f, idx) => (
                  <p key={idx} className="font-semibold text-red-800 flex items-start gap-1.5 text-xs">
                    <span className="text-red-400 mt-0.5">•</span>
                    <span>{simplifyFinding(f)}</span>
                  </p>
                ))}
              </div>
            </div>
          )}
          {score > 0 && (
            <div className="flex items-center gap-2 text-xs">
              <span className="text-slate-500 font-semibold">Integrity Risk Score:</span>
              <span className="text-red-700 font-black bg-red-100 border border-red-200 px-2 py-0.5 rounded-md">
                {score} / 100
              </span>
            </div>
          )}
          <div className="flex items-center gap-2 flex-wrap pt-1 border-t border-slate-200/60">
            <button
              onClick={() => onPreview({ id: doc.id, document_name: doc.document_name, cabinet: doc.cabinet_display_name || doc.cabinet_name })}
              className="flex items-center gap-1.5 px-3 py-1.5 bg-violet-50 hover:bg-violet-100 text-violet-700 border border-violet-200 rounded-lg text-[10px] font-bold uppercase tracking-wider transition-colors"
            >
              <Eye size={11} /> Preview Document
            </button>
            <Link
              to={"/documents/" + doc.id + "/fraud?tab=integrity"}
              className="flex items-center gap-1.5 px-3 py-1.5 bg-white border border-slate-200 hover:bg-slate-100 text-slate-700 rounded-lg text-[10px] font-bold uppercase tracking-wider transition-colors"
            >
              <FileSearch size={11} /> Deep Integrity Report
            </Link>
            <Link
              to={"/documents/" + doc.id}
              className="flex items-center gap-1.5 px-3 py-1.5 bg-white border border-slate-200 hover:bg-slate-100 text-slate-700 rounded-lg text-[10px] font-bold uppercase tracking-wider transition-colors"
            >
              <ExternalLink size={11} /> Document Details
            </Link>
            <button
              onClick={() => handleRunSingleDocScan(doc.id)}
              disabled={runningDocId === doc.id}
              className="flex items-center gap-1.5 px-3 py-1.5 bg-white border border-slate-200 hover:bg-slate-100 text-slate-700 rounded-lg text-[10px] font-bold uppercase tracking-wider transition-colors disabled:opacity-50"
            >
              <RotateCw size={11} className={runningDocId === doc.id ? "animate-spin text-indigo-600" : ""} />
              {runningDocId === doc.id ? "Scanning..." : "Re-scan"}
            </button>
          </div>
        </div>
      </td>
    );
  } else if (activeTab === "vendor_bank") {
    const doc = row._raw;
    const pf = safeParseJson(doc.fraud_data);
    const vr = pf?.stage_results?.vendor_risk;

    detailBlock = (
      <td colSpan={6} className="px-5 pb-4">
        <div className="bg-slate-50 rounded-xl border border-slate-100 p-4 space-y-3">
          {vr?.vendor_gstin && (
            <p className="text-xs text-slate-500">
              Vendor GSTIN: <span className="font-mono font-bold text-slate-800">{vr.vendor_gstin}</span>
            </p>
          )}
          <div className="bg-amber-50 border border-amber-200 rounded-xl p-3.5 text-xs space-y-2">
            <div className="grid grid-cols-3 gap-2 text-[10px] font-black text-slate-500 uppercase tracking-wider border-b border-amber-200 pb-1.5">
              <span>Account Field</span>
              <span>Registered Baseline</span>
              <span>Current Document</span>
            </div>
            <div className={"grid grid-cols-3 gap-2 " + (vr?.account_changed ? "text-red-700 font-bold" : "text-slate-700")}>
              <span className="text-[11px] font-semibold text-slate-500">Bank Account #</span>
              <span className="font-mono">{vr?.baseline_account || "—"}</span>
              <span className="font-mono flex items-center gap-1">
                {vr?.current_account || "—"}
                {vr?.account_changed && <AlertTriangle size={11} className="text-red-600" />}
              </span>
            </div>
            <div className={"grid grid-cols-3 gap-2 " + (vr?.ifsc_changed ? "text-red-700 font-bold" : "text-slate-700")}>
              <span className="text-[11px] font-semibold text-slate-500">IFSC Code</span>
              <span className="font-mono">{vr?.baseline_ifsc || "—"}</span>
              <span className="font-mono flex items-center gap-1">
                {vr?.current_ifsc || "—"}
                {vr?.ifsc_changed && <AlertTriangle size={11} className="text-red-600" />}
              </span>
            </div>
          </div>
          <div className="flex items-center gap-2 flex-wrap pt-1 border-t border-slate-200/60">
            <button
              onClick={() => onPreview({ id: doc.id, document_name: doc.document_name, cabinet: doc.cabinet_display_name || doc.cabinet_name })}
              className="flex items-center gap-1.5 px-3 py-1.5 bg-amber-100 hover:bg-amber-200 text-amber-900 border border-amber-300 rounded-lg text-[10px] font-bold uppercase tracking-wider transition-colors"
            >
              <Eye size={11} /> Preview Document
            </button>
            <Link
              to={"/documents/" + doc.id + "/fraud?tab=vendor_risk"}
              className="flex items-center gap-1.5 px-3 py-1.5 bg-white border border-slate-200 hover:bg-slate-100 text-slate-700 rounded-lg text-[10px] font-bold uppercase tracking-wider transition-colors"
            >
              <Building2 size={11} /> Full Bank Audit
            </Link>
            <Link
              to={"/documents/" + doc.id}
              className="flex items-center gap-1.5 px-3 py-1.5 bg-white border border-slate-200 hover:bg-slate-100 text-slate-700 rounded-lg text-[10px] font-bold uppercase tracking-wider transition-colors"
            >
              <ExternalLink size={11} /> Document Details
            </Link>
            <button
              onClick={() => handleRunSingleDocScan(doc.id)}
              disabled={runningDocId === doc.id}
              className="flex items-center gap-1.5 px-3 py-1.5 bg-white border border-slate-200 hover:bg-slate-100 text-slate-700 rounded-lg text-[10px] font-bold uppercase tracking-wider transition-colors disabled:opacity-50"
            >
              <RotateCw size={11} className={runningDocId === doc.id ? "animate-spin text-indigo-600" : ""} />
              {runningDocId === doc.id ? "Scanning..." : "Re-scan"}
            </button>
          </div>
        </div>
      </td>
    );
  }

  return (
    <>
      <tr onClick={() => setExpanded(e => !e)} className="hover:bg-slate-50/80 transition-colors cursor-pointer group">
        <td className="px-5 py-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-8 h-8 rounded-lg bg-slate-100 flex items-center justify-center flex-shrink-0 group-hover:bg-slate-200 transition-colors">
              <FileText size={14} className="text-slate-500" />
            </div>
            <p className="text-sm font-semibold text-slate-800 truncate max-w-[220px]" title={row.document_name}>
              {row.document_name}
            </p>
          </div>
        </td>
        <td className="px-4 py-3">
          <span className="text-xs font-medium text-slate-600 bg-slate-100 px-2 py-0.5 rounded-md">
            {row.type_label}
          </span>
        </td>
        <td className="px-4 py-3">
          <span className="text-xs text-slate-600 flex items-center gap-1">
            <FolderOpen size={11} className="text-slate-400 flex-shrink-0" />
            <span className="truncate max-w-[120px]">{row.cabinet || "—"}</span>
          </span>
        </td>
        <td className="px-4 py-3">
          <span className="text-xs text-slate-500">{fmtDate(row.upload_date)}</span>
        </td>
        <td className="px-4 py-3">
          <span className={"inline-flex items-center gap-1 text-[10px] font-black uppercase tracking-wider px-2.5 py-1 rounded-full border " + statusClass}>
            {(row.fraud_status === "High Risk" || row.fraud_status === "Critical") && <AlertTriangle size={9} />}
            {row.fraud_status || "Unknown"}
          </span>
        </td>
        <td className="px-5 py-3 text-right">
          <div className="inline-flex items-center gap-1.5" onClick={e => e.stopPropagation()}>
            <button
              onClick={() => onPreview({ id: row.doc_id, document_name: row.document_name, cabinet: row.cabinet })}
              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-violet-50 hover:bg-violet-100 text-violet-700 text-[10px] font-bold uppercase tracking-wider transition-colors shadow-sm"
              title="Quick Document Preview"
            >
              <Eye size={11} />
              <span>Preview</span>
            </button>
            <button
              onClick={() => setExpanded(v => !v)}
              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-600 text-[10px] font-bold uppercase tracking-wider transition-colors"
            >
              <span>{expanded ? "Close" : "Details"}</span>
              <ChevronDown size={11} className={"transition-transform duration-150 " + (expanded ? "rotate-180" : "")} />
            </button>
          </div>
        </td>
      </tr>
      {expanded && (
        <tr className="bg-white">
          {detailBlock}
        </tr>
      )}
    </>
  );
}
