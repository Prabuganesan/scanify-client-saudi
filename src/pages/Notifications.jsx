import { useState, useEffect, useCallback, useRef } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import {
  CheckCheck,
  Mail,
  Archive,
  Star,
  Search,
  RefreshCw,
  RotateCcw,
  Trash2,
  Calendar,
  AlertTriangle,
  FileText,
  Layers,
  ChevronLeft,
  ChevronRight,
  ChevronsLeft,
  ChevronsRight,
  X,
  GitBranch,
  ShieldAlert,
  Filter,
  ChevronDown,
  ChevronUp,
  CheckCircle2,
  ExternalLink,
  Clock,
  Upload,
  XCircle
} from 'lucide-react';
import APIbridge from '../services/APIbridge';
import kodyImg from '../assets/kody-notifications.png';
import ConfirmDialog from '../components/common/ConfirmDialog';
import MismatchResolutionModal from '../components/notifications/MismatchResolutionModal';


// Scanify Custom Dropdown matching application theme
function ScanifyDropdown({
  value,
  onChange,
  options,
  placeholder = "Select...",
  className = "",
  menuPlacement = "bottom",
  size = "md"
}) {
  const [isOpen, setIsOpen] = useState(false);
  const dropdownRef = useRef(null);

  useEffect(() => {
    const handleClickOutside = (e) => {
      if (dropdownRef.current && !dropdownRef.current.contains(e.target)) {
        setIsOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  const selectedOption = options.find(o => String(o.value) === String(value)) || options[0];
  const isSmall = size === "sm";

  return (
    <div className={`relative ${isOpen ? 'z-[100]' : 'z-10'} ${className}`} ref={dropdownRef}>
      <button
        type="button"
        onClick={() => setIsOpen(!isOpen)}
        className={`w-full flex items-center justify-between bg-white border border-slate-200 rounded-lg text-slate-700 hover:border-slate-300 focus:outline-none focus:ring-2 focus:ring-primary-800/20 focus:border-primary-800 transition-all cursor-pointer shadow-2xs ${
          isSmall ? 'px-2.5 py-1 text-xs font-bold' : 'px-3 py-2 text-xs font-semibold'
        }`}
      >
        <span className="truncate pr-1.5">{selectedOption?.label || placeholder}</span>
        <ChevronDown
          size={isSmall ? 13 : 14}
          className={`text-slate-400 shrink-0 transition-transform duration-150 ${
            isOpen ? 'rotate-180 text-blue-600' : ''
          }`}
        />
      </button>

      {isOpen && (
        <div
          className={`absolute left-0 w-full min-w-full bg-white border border-slate-200/90 rounded-xl shadow-2xl py-1 z-[300] animate-in fade-in zoom-in-95 duration-100 max-h-56 overflow-y-auto ${
            menuPlacement === "top" ? "bottom-full mb-1" : "top-full mt-1"
          }`}
        >
          {options.map((opt) => {
            const isSelected = String(value) === String(opt.value);
            return (
              <div
                key={opt.value}
                onClick={() => {
                  onChange(opt.value);
                  setIsOpen(false);
                }}
                className={`px-3 py-2 text-xs cursor-pointer transition-colors flex items-center justify-between ${
                  isSelected
                    ? 'bg-blue-50 text-blue-700 font-bold'
                    : 'text-slate-700 hover:bg-slate-50 hover:text-slate-900 font-medium'
                }`}
              >
                <span className="truncate">{opt.label}</span>
                {isSelected && (
                  <span className="w-1.5 h-1.5 rounded-full bg-blue-600 shrink-0 ml-1.5" />
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}

const formatRelativeTime = (dateStr) => {
  if (!dateStr) return '';
  const date = new Date(dateStr);
  const now = new Date();
  const diffSec = Math.floor((now.getTime() - date.getTime()) / 1000);

  if (diffSec < 60) return 'Just now';
  const diffMin = Math.floor(diffSec / 60);
  if (diffMin < 60) return `${diffMin}m ago`;
  const diffHour = Math.floor(diffMin / 60);
  if (diffHour < 24) return `${diffHour}h ago`;
  const diffDay = Math.floor(diffHour / 24);
  if (diffDay === 1) return 'Yesterday';
  if (diffDay < 7) return `${diffDay}d ago`;
  return date.toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' });
};

const getTypeIcon = (type) => {
  const t = String(type || '').toLowerCase();
  if (t.includes('fraud_high_risk')) {
    return <ShieldAlert size={16} className="text-rose-600" />;
  }
  if (t.includes('low_confidence')) {
    return <AlertTriangle size={16} className="text-amber-600" />;
  }
  if (t.includes('mismatch')) {
    return <AlertTriangle size={16} className="text-rose-600" />;
  }
  if (t.includes('overdue_24h')) {
    return <AlertTriangle size={16} className="text-orange-600" />;
  }
  if (t.includes('waiting_approval') || t.includes('approval_pending')) {
    return <Clock size={16} className="text-amber-600" />;
  }
  if (t.includes('erp_failed') || t.includes('erp_push_failed') || t.includes('rejected') || t.includes('wf_rej')) {
    return <XCircle size={16} className="text-rose-600" />;
  }
  if (t.includes('erp_pushed') || t.includes('erp_approved')) {
    return <Upload size={16} className="text-emerald-600" />;
  }
  if (t.includes('qc_completed') || t.includes('upload_approved') || t.includes('workflow_completed') || t.includes('trash_approved')) {
    return <CheckCircle2 size={16} className="text-emerald-600" />;
  }
  if (t.includes('workflow') || t.includes('wf_')) {
    return <GitBranch size={16} className="text-blue-600" />;
  }
  if (t.includes('expiring')) {
    return <Calendar size={16} className="text-amber-500" />;
  }
  if (t.includes('expired')) {
    return <AlertTriangle size={16} className="text-rose-500" />;
  }
  if (t.includes('retention') || t.includes('trash')) {
    return <Trash2 size={16} className="text-slate-600" />;
  }
  if (t.includes('version')) {
    return <Layers size={16} className="text-indigo-600" />;
  }
  if (t.includes('failed') || t.includes('failure') || t.includes('fraud')) {
    return <ShieldAlert size={16} className="text-rose-600" />;
  }
  return <FileText size={16} className="text-slate-500" />;
};

const getTypeBg = (type) => {
  const t = String(type || '').toLowerCase();
  if (t.includes('mismatch')) {
    return 'bg-rose-50 border-rose-200/90';
  }
  if (t.includes('overdue_24h')) {
    return 'bg-orange-50 border-orange-200/90';
  }
  if (t.includes('waiting_approval') || t.includes('approval_pending')) {
    return 'bg-amber-50 border-amber-200/90';
  }
  if (t.includes('erp_failed') || t.includes('erp_push_failed') || t.includes('rejected') || t.includes('wf_rej')) {
    return 'bg-rose-50 border-rose-200/90';
  }
  if (t.includes('erp_pushed') || t.includes('erp_approved') || t.includes('qc_completed') || t.includes('upload_approved') || t.includes('workflow_completed') || t.includes('trash_approved')) {
    return 'bg-emerald-50 border-emerald-200/90';
  }
  if (t.includes('workflow') || t.includes('wf_')) {
    return 'bg-blue-50 border-blue-200/80';
  }
  if (t.includes('expiring')) {
    return 'bg-amber-50 border-amber-200/80';
  }
  if (t.includes('expired')) {
    return 'bg-rose-50 border-rose-200/80';
  }
  if (t.includes('retention') || t.includes('trash')) {
    return 'bg-slate-100 border-slate-200';
  }
  if (t.includes('version')) {
    return 'bg-indigo-50 border-indigo-200/80';
  }
  if (t.includes('failed') || t.includes('failure') || t.includes('fraud')) {
    return 'bg-rose-50 border-rose-200/80';
  }
  return 'bg-slate-50 border-slate-200';
};

const getWorkflowStatusPill = (type) => {
  const t = String(type || '').toLowerCase();
  if (t.includes('overdue_24h')) {
    return { label: '24h+ Overdue', cls: 'bg-orange-50 text-orange-700 border-orange-200' };
  }
  if (t.includes('waiting_approval') || t.includes('approval_pending')) {
    return { label: 'Waiting Approval', cls: 'bg-amber-50 text-amber-700 border-amber-200' };
  }
  if (t.includes('erp_failed') || t.includes('erp_push_failed')) {
    return { label: 'ERP Push Failed', cls: 'bg-rose-50 text-rose-700 border-rose-200' };
  }
  if (t.includes('rejected') || t.includes('wf_rej')) {
    return { label: 'Rejected', cls: 'bg-rose-50 text-rose-700 border-rose-200' };
  }
  if (t.includes('erp_pushed')) {
    return { label: 'ERP Pushed', cls: 'bg-emerald-50 text-emerald-700 border-emerald-200' };
  }
  if (t.includes('qc_completed')) {
    return { label: 'QC Completed', cls: 'bg-emerald-50 text-emerald-700 border-emerald-200' };
  }
  if (t.includes('trash_approved')) {
    return { label: 'Deletion Approved', cls: 'bg-slate-100 text-slate-700 border-slate-200' };
  }
  if (t.includes('upload_approved') || t.includes('workflow_completed') || t.includes('erp_approved')) {
    return { label: 'Approved', cls: 'bg-emerald-50 text-emerald-700 border-emerald-200' };
  }
  return null;
};

export default function Notifications() {
  const navigate = useNavigate();

  const [searchParams] = useSearchParams();
  const initialCategory = searchParams.get('category') || 'all';

  // Selected Category filter
  const [activeCategory, setActiveCategory] = useState(initialCategory); // 'all' | 'unread' | 'read' | 'fraud_risk' | 'low_confidence' | 'mismatches' | 'starred' | 'important' | 'archive'
  const [searchQuery, setSearchQuery] = useState('');
  const [debouncedSearch, setDebouncedSearch] = useState('');

  // Filter Modal State (Image 2 UI style with Image 1 filters intact)
  const [isFilterModalOpen, setIsFilterModalOpen] = useState(false);
  const [includeTime, setIncludeTime] = useState(false);
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');
  const [filterType, setFilterType] = useState('');
  const [resolutionStatus, setResolutionStatus] = useState('');
  const [tempStartDate, setTempStartDate] = useState('');
  const [tempEndDate, setTempEndDate] = useState('');
  const [tempFilterType, setTempFilterType] = useState('');
  const [tempResolutionStatus, setTempResolutionStatus] = useState('');
  const [tempCategory, setTempCategory] = useState('all');

  // Mismatch Resolution Modal & Inline Inspection States
  const [resolutionModalNotif, setResolutionModalNotif] = useState(null);
  const [expandedDiscrepancyIds, setExpandedDiscrepancyIds] = useState([]);

  const hasActiveFilter = Boolean(startDate || endDate || filterType || resolutionStatus);

  // Pagination
  const [page, setPage] = useState(1);
  const [limit, setLimit] = useState(() => {
    try {
      const saved = localStorage.getItem('notifications_limit');
      const num = saved ? Number(saved) : 10;
      return [10, 25, 50].includes(num) ? num : 10;
    } catch {
      return 10;
    }
  });

  // Selection & Bulk Action States
  const [selectedIds, setSelectedIds] = useState([]);
  const [confirmDialog, setConfirmDialog] = useState({
    open: false,
    title: '',
    message: '',
    tone: 'danger',
    confirmLabel: 'Delete',
    onConfirm: () => {},
  });

  // Data states
  const [loading, setLoading] = useState(false);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [data, setData] = useState({ notifications: [], total: 0, unread_count: 0, page: 1, limit: 10 });
  const [counts, setCounts] = useState({
    all: 0,
    read: 0,
    unread: 0,
    archive: 0,
    starred: 0,
    important: 0,
    mismatches: 0,
    fraud_risk: 0,
    low_confidence: 0,
  });

  // Debounce search query
  useEffect(() => {
    const timer = setTimeout(() => {
      setDebouncedSearch(searchQuery);
      setPage(1);
      setSelectedIds([]);
    }, 300);
    return () => clearTimeout(timer);
  }, [searchQuery]);

  // Fetch Category Counts
  const fetchCounts = useCallback(async () => {
    try {
      const res = await APIbridge.getNotificationCounts();
      setCounts(res || { all: 0, read: 0, unread: 0, archive: 0, starred: 0, important: 0, mismatches: 0, fraud_risk: 0, low_confidence: 0 });
    } catch (err) {
      console.error('Failed to fetch notification counts:', err);
    }
  }, []);

  // Fetch Notifications for Current View
  const fetchNotifications = useCallback(async (silent = false) => {
    if (!silent) setLoading(true);
    try {
      const res = await APIbridge.getNotifications({
        page,
        limit,
        category: activeCategory,
        search: debouncedSearch,
        type: filterType,
        startDate,
        endDate,
        resolution_status: resolutionStatus,
      });
      setData(res || { notifications: [], total: 0, unread_count: 0, page, limit });
    } catch (err) {
      console.error('Failed to fetch notifications:', err);
    } finally {
      if (!silent) setLoading(false);
    }
  }, [page, limit, activeCategory, debouncedSearch, filterType, startDate, endDate, resolutionStatus]);

  const handleOpenFilterModal = () => {
    setTempStartDate(startDate && !includeTime ? startDate.split(' ')[0] : (startDate ? startDate.replace(' ', 'T') : ''));
    setTempEndDate(endDate && !includeTime ? endDate.split(' ')[0] : (endDate ? endDate.replace(' ', 'T') : ''));
    setTempFilterType(filterType);
    setTempResolutionStatus(resolutionStatus);
    setTempCategory(activeCategory || 'all');
    setIsFilterModalOpen(true);
  };

  const handleApplyFilter = () => {
    let processedStart;
    let processedEnd;
    if (!includeTime) {
      processedStart = tempStartDate ? `${tempStartDate.split('T')[0]} 00:00:00` : '';
      processedEnd = tempEndDate ? `${tempEndDate.split('T')[0]} 23:59:59` : '';
    } else {
      processedStart = tempStartDate ? tempStartDate.replace('T', ' ') : '';
      processedEnd = tempEndDate ? tempEndDate.replace('T', ' ') : '';
    }
    setStartDate(processedStart);
    setEndDate(processedEnd);
    setFilterType(tempFilterType);
    setResolutionStatus(tempResolutionStatus);
    if (tempCategory) {
      setActiveCategory(tempCategory);
    }
    setPage(1);
    setSelectedIds([]);
    setIsFilterModalOpen(false);
  };

  const handleResetFilter = () => {
    setStartDate('');
    setEndDate('');
    setTempStartDate('');
    setTempEndDate('');
    setFilterType('');
    setTempFilterType('');
    setResolutionStatus('');
    setTempResolutionStatus('');
    setTempCategory('all');
    setActiveCategory('all');
    setIncludeTime(false);
    setPage(1);
    setSelectedIds([]);
  };

  const handleMarkAllAsRead = async () => {
    try {
      await APIbridge.markAllNotificationsAsRead();
      await Promise.all([fetchNotifications(), fetchCounts()]);
      window.dispatchEvent(new Event('scanify_notifications_updated'));
    } catch {
      // ignore
    }
  };

  const handleRefresh = async () => {
    setIsRefreshing(true);
    try {
      await Promise.all([fetchNotifications(), fetchCounts()]);
    } catch (err) {
      console.error('Refresh error:', err);
    } finally {
      setTimeout(() => setIsRefreshing(false), 500);
    }
  };

  useEffect(() => {
    let active = true;
    Promise.resolve().then(() => {
      if (active) fetchCounts();
    });
    return () => { active = false; };
  }, [fetchCounts]);

  useEffect(() => {
    let active = true;
    Promise.resolve().then(() => {
      if (active) fetchNotifications();
    });

    const handleUpdate = () => {
      fetchNotifications(true);
      fetchCounts();
    };

    // 4-second lightweight background poll when window is visible
    const interval = setInterval(() => {
      if (document.visibilityState === 'visible') {
        fetchNotifications(true);
        fetchCounts();
      }
    }, 4000);

    window.addEventListener('scanify_notifications_updated', handleUpdate);

    return () => {
      active = false;
      clearInterval(interval);
      window.removeEventListener('scanify_notifications_updated', handleUpdate);
    };
  }, [fetchNotifications, fetchCounts]);

  // Actions
  const handleMarkRead = async (e, id) => {
    e.stopPropagation();
    try {
      await APIbridge.markNotificationRead(id);
      fetchNotifications();
      fetchCounts();
    } catch (err) {
      console.error('Failed to mark read:', err);
    }
  };

  const handleMarkUnread = async (e, id) => {
    e.stopPropagation();
    try {
      await APIbridge.markNotificationUnread(id);
      fetchNotifications();
      fetchCounts();
    } catch (err) {
      console.error('Failed to mark unread:', err);
    }
  };

  const handleToggleStar = async (e, id) => {
    e.stopPropagation();
    try {
      await APIbridge.toggleStarNotification(id);
      fetchNotifications();
      fetchCounts();
    } catch (err) {
      console.error('Failed to toggle star:', err);
    }
  };

  const handleToggleArchive = async (e, id) => {
    e.stopPropagation();
    try {
      await APIbridge.toggleArchiveNotification(id);
      fetchNotifications();
      fetchCounts();
    } catch (err) {
      console.error('Failed to toggle archive:', err);
    }
  };

  const handleDelete = (e, id) => {
    e.stopPropagation();
    setConfirmDialog({
      open: true,
      title: 'Delete Notification',
      message: 'Are you sure you want to delete this notification? This action cannot be undone.',
      tone: 'danger',
      confirmLabel: 'Delete',
      onConfirm: async () => {
        try {
          await APIbridge.deleteNotification(id);
          setSelectedIds(prev => prev.filter(x => x !== id));
          fetchNotifications();
          fetchCounts();
        } catch (err) {
          console.error('Failed to delete notification:', err);
        } finally {
          setConfirmDialog(prev => ({ ...prev, open: false }));
        }
      }
    });
  };

  // Toggle selection for a single notification
  const handleToggleSelect = (id) => {
    setSelectedIds(prev => 
      prev.includes(id) ? prev.filter(x => x !== id) : [...prev, id]
    );
  };

  // Select all or deselect all on the current page
  const handleSelectAll = () => {
    if (data.notifications.length === 0) return;
    if (selectedIds.length === data.notifications.length) {
      setSelectedIds([]);
    } else {
      setSelectedIds(data.notifications.map(n => n.id));
    }
  };

  // Bulk Delete Selected
  const handleDeleteSelected = () => {
    if (selectedIds.length === 0) return;
    setConfirmDialog({
      open: true,
      title: 'Delete Selected Notifications',
      message: `Are you sure you want to delete ${selectedIds.length} selected notification(s)? This action cannot be undone.`,
      tone: 'danger',
      confirmLabel: `Delete (${selectedIds.length})`,
      onConfirm: async () => {
        try {
          await APIbridge.bulkDeleteNotifications(selectedIds);
          setSelectedIds([]);
          fetchNotifications();
          fetchCounts();
        } catch (err) {
          console.error('Failed to bulk delete:', err);
        } finally {
          setConfirmDialog(prev => ({ ...prev, open: false }));
        }
      }
    });
  };

  // Delete All in current view
  const handleDeleteAll = () => {
    const catLabel = currentTab.label;
    setConfirmDialog({
      open: true,
      title: `Delete All ${catLabel === 'All' ? '' : catLabel + ' '}Notifications`,
      message: `Are you sure you want to delete all notifications${catLabel === 'All' ? '' : ` in ${catLabel}`}? This action cannot be undone.`,
      tone: 'danger',
      confirmLabel: 'Delete All',
      onConfirm: async () => {
        try {
          await APIbridge.clearAllNotifications(activeCategory);
          setSelectedIds([]);
          fetchNotifications();
          fetchCounts();
        } catch (err) {
          console.error('Failed to clear all:', err);
        } finally {
          setConfirmDialog(prev => ({ ...prev, open: false }));
        }
      }
    });
  };

  const handleNotificationClick = async (n) => {
    if (!n.is_read) {
      try {
        await APIbridge.markNotificationRead(n.id);
        fetchCounts();
        setData(prev => ({
          ...prev,
          notifications: prev.notifications.map(item => item.id === n.id ? { ...item, is_read: true } : item)
        }));
      } catch {
        // Continue
      }
    }

    const isMismatch = Boolean(
      String(n.notification_type || '').includes('mismatch') ||
      String(n.notification_type || '').includes('2way') ||
      String(n.notification_type || '').includes('3way') ||
      String(n.notification_type || '').includes('matching') ||
      n.metadata?.matching_type ||
      n.resolution_status
    );

    // For 2-way and 3-way matching notifications, click card to toggle dropdown breakdown bar (DO NOT redirect)
    if (isMismatch) {
      setExpandedDiscrepancyIds(prev =>
        prev.includes(n.id) ? prev.filter(x => x !== n.id) : [...prev, n.id]
      );
      return;
    }

    // For other non-matching notifications, navigate to destination
    if (n.action_url) {
      const route = n.action_url.replace('#', '');
      navigate(route);
    } else if (n.document_id) {
      navigate(`/documents/${n.document_id}`);
    }
  };

  const handleNavigateToMatch = (e, n) => {
    e.stopPropagation();
    if (!n.is_read) {
      APIbridge.markNotificationRead(n.id).catch(() => {});
      fetchCounts();
      setData(prev => ({
        ...prev,
        notifications: prev.notifications.map(item => item.id === n.id ? { ...item, is_read: true } : item)
      }));
    }
    if (n.action_url) {
      const route = n.action_url.replace('#', '');
      navigate(route);
    } else if (n.document_id) {
      navigate(`/documents/${n.document_id}`);
    }
  };

  const totalPages = Math.ceil((data.total || 0) / limit) || 1;
  const startItem = data.total > 0 ? (page - 1) * limit + 1 : 0;
  const endItem = data.total > 0 ? Math.min(page * limit, data.total) : 0;

  // Scanify horizontal category pill tabs matching Image 2
  const tabs = [
    { id: 'all', label: 'All', count: counts.all },
    { id: 'unread', label: 'Unread', count: counts.unread },
    { id: 'read', label: 'Read', count: counts.read },
    { id: 'fraud_risk', label: 'Fraud Risk', count: counts.fraud_risk || 0 },
    { id: 'low_confidence', label: 'Low Confidence', count: counts.low_confidence || 0 },
    { id: 'mismatches', label: 'Mismatches', count: counts.mismatches || 0 },
    { id: 'starred', label: 'Important', count: counts.starred },
  ];

  const currentTab = tabs.find(t => t.id === activeCategory) || tabs[0];

  return (
    <div className="w-full h-full flex flex-col min-h-0 overflow-hidden">
      <style>{`
        .custom-scrollbar::-webkit-scrollbar {
          width: 6px;
        }
        .custom-scrollbar::-webkit-scrollbar-track {
          background: transparent;
        }
        .custom-scrollbar::-webkit-scrollbar-thumb {
          background: #cbd5e1;
          border-radius: 9999px;
        }
        .custom-scrollbar::-webkit-scrollbar-thumb:hover {
          background: #94a3b8;
        }
      `}</style>

      {/* ── Fixed Page Header matching Final UI ───────────────────────────── */}
      <div className="flex items-center justify-between gap-4 px-1 mb-4 shrink-0">
        <div>
          <h1 className="text-2xl font-bold text-slate-900 tracking-tight">Notifications</h1>
          <p className="text-xs text-slate-500 mt-1 font-medium">
            Operational alerts, fraud risk, extraction confidence, workflow approvals, and audit activity.
          </p>
        </div>

        {/* Top Right Action Buttons: Mark All Read + Refresh */}
        <div className="flex items-center gap-2 shrink-0">
          <button
            onClick={handleMarkAllAsRead}
            disabled={loading || counts.unread === 0}
            title="Mark all unread notifications as read"
            className="flex items-center gap-1.5 px-3.5 py-2 bg-white hover:bg-blue-50 border border-slate-200/90 hover:border-blue-300 text-slate-700 hover:text-blue-700 rounded-xl text-xs font-semibold shadow-xs hover:shadow-sm transition-all cursor-pointer active:scale-95 disabled:opacity-40 disabled:cursor-not-allowed shrink-0"
          >
            <CheckCheck size={14} className="shrink-0 text-blue-600" />
            <span>Mark All Read</span>
          </button>

          <button
            onClick={handleRefresh}
            disabled={loading || isRefreshing}
            title="Refresh notifications"
            className="flex items-center gap-2 px-3.5 py-2 bg-white hover:bg-slate-50 border border-slate-200/90 hover:border-slate-300 text-slate-700 hover:text-slate-900 rounded-xl text-xs font-semibold shadow-xs hover:shadow-sm transition-all cursor-pointer active:scale-95 disabled:opacity-60 shrink-0"
          >
            <RefreshCw
              size={14}
              className={`shrink-0 ${(loading || isRefreshing) ? "animate-spin text-blue-600" : "text-slate-500"}`}
            />
            <span>Refresh</span>
          </button>
        </div>
      </div>

      {/* ── Fixed Scanify Signature Control Bar: Pill Tabs + Search ───────────── */}
      <div className="bg-white border border-slate-200/80 rounded-2xl flex flex-col lg:flex-row lg:items-center justify-between gap-2.5 shadow-xs p-2 mb-3 shrink-0">
        
        {/* Horizontal Category Filter Tabs matching Final UI */}
        <div className="flex items-center rounded-xl p-0.5 gap-1 overflow-x-auto min-w-0 flex-1">
          {tabs.map((tab) => {
            const isActive = activeCategory === tab.id;
            return (
              <button
                key={tab.id}
                onClick={() => {
                  setActiveCategory(tab.id);
                  setPage(1);
                  setSelectedIds([]);
                }}
                className={`flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-bold transition-all whitespace-nowrap cursor-pointer ${
                  isActive
                    ? 'bg-blue-600 text-white shadow-md shadow-blue-500/25'
                    : 'text-slate-600 hover:text-slate-900 hover:bg-slate-100/80'
                }`}
              >
                <span>{tab.label}</span>
                <span
                  className={`inline-flex items-center justify-center min-w-[18px] h-[18px] px-1.5 rounded-full text-[10px] font-black ${
                    isActive
                      ? 'bg-white/25 text-white'
                      : 'bg-slate-100 text-slate-700'
                  }`}
                >
                  {tab.count ?? 0}
                </span>
              </button>
            );
          })}
        </div>

        {/* Right Search Input + Advanced Filter Button matching Dashboard UI */}
        <div className="flex items-center gap-2 w-full lg:w-auto shrink-0">
          <div className="relative flex-1 lg:flex-none lg:w-64">
            <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-blue-500 pointer-events-none" />
            <input
              type="text"
              placeholder={`Search ${currentTab.label} notifications...`}
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="w-full pl-9 pr-8 py-2 bg-slate-50 border border-slate-200/80 rounded-xl text-xs font-medium text-slate-800 placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-400 transition-all"
            />
            {searchQuery && (
              <button
                onClick={() => setSearchQuery('')}
                className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 text-xs font-bold cursor-pointer"
              >
                ✕
              </button>
            )}
          </div>

          {/* Filter Button: matches EmailProcessor / Image 2 style */}
          <button
            type="button"
            onClick={handleOpenFilterModal}
            className={`h-9 px-3 flex-shrink-0 bg-white hover:bg-slate-50 text-slate-800 border border-slate-200/90 rounded-xl transition-colors flex items-center gap-1.5 text-xs font-bold shadow-xs cursor-pointer ${
              hasActiveFilter ? 'bg-primary-50 text-primary-900 border-primary-300 ring-2 ring-primary-200/50' : ''
            }`}
            title="Filter Notifications"
          >
            <Filter size={15} className={hasActiveFilter ? 'text-primary-800' : 'text-slate-500'} />
            <span>Filter</span>
            {hasActiveFilter && (
              <span className="w-2 h-2 rounded-full bg-primary-800 inline-block animate-pulse" />
            )}
          </button>

          {/* Quick Clear Active Filters Button */}
          {hasActiveFilter && (
            <button
              type="button"
              onClick={handleResetFilter}
              className="px-2 py-2 text-xs font-bold text-rose-600 hover:text-rose-700 bg-rose-50 hover:bg-rose-100 rounded-xl transition-all cursor-pointer border border-rose-200/60 flex items-center gap-1 shrink-0"
              title="Clear active filter"
            >
              <RotateCcw size={12} />
              <span>Clear</span>
            </button>
          )}
        </div>
      </div>

      {/* ── Selection & Bulk Action Toolbar (Only shows when items are selected) ── */}
      {!loading && selectedIds.length > 0 && (
        <div className="bg-blue-50/90 border border-blue-200/90 rounded-xl px-4 py-2 flex items-center justify-between shadow-xs mb-2.5 shrink-0 animate-in fade-in slide-in-from-top-1 duration-150">
          <div className="flex items-center gap-3">
            <label className="flex items-center gap-2.5 cursor-pointer font-bold text-xs select-none text-blue-950">
              <input
                type="checkbox"
                checked={data.notifications.length > 0 && selectedIds.length === data.notifications.length}
                onChange={handleSelectAll}
                className="w-4 h-4 rounded border-slate-300 text-blue-600 focus:ring-blue-500/20 cursor-pointer"
              />
              <span>{selectedIds.length} of {data.notifications.length} Selected</span>
            </label>
            <span className="text-slate-300 text-xs">|</span>
            <button
              type="button"
              onClick={() => setSelectedIds([])}
              className="text-xs font-semibold text-slate-500 hover:text-slate-800 transition-colors cursor-pointer"
            >
              Deselect All
            </button>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={handleDeleteSelected}
              className="bg-rose-600 hover:bg-rose-700 text-white px-3.5 py-1.5 rounded-lg text-xs font-bold flex items-center gap-1.5 shadow-xs hover:shadow transition-all cursor-pointer active:scale-95"
            >
              <Trash2 size={13} />
              <span>Delete Selected ({selectedIds.length})</span>
            </button>
          </div>
        </div>
      )}

      {/* ── Main View: ONLY this section scrolls! ─────────────────────────── */}
      <div className="flex-1 min-h-0 overflow-y-auto pr-1 flex flex-col space-y-2.5 custom-scrollbar">
        {loading && data.notifications.length === 0 ? (
          <div className="flex-1 h-full min-h-[420px] flex flex-col items-center justify-center bg-white rounded-2xl border border-slate-200/80 p-8 text-center shadow-xs">
            <RefreshCw size={28} className="animate-spin text-blue-600 mx-auto mb-3" />
            <p className="text-xs font-bold text-slate-600 uppercase tracking-wider">Loading notifications...</p>
          </div>
        ) : data.notifications.length === 0 ? (
          /* Empty State: fills full height with white screen to cover the gap completely */
          <div className="flex-1 h-full min-h-[420px] flex flex-col items-center justify-center bg-white rounded-2xl border border-slate-200/80 p-8 sm:p-14 text-center shadow-xs">
            {/* Kody Robot Mascot Illustration */}
            <div className="flex justify-center mb-4">
              <img
                src={kodyImg}
                alt="Kody - Scanify AI"
                className="w-72 sm:w-80 h-auto select-none pointer-events-none drop-shadow-xs"
              />
            </div>

            {/* Title matching Image 2 */}
            <h2 className="text-xl sm:text-2xl font-extrabold text-slate-900 tracking-tight mb-2">
              No notifications found!
            </h2>

            {/* Subtitle matching Image 2 */}
            <p className="text-xs sm:text-sm text-slate-500 max-w-lg mx-auto leading-relaxed">
              {debouncedSearch
                ? `No notifications found matching "${debouncedSearch}".`
                : hasActiveFilter
                  ? "No notifications found in the selected date range. Try clearing the filter."
                  : `Kody is keeping an eye out. We'll notify you when something arrives in ${currentTab.label.toLowerCase()}.`}
            </p>
          </div>
        ) : (
          /* Notification Cards List */
          data.notifications.map((n) => {
            const metadata = typeof n.metadata === 'string'
              ? (() => { try { return JSON.parse(n.metadata); } catch { return {}; } })()
              : (n.metadata || {});

            const isMismatch = Boolean(
              String(n.notification_type || '').includes('mismatch') ||
              String(n.notification_type || '').includes('2way') ||
              String(n.notification_type || '').includes('3way') ||
              String(n.notification_type || '').includes('matching') ||
              metadata.matching_type ||
              n.resolution_status
            );

            const rawDiscrepancies = Array.isArray(metadata.discrepancies) ? metadata.discrepancies : [];
            const discrepancies = rawDiscrepancies.length > 0
              ? rawDiscrepancies
              : (metadata.summary_reasons && Array.isArray(metadata.summary_reasons) && metadata.summary_reasons.length > 0)
                ? metadata.summary_reasons.map((r) => ({
                    field: 'Discrepancy',
                    type: 'Mismatch Reason',
                    item_description: r,
                    expected_value: 'Match per PO/GRN',
                    actual_value: 'Discrepancy detected',
                    difference: r,
                  }))
                : isMismatch
                  ? [{
                      field: metadata.po_number && metadata.po_number !== 'N/A' ? 'po_number' : 'document_reference',
                      type: metadata.overall_status || 'PO Not Found',
                      item_description: metadata.po_number && metadata.po_number !== 'N/A' ? `PO #${metadata.po_number}` : (n.message || 'Matching variance'),
                      expected_value: 'Registered Purchase Order in ERP / Registry',
                      actual_value: metadata.po_number && metadata.po_number !== 'N/A' ? `PO #${metadata.po_number} not found` : 'Missing Document Reference',
                      difference: metadata.overall_status || 'Missing Document Reference',
                    }]
                  : [];

            // Click to toggle dropdown breakdown table for 2-Way and 3-Way matching notifications (collapsed by default)
            const isExpanded = isMismatch && discrepancies.length > 0 && expandedDiscrepancyIds.includes(n.id);
            const resStatus = n.resolution_status || (isMismatch ? 'Pending' : null);

            const toggleExpand = (e) => {
              if (e) e.stopPropagation();
              setExpandedDiscrepancyIds(prev =>
                prev.includes(n.id) ? prev.filter(x => x !== n.id) : [...prev, n.id]
              );
            };

            return (
              <div
                key={n.id}
                onClick={() => handleNotificationClick(n)}
                className={`group bg-white rounded-xl border shadow-xs hover:shadow-md hover:border-blue-300 transition-all p-3 sm:px-4 sm:py-3 flex flex-col gap-2 cursor-pointer ${
                  selectedIds.includes(n.id)
                    ? 'border-blue-500 bg-blue-50/40 ring-1 ring-blue-500/20'
                    : n.is_read
                      ? 'border-slate-200/90'
                      : isMismatch
                        ? 'border-rose-200/80 bg-rose-50/[0.04]'
                        : 'border-blue-200/80 bg-blue-50/[0.03]'
                }`}
              >
                {/* Main Notification Row */}
                <div className="flex items-center gap-3.5 w-full">
                  {/* Left Selection Checkbox (Fixed slot, fades in on hover or when selected, zero layout shift) */}
                  <div
                    onClick={(e) => {
                      e.stopPropagation();
                      handleToggleSelect(n.id);
                    }}
                    className={`w-5 shrink-0 flex items-center justify-center cursor-pointer transition-opacity duration-150 ${
                      selectedIds.length > 0 || selectedIds.includes(n.id)
                        ? 'opacity-100'
                        : 'opacity-0 group-hover:opacity-100'
                    }`}
                    title={selectedIds.includes(n.id) ? "Deselect notification" : "Select notification"}
                  >
                    <input
                      type="checkbox"
                      checked={selectedIds.includes(n.id)}
                      onChange={() => {}}
                      className="w-4 h-4 rounded border-slate-300 text-blue-600 focus:ring-blue-500/20 cursor-pointer"
                    />
                  </div>

                  {/* Category Icon Container */}
                  <div className={`w-8 h-8 rounded-lg flex items-center justify-center border shrink-0 ${getTypeBg(n.notification_type)}`}>
                    {getTypeIcon(n.notification_type)}
                  </div>

                  {/* Main Information */}
                  <div className="flex-1 min-w-0 pr-2">
                    {/* Title Row */}
                    <div className="flex items-center gap-2 mb-1 flex-wrap">
                      <h3 className={`text-sm truncate group-hover:text-blue-600 transition-colors ${
                        n.is_read ? 'font-bold text-slate-800' : 'font-extrabold text-slate-900'
                      }`}>
                        {n.title}
                      </h3>
                      {!n.is_read && (
                        <span className="w-2 h-2 rounded-full bg-blue-600 shrink-0 animate-pulse" />
                      )}

                      {/* Matching Type Badge */}
                      {isMismatch && (
                        <span className="inline-flex items-center text-[10px] font-black uppercase px-2 py-0.5 rounded-md bg-purple-50 text-purple-700 border border-purple-200 shrink-0">
                          {metadata.matching_type || (n.notification_type?.includes('2way') ? '2-Way Matching' : '3-Way Matching')}
                        </span>
                      )}

                      {!isMismatch && (() => {
                        const pill = getWorkflowStatusPill(n.notification_type);
                        return pill ? (
                          <span className={`inline-flex items-center text-[10px] font-black uppercase px-2 py-0.5 rounded-md border shrink-0 ${pill.cls}`}>
                            {pill.label}
                          </span>
                        ) : null;
                      })()}

                      {/* Resolution Status Badge (only if resolved) */}
                      {resStatus === 'Resolved' && (
                        <span className="inline-flex items-center gap-1 text-[10px] font-bold px-2 py-0.5 rounded-full border shrink-0 bg-emerald-50 text-emerald-700 border-emerald-200">
                          <CheckCircle2 size={11} className="text-emerald-600" />
                          <span>Resolved</span>
                        </span>
                      )}
                    </div>

                    {/* Message & Document / Cabinet Tag Chips on the SAME ROW */}
                    <div className="flex items-center gap-2.5 flex-wrap">
                      <p className="text-xs text-slate-600 leading-normal">
                        {n.message}
                      </p>

                      {n.cabinet_name && (
                        <span className="inline-flex items-center gap-1 text-[11px] font-semibold px-2 py-0.5 rounded-md bg-slate-100 text-slate-700 border border-slate-200/80 shrink-0">
                          <span className="truncate max-w-[160px]">{n.cabinet_name}</span>
                        </span>
                      )}

                      {n.document_name && (
                        <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold px-2 py-0.5 rounded-md bg-blue-50 text-blue-700 border border-blue-200/60 hover:bg-blue-100/70 transition-colors shrink-0">
                          <FileText size={12} className="text-blue-500" />
                          <span className="truncate max-w-[260px]">{n.document_name}</span>
                        </span>
                      )}

                      {metadata.po_number && metadata.po_number !== 'N/A' && (
                        <span className="inline-flex items-center gap-1 text-[11px] font-semibold px-2 py-0.5 rounded-md bg-slate-100 text-slate-700 border border-slate-200 shrink-0">
                          <span className="text-slate-400">PO:</span> #{metadata.po_number}
                        </span>
                      )}

                      {metadata.grn_number && metadata.grn_number !== 'N/A' && (
                        <span className="inline-flex items-center gap-1 text-[11px] font-semibold px-2 py-0.5 rounded-md bg-indigo-50 text-indigo-700 border border-indigo-200/60 shrink-0">
                          <span className="text-indigo-400">GRN:</span> #{metadata.grn_number}
                        </span>
                      )}

                      {metadata.vendor_name && (
                        <span className="inline-flex items-center gap-1 text-[11px] font-medium px-2 py-0.5 rounded-md bg-slate-50 text-slate-600 border border-slate-200/60 shrink-0">
                          <span className="text-slate-400">Vendor:</span> {metadata.vendor_name}
                        </span>
                      )}

                      {n.resolved_by && resStatus === 'Resolved' && (
                        <span className="inline-flex items-center gap-1 text-[11px] font-semibold px-2 py-0.5 rounded-md bg-emerald-50 text-emerald-700 border border-emerald-200/80 shrink-0">
                          Resolved by {n.resolved_by} {n.corrective_action ? `• ${n.corrective_action}` : ''}
                        </span>
                      )}
                    </div>
                  </div>

                  {/* Right Side: Action Buttons */}
                  <div className="flex items-center gap-2 sm:gap-2.5 shrink-0 self-center pl-2">
                    <span className="text-[11px] sm:text-xs font-medium text-slate-400 whitespace-nowrap">
                      {formatRelativeTime(n.created_at)}
                    </span>

                    {/* Mismatch-specific Quick Actions */}
                    {isMismatch && (
                      <div className="flex items-center gap-1 shrink-0">
                        {n.action_url && (
                          <button
                            type="button"
                            onClick={(e) => handleNavigateToMatch(e, n)}
                            className="px-2.5 py-1 text-[11px] font-bold rounded-lg bg-blue-50 hover:bg-blue-100 text-blue-700 border border-blue-200 transition-colors flex items-center gap-1 shrink-0 cursor-pointer"
                            title="Direct Navigation to Matching Record"
                          >
                            <ExternalLink size={12} />
                            <span>View Match</span>
                          </button>
                        )}

                        {discrepancies.length > 0 && (
                          <button
                            type="button"
                            onClick={toggleExpand}
                            className="p-1 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100 transition-colors cursor-pointer"
                            title={isExpanded ? "Collapse Details" : "Inspect Discrepancies"}
                          >
                            {isExpanded ? <ChevronUp size={15} /> : <ChevronDown size={15} />}
                          </button>
                        )}
                      </div>
                    )}

                    <div className="flex items-center gap-0.5 sm:gap-1 opacity-70 group-hover:opacity-100 transition-opacity">
                      {/* Star / Important Button */}
                      <button
                        onClick={(e) => handleToggleStar(e, n.id)}
                        title={n.is_starred ? 'Remove from Important' : 'Mark as Important'}
                        className={`p-1.5 rounded-lg hover:bg-slate-100 transition-colors cursor-pointer ${
                          n.is_starred ? 'text-amber-500' : 'text-slate-400 hover:text-amber-500'
                        }`}
                      >
                        <Star size={16} className={n.is_starred ? 'fill-amber-500' : ''} />
                      </button>

                      {/* Read / Unread Toggle */}
                      {n.is_read ? (
                        <button
                          onClick={(e) => handleMarkUnread(e, n.id)}
                          title="Read (click to mark as unread)"
                          className="p-1.5 text-blue-600 hover:text-blue-700 hover:bg-blue-50 rounded-lg transition-colors cursor-pointer"
                        >
                          <CheckCheck size={16} />
                        </button>
                      ) : (
                        <button
                          onClick={(e) => handleMarkRead(e, n.id)}
                          title="Unread (click to mark as read)"
                          className="p-1.5 text-blue-600 hover:text-blue-700 hover:bg-blue-50 rounded-lg transition-colors cursor-pointer"
                        >
                          <Mail size={16} />
                        </button>
                      )}
                    </div>
                  </div>
                </div>

                {/* Expandable Discrepancy Breakdown Section */}
                {isExpanded && discrepancies.length > 0 && (
                  <div
                    onClick={(e) => e.stopPropagation()}
                    className="mt-1 pt-2.5 border-t border-slate-100 text-xs w-full animate-in fade-in duration-150"
                  >
                    <div className="bg-slate-50 border border-slate-200/80 rounded-xl overflow-hidden">
                      <div className="px-3 py-2 bg-slate-100/70 border-b border-slate-200 text-slate-700 font-bold text-[11px] flex items-center justify-between">
                        <span>Itemized Discrepancy Breakdown ({discrepancies.length})</span>
                        <span className="text-[10px] text-slate-500 font-semibold">
                          Tolerances: Price {metadata.tolerances_applied?.price_tolerance_pct ?? 0}%, Qty {metadata.tolerances_applied?.quantity_tolerance_pct ?? 0}%, Amt {metadata.tolerances_applied?.amount_tolerance_pct ?? 0}%
                        </span>
                      </div>
                      <div className="overflow-x-auto">
                        <table className="w-full text-left border-collapse text-xs">
                          <thead>
                            <tr className="border-b border-slate-200/80 text-[10px] uppercase font-bold text-slate-500 bg-white">
                              <th className="py-1.5 px-3">Item / Field</th>
                              <th className="py-1.5 px-3">Discrepancy Type</th>
                              <th className="py-1.5 px-3">Expected (PO/GRN)</th>
                              <th className="py-1.5 px-3">Actual (Invoice)</th>
                              <th className="py-1.5 px-3">Variance / Diff</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-slate-100">
                            {discrepancies.map((d, i) => (
                              <tr key={i} className="hover:bg-white/80">
                                <td className="py-1.5 px-3 font-semibold text-slate-800">
                                  {d.line_num ? `Line ${d.line_num}: ` : ''}{d.item_description || d.field}
                                </td>
                                <td className="py-1.5 px-3">
                                  <span className="text-[10px] font-bold px-1.5 py-0.5 rounded bg-rose-50 text-rose-700 border border-rose-200">
                                    {d.type}
                                  </span>
                                </td>
                                <td className="py-1.5 px-3 font-medium text-slate-600">
                                  {typeof d.expected_value === 'number' ? d.expected_value.toLocaleString('en-IN') : String(d.expected_value || '—')}
                                </td>
                                <td className="py-1.5 px-3 font-bold text-rose-600">
                                  {typeof d.actual_value === 'number' ? d.actual_value.toLocaleString('en-IN') : String(d.actual_value || '—')}
                                </td>
                                <td className="py-1.5 px-3 font-bold text-slate-700">
                                  {d.difference || '—'}
                                </td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    </div>
                  </div>
                )}
              </div>
            );
          })
        )}
      </div>

      {/* ── Fixed Bottom Pagination Bar ───────────────────────────────────── */}
      <div className="shrink-0 bg-white/95 backdrop-blur-md border border-slate-200/80 rounded-2xl p-3 sm:px-4 sm:py-3 flex flex-col sm:flex-row items-center justify-between gap-3 shadow-xs mt-3">
        <div className="text-xs text-slate-500 font-semibold">
          Showing {startItem}-{endItem} of {data.total || 0} Results
        </div>

        <div className="flex items-center gap-2">
          {/* Items Per Page Selector with Custom App Dropdown */}
          <div className="flex items-center gap-1.5 text-xs text-slate-500 font-medium mr-2">
            <span>Show</span>
            <ScanifyDropdown
              value={limit}
              onChange={(val) => {
                const newLimit = Number(val);
                setLimit(newLimit);
                setPage(1);
                setSelectedIds([]);
                try {
                  localStorage.setItem('notifications_limit', String(newLimit));
                } catch {
                  // ignore
                }
              }}
              options={[
                { value: 10, label: '10' },
                { value: 25, label: '25' },
                { value: 50, label: '50' },
              ]}
              menuPlacement="top"
              size="sm"
              className="w-18"
            />
            <span>per page</span>
          </div>

          {/* Pagination Controls */}
          <div className="flex items-center gap-1">
            <button
              onClick={() => { setPage(1); setSelectedIds([]); }}
              disabled={page <= 1}
              title="First Page"
              className="p-1.5 rounded-lg border border-slate-200/80 text-slate-600 hover:bg-slate-50 disabled:opacity-30 disabled:cursor-not-allowed transition-all cursor-pointer"
            >
              <ChevronsLeft size={15} />
            </button>
            <button
              onClick={() => { setPage(p => Math.max(1, p - 1)); setSelectedIds([]); }}
              disabled={page <= 1}
              title="Previous Page"
              className="p-1.5 rounded-lg border border-slate-200/80 text-slate-600 hover:bg-slate-50 disabled:opacity-30 disabled:cursor-not-allowed transition-all cursor-pointer"
            >
              <ChevronLeft size={15} />
            </button>
            <span className="text-xs font-bold text-slate-700 px-2.5">
              Page {page} of {totalPages}
            </span>
            <button
              onClick={() => { setPage(p => Math.min(totalPages, p + 1)); setSelectedIds([]); }}
              disabled={page >= totalPages}
              title="Next Page"
              className="p-1.5 rounded-lg border border-slate-200/80 text-slate-600 hover:bg-slate-50 disabled:opacity-30 disabled:cursor-not-allowed transition-all cursor-pointer"
            >
              <ChevronRight size={15} />
            </button>
            <button
              onClick={() => { setPage(totalPages); setSelectedIds([]); }}
              disabled={page >= totalPages}
              title="Last Page"
              className="p-1.5 rounded-lg border border-slate-200/80 text-slate-600 hover:bg-slate-50 disabled:opacity-30 disabled:cursor-not-allowed transition-all cursor-pointer"
            >
              <ChevronsRight size={15} />
            </button>
          </div>
        </div>
      </div>

      {/* Filter Modal (Image 2 UI style with inside filter options intact) */}
      {isFilterModalOpen && (
        <div className="fixed inset-0 z-[200] flex items-center justify-center bg-slate-900/40 backdrop-blur-sm p-4">
          <div className="bg-white rounded-xl shadow-2xl w-full max-w-[480px] relative animate-in fade-in zoom-in-95 duration-200">
            {/* Header: matches Image 2 styling */}
            <div className="flex items-center justify-between px-6 py-4 bg-primary-800 text-white rounded-t-xl">
              <h3 className="text-sm font-bold tracking-tight">Notification Filters</h3>
              <button
                type="button"
                onClick={() => setIsFilterModalOpen(false)}
                className="text-white/70 hover:text-white transition-colors cursor-pointer"
              >
                <X size={18} />
              </button>
            </div>

            {/* Body: inside filters intact */}
            <div className="p-6 space-y-4 relative z-20">
              {/* Optional time checkbox */}
              <div>
                <label className="flex items-center gap-2 text-xs font-bold text-slate-700 cursor-pointer w-max">
                  <input
                    type="checkbox"
                    checked={includeTime}
                    onChange={(e) => setIncludeTime(e.target.checked)}
                    className="rounded border-slate-300 text-primary-800 focus:ring-primary-800 cursor-pointer"
                  />
                  Filter by specific time
                </label>
              </div>

              {/* Date Range inputs */}
              <div className="space-y-1.5">
                <span className="text-[11px] font-bold text-slate-700 uppercase tracking-wider block">
                  Select Date Range
                </span>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                  <div>
                    <label className="block text-[11px] font-bold text-slate-500 mb-1 uppercase tracking-wider">
                      Start Date {includeTime && '& Time'}
                    </label>
                    <input
                      type={includeTime ? "datetime-local" : "date"}
                      value={tempStartDate}
                      onChange={e => setTempStartDate(e.target.value)}
                      className="w-full px-3 py-2 border border-slate-200 rounded-lg text-xs font-semibold outline-none focus:ring-2 focus:ring-primary-800/20 focus:border-primary-800 uppercase cursor-pointer bg-white"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-bold text-slate-500 mb-1 uppercase tracking-wider">
                      End Date {includeTime && '& Time'}
                    </label>
                    <input
                      type={includeTime ? "datetime-local" : "date"}
                      value={tempEndDate}
                      onChange={e => setTempEndDate(e.target.value)}
                      className="w-full px-3 py-2 border border-slate-200 rounded-lg text-xs font-semibold outline-none focus:ring-2 focus:ring-primary-800/20 focus:border-primary-800 uppercase cursor-pointer bg-white"
                    />
                  </div>
                </div>
              </div>

              {/* Notification Type & Category with Custom ScanifyDropdown */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5 pt-3 border-t border-slate-100">
                {/* Notification Type */}
                <div>
                  <label className="block text-[11px] font-bold text-slate-700 mb-1.5 uppercase tracking-wider">
                    Notification Type
                  </label>
                  <ScanifyDropdown
                    value={tempFilterType}
                    onChange={setTempFilterType}
                    options={[
                      { value: '', label: 'All Types' },
                      { value: 'fraud_high_risk', label: 'Fraud High Risk' },
                      { value: 'low_confidence', label: 'Low Extraction Confidence' },
                      { value: 'matching_mismatch', label: 'Matching Mismatches' },
                      { value: '2-Way Match', label: '2-Way Matching' },
                      { value: '3-Way Match', label: '3-Way Matching' },
                      { value: 'Workflow Completed', label: 'Workflow Completed' },
                      { value: 'Workflow Approved', label: 'Workflow Approved' },
                      { value: 'Approval Pending', label: 'Approval Pending' },
                      { value: 'Document Expiring', label: 'Document Expiring' },
                      { value: 'Document Expired', label: 'Document Expired' },
                      { value: 'Version Created', label: 'Version Created' },
                      { value: 'Retention Auto Trash', label: 'Retention Auto Trash' },
                    ]}
                    placeholder="All Types"
                  />
                </div>

                {/* Category */}
                <div>
                  <label className="block text-[11px] font-bold text-slate-700 mb-1.5 uppercase tracking-wider">
                    Category
                  </label>
                  <ScanifyDropdown
                    value={tempCategory}
                    onChange={setTempCategory}
                    options={[
                      { value: 'all', label: 'All Notifications' },
                      { value: 'fraud_risk', label: 'Fraud High Risk Only' },
                      { value: 'low_confidence', label: 'Low Confidence Only' },
                      { value: 'mismatches', label: 'Mismatches Only' },
                      { value: 'unread', label: 'Unread Only' },
                      { value: 'read', label: 'Read Only' },
                      { value: 'starred', label: 'Important Only' },
                    ]}
                    placeholder="All Notifications"
                  />
                </div>
              </div>

              {/* Resolution Status Filter */}
              <div className="pt-2">
                <label className="block text-[11px] font-bold text-slate-700 mb-1.5 uppercase tracking-wider">
                  Mismatch Resolution Status
                </label>
                <ScanifyDropdown
                  value={tempResolutionStatus}
                  onChange={setTempResolutionStatus}
                  options={[
                    { value: '', label: 'All Resolution States' },
                    { value: 'Pending', label: 'Pending Only' },
                    { value: 'In Progress', label: 'In Progress Only' },
                    { value: 'Resolved', label: 'Resolved Only' },
                  ]}
                  placeholder="All Resolution States"
                />
              </div>
            </div>

            {/* Footer matching Image 2 styling */}
            <div className="px-6 py-4 bg-slate-50 border-t border-slate-200 flex items-center justify-between rounded-b-xl relative z-10">
              <div>
                {(tempStartDate || tempEndDate || tempFilterType || tempResolutionStatus || (tempCategory && tempCategory !== 'all')) ? (
                  <button
                    type="button"
                    onClick={() => {
                      setTempStartDate('');
                      setTempEndDate('');
                      setTempFilterType('');
                      setTempResolutionStatus('');
                      setTempCategory('all');
                    }}
                    className="text-xs font-bold text-rose-600 hover:text-rose-700 transition-colors cursor-pointer flex items-center gap-1.5"
                  >
                    <RotateCcw size={12} />
                    Reset
                  </button>
                ) : <span />}
              </div>
              <div className="flex items-center gap-3">
                <button
                  type="button"
                  onClick={() => setIsFilterModalOpen(false)}
                  className="px-4 py-2 text-sm font-bold text-slate-600 hover:bg-slate-200 rounded-lg transition-colors cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={handleApplyFilter}
                  className="px-4 py-2 text-sm font-bold text-white bg-primary-800 hover:bg-primary-900 rounded-lg transition-colors shadow-sm cursor-pointer"
                >
                  Apply
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Mismatch Resolution Modal */}
      <MismatchResolutionModal
        isOpen={Boolean(resolutionModalNotif)}
        onClose={() => setResolutionModalNotif(null)}
        notification={resolutionModalNotif}
        onSaved={() => {
          fetchNotifications();
          fetchCounts();
        }}
      />

      {/* Confirmation Dialog for Single Delete, Bulk Delete, and Clear All */}
      <ConfirmDialog
        open={confirmDialog.open}
        title={confirmDialog.title}
        message={confirmDialog.message}
        tone={confirmDialog.tone || 'danger'}
        confirmLabel={confirmDialog.confirmLabel || 'Delete'}
        onConfirm={confirmDialog.onConfirm}
        onCancel={() => setConfirmDialog(prev => ({ ...prev, open: false }))}
      />
    </div>
  );
}
