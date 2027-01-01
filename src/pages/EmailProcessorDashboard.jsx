import { useEffect, useState, useMemo, useRef } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Mail,
  CheckCircle2,
  Clock,
  AlertCircle,
  RefreshCw,
  FileText,
  Paperclip,
  Lock,
  TrendingUp,
  BarChart3,
  PieChart as PieIcon,
  Users,
  Loader2,
  ExternalLink,
  LayoutDashboard,
  List,
  Key,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ChevronsLeft,
  ChevronsRight,
  MousePointerClick,
  Calendar,
  Check,
  Filter,
  X,
  Gauge,
  Activity,
  ShieldCheck,
  XCircle,
  HelpCircle,
  Upload,
  Unlock,
  Copy,
  Trash2,
  CheckCheck,
  MailCheck,
  Layers,
  FolderCog
} from 'lucide-react';
import {
  ResponsiveContainer,
  AreaChart,
  Area,
  XAxis,
  YAxis,
  Tooltip,
  CartesianGrid,
  PieChart,
  Pie,
  Cell
} from 'recharts';
import APIbridge from '../services/APIbridge';
import gmailLogo from '../assets/logos/gmail.svg';
import outlookLogo from '../assets/logos/outlook.svg';
import zohomailLogo from '../assets/logos/zohomail.svg';

const PIE_COLORS = ['#10b981', '#0ea5e9', '#f59e0b', '#6366f1', '#ec4899', '#8b5cf6'];

const renderCustomizedLabel = ({ cx, cy, midAngle, innerRadius, outerRadius, percent }) => {
  if (!percent || percent < 0.02) return null;
  const RADIAN = Math.PI / 180;
  const radius = innerRadius + (outerRadius - innerRadius) * 0.5;
  const x = cx + radius * Math.cos(-midAngle * RADIAN);
  const y = cy + radius * Math.sin(-midAngle * RADIAN);

  return (
    <text
      x={x}
      y={y}
      fill="white"
      textAnchor="middle"
      dominantBaseline="central"
      className="text-[11px] font-black pointer-events-none drop-shadow"
    >
      {`${(percent * 100).toFixed(1)}%`}
    </text>
  );
};

function formatBytes(bytes) {
  if (!bytes) return '0 KB';
  const kb = bytes / 1024;
  if (kb < 1024) return `${kb.toFixed(1)} KB`;
  return `${(kb / 1024).toFixed(2)} MB`;
}

function senderName(raw) {
  if (!raw) return 'Unknown';
  const m = raw.match(/^(.+?)\s*</);
  return m ? m[1].trim().replace(/^"|"$/g, '') : raw.split('@')[0];
}

function formatDate(str) {
  if (!str) return '—';
  try {
    const d = new Date(str);
    if (isNaN(d.getTime())) return str;
    return d.toLocaleString('en-US', { month: 'short', day: 'numeric', year: 'numeric', hour: '2-digit', minute: '2-digit' });
  } catch { return str; }
}

function getLocalDateKey(date) {
  if (!date) return '';
  const d = new Date(date);
  if (isNaN(d.getTime())) return '';
  const year = d.getFullYear();
  const month = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

// ─── Custom Dropdown ────────────────────────────────────────────────────────
const CustomDropdown = ({ options, value, onChange, placeholder }) => {
  const [isOpen, setIsOpen] = useState(false);
  const dropdownRef = useRef(null);

  useEffect(() => {
    const handleClickOutside = (event) => {
      if (dropdownRef.current && !dropdownRef.current.contains(event.target)) {
        setIsOpen(false);
      }
    };
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, []);

  const selectedOption = options.find(opt => String(opt.value) === String(value));

  return (
    <div className="relative" ref={dropdownRef}>
      <button
        onClick={() => setIsOpen(!isOpen)}
        className="flex items-center justify-between w-[135px] h-9 px-2.5 bg-white border border-slate-200 rounded-xl text-xs font-semibold text-slate-700 hover:border-slate-300 focus:outline-none focus:ring-2 focus:ring-primary-500/20 shadow-sm transition-all"
      >
        <span className="truncate mr-1.5">{selectedOption ? selectedOption.label : placeholder}</span>
        <ChevronDown size={16} className={`text-slate-400 transition-transform ${isOpen ? 'rotate-180' : ''}`} />
      </button>

      {isOpen && (
        <div className="absolute top-full left-0 mt-1.5 w-full bg-white border border-slate-200 rounded-xl shadow-lg z-50 overflow-hidden animate-in fade-in slide-in-from-top-2 duration-200">
          <div className="max-h-[240px] overflow-y-auto p-1">
            {options.map(opt => (
              <button
                key={opt.value}
                onClick={() => {
                  onChange(opt.value);
                  setIsOpen(false);
                }}
                className={`w-full text-left px-3 py-2.5 rounded-lg text-sm font-medium transition-colors flex items-center justify-between ${
                  String(value) === String(opt.value) ? 'bg-primary-50 text-primary-700' : 'hover:bg-slate-50 text-slate-700'
                }`}
              >
                <span className="truncate">{opt.label}</span>
                {String(value) === String(opt.value) && <Check size={14} className="flex-shrink-0" />}
              </button>
            ))}
          </div>
        </div>
      )}
    </div>
  );
};

// ─── Stats Card (Matching Scanify Main Dashboard UI) ────────────────────────
function StatsCard({ title, icon: Icon, value, unit, subtitle, onClick, colorClass = 'text-blue-600 bg-blue-50 border border-blue-100/50' }) {
  return (
    <div
      onClick={onClick}
      className={`rounded-xl border border-slate-200/60 bg-white p-4 sm:p-5 shadow-[0_2px_8px_rgba(148,163,184,0.05)] hover:border-slate-300 hover:shadow-lg hover:shadow-slate-200/40 transition-all duration-200 flex flex-col justify-between h-full min-h-[135px] overflow-hidden select-none ${onClick ? 'cursor-pointer' : ''}`}
    >
      <div className="flex items-center justify-between gap-2 shrink-0 min-w-0">
        <span className="text-xs font-black uppercase tracking-wider text-slate-500 leading-snug line-clamp-2" title={title}>
          {title}
        </span>
        {Icon && (
          <div className={`flex h-9 w-9 sm:h-10 sm:w-10 shrink-0 items-center justify-center rounded-xl ${colorClass}`}>
            <Icon size={18} strokeWidth={2.2} />
          </div>
        )}
      </div>
      <div className="mt-2 sm:mt-3 shrink-0 min-w-0">
        <div className="flex items-baseline gap-1.5 min-w-0">
          <span className="text-2xl sm:text-3xl font-black text-slate-800 tracking-tight shrink-0">
            {typeof value === 'number' ? value.toLocaleString() : value}
          </span>
          {unit && <span className="text-xs font-bold text-slate-500 truncate min-w-0">{unit}</span>}
        </div>
        {subtitle && <p className="mt-1 text-[11px] text-slate-500 font-bold truncate min-w-0" title={subtitle}>{subtitle}</p>}
      </div>
    </div>
  );
}

export default function EmailProcessorDashboard() {
  const navigate = useNavigate();
  const [mailProvider, setMailProvider] = useState(() => localStorage.getItem('email_processor_provider') || 'gmail');
  const [accounts, setAccounts] = useState([]);
  const [selectedAccount, setSelectedAccount] = useState('');
  const [timeRange, setTimeRange] = useState('all'); // '7d' | '30d' | 'all'
  const [loading, setLoading] = useState(true);
  const [syncing, setSyncing] = useState(false);
  const [syncNotice, setSyncNotice] = useState(null);
  const [emails, setEmails] = useState([]);
  const [totalEmailsCount, setTotalEmailsCount] = useState(0);

  // Sync provider selection with localStorage
  const handleProviderChange = (prov) => {
    setMailProvider(prov);
    localStorage.setItem('email_processor_provider', prov);
    setSelectedAccount('');
  };

  // Load Accounts
  useEffect(() => {
    let cancelled = false;
    async function fetchAccounts() {
      try {
        let res;
        if (mailProvider === 'gmail') res = await APIbridge.getGmailAccounts();
        else if (mailProvider === 'outlook') res = await APIbridge.getOutlookAccounts();
        else if (mailProvider === 'zohomail') res = await APIbridge.getZohoMailAccounts();

        if (cancelled) return;
        const list = Array.isArray(res) ? res : (res?.accounts || []);
        setAccounts(list);
        if (list.length > 0) {
          setSelectedAccount(prev => {
            if (!prev || !list.some(acc => String(acc.id) === String(prev))) {
              return list[0].id;
            }
            return prev;
          });
        } else {
          setSelectedAccount('');
        }
      } catch (err) {
        console.error('Failed to load accounts', err);
      }
    }

    fetchAccounts();
    return () => {
      cancelled = true;
    };
  }, [mailProvider]);

  const [refreshKey, setRefreshKey] = useState(0);

  // Live auto-refresh polling every 20 seconds
  useEffect(() => {
    const interval = setInterval(() => {
      setRefreshKey(k => k + 1);
    }, 20000);
    return () => clearInterval(interval);
  }, []);

  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');
  const [tempStartDate, setTempStartDate] = useState('');
  const [tempEndDate, setTempEndDate] = useState('');
  const [includeTime, setIncludeTime] = useState(false);
  const [isFilterModalOpen, setIsFilterModalOpen] = useState(false);

  const handleApplyFilter = () => {
    let s = tempStartDate ? tempStartDate.trim() : '';
    let e = tempEndDate ? tempEndDate.trim() : '';
    if (s && e && s > e) {
      const tmp = s;
      s = e;
      e = tmp;
    }
    setStartDate(s);
    setEndDate(e);
    if (s || e) {
      setTimeRange('custom');
    } else {
      setTimeRange('all');
    }
    setIsFilterModalOpen(false);
  };

  const handleClearFilter = () => {
    setStartDate('');
    setEndDate('');
    setTempStartDate('');
    setTempEndDate('');
    setTimeRange('all');
    setIsFilterModalOpen(false);
  };

  // 7-day flow pagination & sender table filter
  const [flowWeekOffset, setFlowWeekOffset] = useState(0); // 0 = current week ending today
  const [selectedFlowDay, setSelectedFlowDay] = useState(null);
  const [selectedSenderFilter, setSelectedSenderFilter] = useState(null);
  const [currentPage, setCurrentPage] = useState(1);
  const pageSize = 10;
  const tableRef = useRef(null);

  useEffect(() => {
    setCurrentPage(1);
  }, [selectedSenderFilter, timeRange, startDate, endDate]);

  const handleSenderClick = (senderName) => {
    if (selectedSenderFilter === senderName) {
      setSelectedSenderFilter(null);
    } else {
      setSelectedSenderFilter(senderName);
      setTimeout(() => {
        tableRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
      }, 80);
    }
  };

  // Load Emails Data for Dashboard Analytics
  useEffect(() => {
    let cancelled = false;

    async function fetchEmails() {
      if (!selectedAccount) {
        if (!cancelled) {
          setEmails([]);
          setTotalEmailsCount(0);
          setLoading(false);
        }
        return;
      }

      try {
        let start = '';
        let end = '';
        if (timeRange === 'custom') {
          start = startDate;
          end = endDate;
        } else if (timeRange === '7d') {
          const d = new Date();
          d.setDate(d.getDate() - 7);
          start = getLocalDateKey(d);
        } else if (timeRange === '30d') {
          const d = new Date();
          d.setDate(d.getDate() - 30);
          start = getLocalDateKey(d);
        }

        let res;
        if (mailProvider === 'gmail') res = await APIbridge.getGmailMessages(1, 300, '', selectedAccount, '', start, end);
        else if (mailProvider === 'outlook') res = await APIbridge.getOutlookMessages(1, 300, '', selectedAccount, '', start, end);
        else if (mailProvider === 'zohomail') res = await APIbridge.getZohoMailMessages(1, 300, '', selectedAccount, '', start, end);

        if (!cancelled) {
          setEmails(res?.messages || []);
          setTotalEmailsCount(res?.total || (res?.messages || []).length);
          setLoading(false);
        }
      } catch (err) {
        if (!cancelled) {
          console.error('Failed to fetch messages for dashboard', err);
          setEmails([]);
          setLoading(false);
        }
      }
    }

    fetchEmails();
    return () => {
      cancelled = true;
    };
  }, [selectedAccount, mailProvider, timeRange, startDate, endDate, refreshKey]);

  // Trigger manual sync
  const handleSync = async () => {
    if (!selectedAccount || syncing) return;
    setSyncing(true);
    setSyncNotice(null);
    try {
      let res;
      if (mailProvider === 'gmail') res = await APIbridge.triggerGmailSync(selectedAccount);
      else if (mailProvider === 'outlook') res = await APIbridge.triggerOutlookSync(selectedAccount);
      else if (mailProvider === 'zohomail') res = await APIbridge.triggerZohoMailSync(selectedAccount);

      setSyncNotice({
        type: 'success',
        msg: `Sync completed! Found ${res?.emails_found || 0} emails with ${res?.attachments_extracted || 0} attachments.`
      });
      setRefreshKey(k => k + 1);
    } catch (err) {
      setSyncNotice({
        type: 'error',
        msg: APIbridge.getError(err) || 'Sync failed. Please verify mailbox credentials.'
      });
    } finally {
      setSyncing(false);
    }
  };

  // Compute Dashboard Statistics & Chart Aggregations
  const stats = useMemo(() => {
    let totalEmails = totalEmailsCount || emails.length;
    let withAttachments = 0;
    let withoutAttachments = 0;
    let totalAttachments = 0;
    let totalBytes = 0;

    let pushedCount = 0;
    let uploadedCount = 0;
    let unlockedCount = 0;
    let lockedCount = 0;
    let failedCount = 0;
    let duplicateCount = 0;
    let cabinetDeletedCount = 0;
    let pendingCount = 0;

    const fileTypeMap = {};
    const senderMap = {};
    const dateMap = {};

    emails.forEach(email => {
      const items = email.items || email.attachments || [];
      const hasAtt = email.has_attachments || (email.attachment_count && email.attachment_count > 0) || items.some(i => i.item_type !== 'body');

      if (hasAtt) {
        withAttachments++;
      } else {
        withoutAttachments++;
      }

      const emailIsPushed = email.push_status === 'pushed' || (email.pushed_count && email.pushed_count > 0) || (email.push_count && email.push_count > 0);
      if (emailIsPushed) {
        uploadedCount++;
      }

      // Process items/attachments
      items.forEach(item => {
        totalAttachments++;
        if (item.file_size) totalBytes += Number(item.file_size) || 0;

        const isLocked = item.security_status === 'PASSWORD_PROTECTED' || item.security_status === 'INVALID_PASSWORD' || (item.is_encrypted && !item.is_unlocked) || item.is_password_protected;
        const isUnlocked = item.security_status === 'DECRYPTED' || (item.is_encrypted && item.is_unlocked);
        const isPushed = (item.pushed_count && item.pushed_count > 0) || item.push_status === 'pushed' || item.replacement_status === 'COMPLETED';
        const isFailed = item.replacement_status === 'FAILED' || item.push_status === 'failed';
        const isDup = Boolean(item.is_global_duplicate && !item.pushed_count);
        const isDeleted = Boolean(item.is_cabinet_deleted);

        if (isPushed) pushedCount++;
        if (isLocked) lockedCount++;
        if (isUnlocked) unlockedCount++;
        if (isFailed) failedCount++;
        if (isDup) duplicateCount++;
        if (isDeleted) cabinetDeletedCount++;
        if (!isPushed && !isFailed && !isDeleted && !isDup && !isLocked) pendingCount++;

        const ext = (item.file_type || item.file_name?.split('.').pop() || 'file').toLowerCase();
        fileTypeMap[ext] = (fileTypeMap[ext] || 0) + 1;
      });

      // Senders
      const sender = senderName(email.sender || email.from_name || email.from_address);
      senderMap[sender] = (senderMap[sender] || 0) + 1;

      // Chronological Date timeline (Incoming Emails & Documents)
      const rawDate = email.email_date || email.received_at || email.date || email.created_at;
      if (rawDate) {
        const d = new Date(rawDate);
        if (!isNaN(d.getTime())) {
          const dateKey = d.toISOString().split('T')[0];
          const displayLabel = d.toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
          if (!dateMap[dateKey]) {
            dateMap[dateKey] = {
              sortKey: d.getTime(),
              date: displayLabel,
              emails: 0,
              documents: 0
            };
          }
          dateMap[dateKey].emails += 1;
          dateMap[dateKey].documents += (items.length || Number(email.attachment_count) || 0);
        }
      }
    });

    if (totalAttachments === 0 && emails.length > 0) {
      emails.forEach(email => {
        totalAttachments += Number(email.attachment_count) || 0;
      });
    }

    if (uploadedCount === 0 && pushedCount > 0) {
      uploadedCount = pushedCount;
    }

    // Classification Gate numbers
    const gateTrue = pushedCount || uploadedCount;
    const gateFalse = lockedCount + duplicateCount + failedCount + cabinetDeletedCount;
    const gateNotAttempted = Math.max(0, (totalAttachments || totalEmails) - gateTrue - gateFalse);

    // ── Safe Local Date Formatter (Prevents UTC toISOString timezone day shifts) ──
    const getLocalDateKey = (date) => {
      if (!date) return '';
      const d = new Date(date);
      if (isNaN(d.getTime())) return '';
      const year = d.getFullYear();
      const month = String(d.getMonth() + 1).padStart(2, '0');
      const day = String(d.getDate()).padStart(2, '0');
      return `${year}-${month}-${day}`;
    };

    const formatDMY = (dt) => {
      const d = String(dt.getDate()).padStart(2, '0');
      const m = String(dt.getMonth() + 1).padStart(2, '0');
      const y = dt.getFullYear();
      return `${d}-${m}-${y}`;
    };

    const targetDayStr = startDate ? startDate.split('T')[0] : (endDate ? endDate.split('T')[0] : '');
    const isSingleDay = Boolean(targetDayStr && (!endDate || !startDate || startDate.split('T')[0] === endDate.split('T')[0]));
    const isMultiDayFilter = Boolean(startDate && endDate && startDate.split('T')[0] !== endDate.split('T')[0]);

    let weekDays = [];
    let flowRangeLabel = '';
    let isHourly = false;

    if (isSingleDay) {
      // User filtered a single day (e.g. 2026-10-30): show 1-hour resolution across all 24 hours
      isHourly = true;
      const hours = Array.from({ length: 24 }, (_, i) => i);
      const parts = targetDayStr.split('-');
      const targetDate = new Date(Number(parts[0]), Number(parts[1]) - 1, Number(parts[2]));
      flowRangeLabel = `${formatDMY(targetDate)} (Hourly)`;

      weekDays = hours.map(h => {
        const label = h === 0 ? '12 AM' : h === 12 ? '12 PM' : h > 12 ? `${h - 12} PM` : `${h} AM`;
        const nextH = (h + 1) % 24;
        const nextLabel = nextH === 0 ? '12 AM' : nextH === 12 ? '12 PM' : nextH > 12 ? `${nextH - 12} PM` : `${nextH} AM`;
        const timeRange = `${label} - ${nextLabel}`;
        let dayEmails = 0;
        let dayPushed = 0;
        let dayPending = 0;

        emails.forEach(email => {
          const rawDate = email.email_date || email.received_at || email.date || email.created_at;
          if (!rawDate) return;
          const d = new Date(rawDate);
          if (isNaN(d.getTime())) return;
          if (getLocalDateKey(d) === targetDayStr) {
            const eh = d.getHours();
            if (eh === h) {
              dayEmails += 1;
              const items = email.items || email.attachments || [];
              const emailIsPushed = email.push_status === 'pushed' || (email.pushed_count && email.pushed_count > 0) || (email.push_count && email.push_count > 0);

              if (items.length > 0) {
                items.forEach(item => {
                  const isPushed = (item.pushed_count && item.pushed_count > 0) || item.push_status === 'pushed' || item.replacement_status === 'COMPLETED';
                  const isFailed = item.replacement_status === 'FAILED' || item.push_status === 'failed';
                  const isDeleted = Boolean(item.is_cabinet_deleted);
                  const isDup = Boolean(item.is_global_duplicate && !item.pushed_count);
                  const isLocked = item.security_status === 'PASSWORD_PROTECTED' || item.security_status === 'INVALID_PASSWORD' || (item.is_encrypted && !item.is_unlocked) || item.is_password_protected;
                  if (isPushed) dayPushed++;
                  else if (!isFailed && !isDeleted && !isDup && !isLocked) dayPending++;
                });
              } else {
                if (emailIsPushed) dayPushed++;
                else dayPending++;
              }
            }
          }
        });

        return {
          date: label,
          timeRange,
          dateKey: `${targetDayStr} ${label}`,
          emails: dayEmails,
          pushed: dayPushed,
          pending: dayPending
        };
      });
    } else if (isMultiDayFilter) {
      // User filtered a custom multi-day range: show all days in range
      const startParts = startDate.split('T')[0].split('-');
      const endParts = endDate.split('T')[0].split('-');
      const startDt = new Date(Number(startParts[0]), Number(startParts[1]) - 1, Number(startParts[2]), 0, 0, 0);
      const endDt = new Date(Number(endParts[0]), Number(endParts[1]) - 1, Number(endParts[2]), 23, 59, 59);

      const daysDiff = Math.min(31, Math.max(1, Math.round((endDt.getTime() - startDt.getTime()) / (1000 * 60 * 60 * 24)) + 1));
      flowRangeLabel = `${formatDMY(startDt)} - ${formatDMY(endDt)}`;

      for (let i = 0; i < daysDiff; i++) {
        const cur = new Date(startDt);
        cur.setDate(startDt.getDate() + i);
        const dateKey = getLocalDateKey(cur);
        const dayDisplay = cur.toLocaleDateString('en-US', { month: 'short', day: 'numeric' });

        let dayEmails = 0;
        let dayPushed = 0;
        let dayPending = 0;

        emails.forEach(email => {
          const rawDate = email.email_date || email.received_at || email.date || email.created_at;
          if (!rawDate) return;
          const d = new Date(rawDate);
          if (isNaN(d.getTime())) return;
          if (getLocalDateKey(d) === dateKey) {
            dayEmails += 1;
            const items = email.items || email.attachments || [];
            const emailIsPushed = email.push_status === 'pushed' || (email.pushed_count && email.pushed_count > 0) || (email.push_count && email.push_count > 0);

            if (items.length > 0) {
              items.forEach(item => {
                const isPushed = (item.pushed_count && item.pushed_count > 0) || item.push_status === 'pushed' || item.replacement_status === 'COMPLETED';
                const isFailed = item.replacement_status === 'FAILED' || item.push_status === 'failed';
                const isDeleted = Boolean(item.is_cabinet_deleted);
                const isDup = Boolean(item.is_global_duplicate && !item.pushed_count);
                const isLocked = item.security_status === 'PASSWORD_PROTECTED' || item.security_status === 'INVALID_PASSWORD' || (item.is_encrypted && !item.is_unlocked) || item.is_password_protected;
                if (isPushed) dayPushed++;
                else if (!isFailed && !isDeleted && !isDup && !isLocked) dayPending++;
              });
            } else {
              if (emailIsPushed) dayPushed++;
              else dayPending++;
            }
          }
        });

        weekDays.push({
          date: dayDisplay,
          dateKey,
          emails: dayEmails,
          pushed: dayPushed,
          pending: dayPending
        });
      }
    } else {
      // Rolling 7-day window based on flowWeekOffset
      const anchorDate = new Date();
      anchorDate.setDate(anchorDate.getDate() - (flowWeekOffset * 7));
      const windowEndDate = new Date(anchorDate.getFullYear(), anchorDate.getMonth(), anchorDate.getDate(), 23, 59, 59);
      const windowStartDate = new Date(windowEndDate);
      windowStartDate.setDate(windowStartDate.getDate() - 6);
      windowStartDate.setHours(0, 0, 0, 0);

      flowRangeLabel = `${formatDMY(windowStartDate)} - ${formatDMY(windowEndDate)}`;

      for (let i = 0; i < 7; i++) {
        const cur = new Date(windowStartDate);
        cur.setDate(windowStartDate.getDate() + i);
        const dateKey = getLocalDateKey(cur);
        const dayDisplay = cur.toLocaleDateString('en-US', { month: 'short', day: 'numeric' });

        let dayEmails = 0;
        let dayPushed = 0;
        let dayPending = 0;

        emails.forEach(email => {
          const rawDate = email.email_date || email.received_at || email.date || email.created_at;
          if (!rawDate) return;
          const d = new Date(rawDate);
          if (isNaN(d.getTime())) return;
          if (getLocalDateKey(d) === dateKey) {
            dayEmails += 1;
            const items = email.items || email.attachments || [];
            const emailIsPushed = email.push_status === 'pushed' || (email.pushed_count && email.pushed_count > 0) || (email.push_count && email.push_count > 0);

            if (items.length > 0) {
              items.forEach(item => {
                const isPushed = (item.pushed_count && item.pushed_count > 0) || item.push_status === 'pushed' || item.replacement_status === 'COMPLETED';
                const isFailed = item.replacement_status === 'FAILED' || item.push_status === 'failed';
                const isDeleted = Boolean(item.is_cabinet_deleted);
                const isDup = Boolean(item.is_global_duplicate && !item.pushed_count);
                const isLocked = item.security_status === 'PASSWORD_PROTECTED' || item.security_status === 'INVALID_PASSWORD' || (item.is_encrypted && !item.is_unlocked) || item.is_password_protected;
                if (isPushed) dayPushed++;
                else if (!isFailed && !isDeleted && !isDup && !isLocked) dayPending++;
              });
            } else {
              if (emailIsPushed) dayPushed++;
              else dayPending++;
            }
          }
        });

        weekDays.push({
          date: dayDisplay,
          dateKey,
          emails: dayEmails,
          pushed: dayPushed,
          pending: dayPending
        });
      }
    }

    // Timeline trend sorted chronologically
    const activityTrend = Object.values(dateMap)
      .sort((a, b) => a.sortKey - b.sortKey)
      .slice(-14);

    // Donut chart status distribution (mutually exclusive)
    const donutData = [
      { name: 'Pushed', value: pushedCount || uploadedCount || 0, color: '#10b981' },
      { name: 'Pending', value: pendingCount, color: '#f59e0b' },
      { name: 'Duplicates', value: duplicateCount, color: '#f97316' },
      { name: 'Locked', value: lockedCount, color: '#f43f5e' },
      { name: 'Failed', value: failedCount, color: '#ef4444' },
      { name: 'Cabinet Deleted', value: cabinetDeletedCount, color: '#6366f1' },
    ].filter(i => i.value > 0);

    const totalProcessable = totalAttachments > 0 ? totalAttachments : totalEmails;
    const completionRate = totalProcessable > 0 ? Math.min(100, Math.round(((pushedCount || uploadedCount) / totalProcessable) * 100)) : 0;

    return {
      total: totalEmails,
      withAttachments,
      withoutAttachments,
      totalAttachments,
      totalBytes,
      pushedCount,
      uploadedCount: uploadedCount || pushedCount,
      unlockedCount,
      lockedCount,
      failedCount,
      duplicateCount,
      cabinetDeletedCount,
      pendingCount,
      completionRate,
      gateTrue,
      gateFalse,
      gateNotAttempted,
      weekDays,
      flowRangeLabel,
      isHourly,
      isSingleDay,
      activityTrend,
      donutData,
      fileTypes: Object.entries(fileTypeMap).map(([name, count]) => ({ name: name.toUpperCase(), count })).sort((a,b)=>b.count-a.count).slice(0, 5),
      topSenders: Object.entries(senderMap).map(([name, count]) => ({ name, count })).sort((a,b)=>b.count-a.count).slice(0, 5)
    };
  }, [emails, totalEmailsCount, flowWeekOffset, startDate, endDate, timeRange]);

  const filteredEmails = useMemo(() => {
    if (!selectedSenderFilter) return emails;
    const target = selectedSenderFilter.toLowerCase().trim();
    return emails.filter(e => {
      const s = senderName(e.sender || e.from_name || e.from_address).toLowerCase();
      const raw = String(e.sender || e.from_address || '').toLowerCase();
      return s === target || s.includes(target) || raw.includes(target);
    });
  }, [emails, selectedSenderFilter]);

  const totalItems = filteredEmails.length;
  const totalPages = Math.max(1, Math.ceil(totalItems / pageSize));
  const safeCurrentPage = Math.min(currentPage, totalPages);

  const displayedEmails = useMemo(() => {
    const start = (safeCurrentPage - 1) * pageSize;
    return filteredEmails.slice(start, start + pageSize);
  }, [filteredEmails, safeCurrentPage, pageSize]);

  const isSingleDayToday = useMemo(() => {
    if (!stats?.isSingleDay) return false;
    const cur = startDate ? startDate.split('T')[0] : '';
    const todayStr = getLocalDateKey(new Date());
    return Boolean(cur && cur >= todayStr);
  }, [stats?.isSingleDay, startDate]);

  const shiftSingleDay = (deltaDays) => {
    const baseStr = startDate ? startDate.split('T')[0] : (endDate ? endDate.split('T')[0] : getLocalDateKey(new Date()));
    const parts = baseStr.split('-');
    const dt = new Date(Number(parts[0]), Number(parts[1]) - 1, Number(parts[2]));
    dt.setDate(dt.getDate() + deltaDays);
    const newDateStr = getLocalDateKey(dt);
    setStartDate(newDateStr);
    setEndDate(newDateStr);
    setTempStartDate(newDateStr);
    setTempEndDate(newDateStr);
    setTimeRange('custom');
    setSelectedFlowDay(null);
  };

  const jumpToToday = () => {
    const todayStr = getLocalDateKey(new Date());
    setStartDate(todayStr);
    setEndDate(todayStr);
    setTempStartDate(todayStr);
    setTempEndDate(todayStr);
    setTimeRange('custom');
    setSelectedFlowDay(null);
  };

  return (
    <div className="absolute inset-0 flex flex-col bg-slate-50 overflow-y-auto">
      {/* ── Top Header ── */}
      <div className="px-4 py-3 border-b border-slate-200 bg-white flex flex-wrap items-center justify-between gap-3 flex-shrink-0 relative z-30 shadow-sm">
        <div className="flex items-center gap-2.5 min-w-0">
          <div className="hidden md:block flex-shrink-0">
            {mailProvider === 'gmail' && <img src={gmailLogo} alt="Gmail" className="h-8 w-auto object-contain" />}
            {mailProvider === 'outlook' && <img src={outlookLogo} alt="Outlook" className="h-8 w-auto object-contain" />}
            {mailProvider === 'zohomail' && <img src={zohomailLogo} alt="Zoho Mail" className="h-8 w-auto object-contain" />}
          </div>
          <div className="w-px h-8 bg-slate-200 hidden md:block flex-shrink-0"></div>
          <div className="min-w-0">
            <h1 className="text-lg font-black text-slate-900 whitespace-nowrap leading-tight">Email Processor</h1>
            <p className="text-xs text-slate-500 mt-0.5 truncate max-w-[175px] 2xl:max-w-[250px]">Review emails and push extractable content to any cabinet.</p>
          </div>
        </div>

        {/* Action Controls */}
        <div className="flex flex-wrap items-center gap-1.5 min-w-0">
          {/* View Switcher Toggle: List & Dash */}
          <div className="flex items-center bg-slate-100 p-1 rounded-xl h-9 border border-slate-200/50 shadow-sm">
            <button
              onClick={() => navigate('/email-processor')}
              className="px-2.5 h-7 text-xs font-bold rounded-lg transition-all flex items-center gap-1.5 text-slate-500 hover:text-slate-800"
              title="List View"
            >
              <List size={13} className="text-slate-500" />
              <span>List</span>
            </button>
            <button
              className="px-2.5 h-7 text-xs font-bold rounded-lg transition-all flex items-center gap-1.5 bg-white shadow-sm text-primary-700"
              title="Dashboard View"
            >
              <LayoutDashboard size={13} className="text-primary-700" />
              <span>Dash</span>
            </button>
          </div>

          {/* Provider Tabs */}
          <div className="flex items-center bg-slate-100 p-1 rounded-xl h-9 border border-slate-200/50">
            {['gmail', 'outlook', 'zohomail'].map(prov => (
              <button
                key={prov}
                onClick={() => handleProviderChange(prov)}
                className={`px-2.5 h-7 text-xs font-bold rounded-lg transition-all flex items-center whitespace-nowrap ${
                  mailProvider === prov ? 'bg-white shadow-sm text-primary-700' : 'text-slate-500 hover:text-slate-700'
                }`}
              >
                {prov === 'gmail' ? 'Gmail' : prov === 'outlook' ? 'Outlook' : 'Zoho Mail'}
              </button>
            ))}
          </div>

          {/* Mailbox Selector */}
          {accounts.length > 0 && (
            <CustomDropdown
              value={selectedAccount}
              onChange={setSelectedAccount}
              placeholder="Select Mailbox..."
              options={accounts.map(acc => ({ value: acc.id, label: acc.label || acc.email_address }))}
            />
          )}

          {/* Time Range Filter */}
          <div className="flex items-center bg-slate-100 p-1 rounded-xl h-9 border border-slate-200/50">
            {[
              { id: 'all', label: 'All Time' },
              { id: '30d', label: 'Last 30d' },
              { id: '7d', label: 'Last 7d' }
            ].map(range => (
              <button
                key={range.id}
                onClick={() => {
                  setTimeRange(range.id);
                  setStartDate('');
                  setEndDate('');
                }}
                className={`px-2 h-7 text-xs font-bold rounded-lg transition-all whitespace-nowrap ${
                  timeRange === range.id ? 'bg-white shadow-sm text-primary-700' : 'text-slate-500 hover:text-slate-700'
                }`}
              >
                {range.label}
              </button>
            ))}
          </div>

          {/* Custom Date Filter Button */}
          <button
            onClick={() => {
              if (includeTime) {
                setTempStartDate(startDate ? (startDate.includes('T') ? startDate : `${startDate}T00:00`) : '');
                setTempEndDate(endDate ? (endDate.includes('T') ? endDate : `${endDate}T23:59`) : '');
              } else {
                setTempStartDate(startDate ? startDate.split('T')[0] : '');
                setTempEndDate(endDate ? endDate.split('T')[0] : '');
              }
              setIsFilterModalOpen(true);
            }}
            className={`relative h-9 w-9 flex-shrink-0 bg-white hover:bg-slate-50 border rounded-xl transition-colors flex items-center justify-center shadow-sm ${
              timeRange === 'custom' || startDate || endDate
                ? 'border-primary-600 text-primary-700 bg-primary-50/60 ring-2 ring-primary-500/20'
                : 'border-slate-200 text-slate-800 hover:text-slate-950'
            }`}
            title={startDate || endDate ? `Filtered: ${startDate || 'Any'} to ${endDate || 'Now'}` : "Custom Date Filter"}
          >
            <Filter size={16} />
            {(startDate || endDate || timeRange === 'custom') && (
              <span className="absolute -top-1 -right-1 w-2.5 h-2.5 bg-primary-600 rounded-full border-2 border-white" />
            )}
          </button>

          {(startDate || endDate || timeRange === 'custom') && (
            <div className="flex items-center gap-1.5 px-3 h-10 bg-primary-50 border border-primary-200 text-primary-800 rounded-xl text-xs font-bold animate-in fade-in">
              <span className="max-w-[170px] truncate">{startDate || 'Any'} → {endDate || 'Now'}</span>
              <button
                onClick={handleClearFilter}
                className="hover:bg-primary-200/60 p-0.5 rounded-full text-primary-600 hover:text-primary-900 transition-colors"
                title="Clear date filter"
              >
                <X size={14} />
              </button>
            </div>
          )}

          {/* File Passwords Button */}
          <button
            onClick={() => navigate('/file-passwords')}
            className="h-9 w-9 flex-shrink-0 bg-white hover:bg-slate-50 text-slate-700 hover:text-slate-900 border border-slate-200 rounded-xl flex items-center justify-center shadow-sm transition-colors"
            title="File Passwords"
          >
            <Key size={16} />
          </button>

          {/* Email Cabinet Configurer Icon Button */}
          <button
            onClick={() => navigate('/email-cabinet-tracking')}
            className="h-9 w-9 flex-shrink-0 bg-white hover:bg-slate-50 text-slate-700 hover:text-slate-900 border border-slate-200 rounded-xl flex items-center justify-center shadow-sm transition-colors"
            title="Email Cabinet Configurer"
          >
            <FolderCog size={16} />
          </button>

          {/* Sync Button */}
          {accounts.length > 0 && (
            <button
              onClick={handleSync}
              disabled={syncing || !selectedAccount}
              className={`flex items-center justify-center gap-1.5 px-3.5 h-9 rounded-xl text-xs font-bold shadow-sm transition-all flex-shrink-0 ${
                syncing || !selectedAccount
                  ? 'bg-slate-100 text-slate-500 cursor-not-allowed'
                  : 'bg-primary-800 text-white hover:bg-opacity-90 hover:shadow-md'
              }`}
            >
              {syncing ? <><Loader2 size={14} className="animate-spin" /> Syncing…</> : <><RefreshCw size={14} /> Sync</>}
            </button>
          )}
        </div>
      </div>

      {/* ── Content Container (Full width like main Dashboard, no extra margin gap) ── */}
      <div className="px-6 py-6 w-full space-y-6">
        {/* Notice Toast */}
        {syncNotice && (
          <div
            className={`p-4 rounded-xl border flex items-center justify-between shadow-sm animate-in fade-in duration-200 ${
              syncNotice.type === 'success' ? 'bg-emerald-50 border-emerald-200 text-emerald-800' : 'bg-rose-50 border-rose-200 text-rose-800'
            }`}
          >
            <div className="flex items-center gap-3">
              {syncNotice.type === 'success' ? <CheckCircle2 size={18} /> : <AlertCircle size={18} />}
              <p className="text-sm font-semibold">{syncNotice.msg}</p>
            </div>
            <button onClick={() => setSyncNotice(null)} className="p-1 hover:bg-black/5 rounded-md text-xs font-bold">
              Dismiss
            </button>
          </div>
        )}

        {/* If no accounts connected */}
        {!loading && accounts.length === 0 && (
          <div className="bg-amber-50 border border-amber-200 rounded-2xl p-6 text-center shadow-sm">
            <div className="w-12 h-12 rounded-2xl bg-amber-100 flex items-center justify-center text-amber-600 mx-auto mb-3">
              <AlertCircle size={24} />
            </div>
            <h3 className="text-base font-black text-amber-900">No Mailbox Connected</h3>
            <p className="text-sm text-amber-700 mt-1 max-w-md mx-auto">
              Connect your {mailProvider === 'gmail' ? 'Gmail' : mailProvider === 'outlook' ? 'Outlook' : 'Zoho Mail'} account in Integrations to start reviewing and processing emails.
            </p>
            <button
              onClick={() => navigate('/integrations')}
              className="mt-4 px-5 py-2.5 bg-amber-600 hover:bg-amber-700 text-white font-bold text-xs rounded-xl shadow-sm transition-all"
            >
              Configure Integrations
            </button>
          </div>
        )}

        {/* ── Top Metric Cards (StatsCard Matching Scanify Main Dashboard) ── */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6 gap-4">
          <StatsCard
            title="Total Emails"
            icon={Mail}
            value={loading ? '…' : stats.total}
            unit="emails"
            subtitle="Total messages ingested"
            colorClass="text-blue-600 bg-blue-50 border border-blue-100/60"
          />

          <StatsCard
            title="With Attachments"
            icon={Paperclip}
            value={loading ? '…' : stats.totalAttachments}
            unit="files"
            subtitle={`${stats.withAttachments} emails (${stats.withoutAttachments} text-only)`}
            colorClass="text-sky-600 bg-sky-50 border border-sky-100/60"
          />

          <StatsCard
            title="Pending"
            icon={Clock}
            value={loading ? '…' : stats.pendingCount}
            unit="docs"
            subtitle={`${formatBytes(stats.totalBytes)} in process queue`}
            colorClass="text-amber-500 bg-amber-50 border border-amber-100/60"
          />

          <StatsCard
            title="Pushed to Cabinet"
            icon={CheckCircle2}
            value={loading ? '…' : stats.pushedCount}
            unit="docs"
            subtitle={`${stats.completionRate}% completion rate`}
            colorClass="text-emerald-600 bg-emerald-50 border border-emerald-100/60"
          />

          <StatsCard
            title="Password Protected"
            icon={Lock}
            value={loading ? '…' : stats.lockedCount}
            unit="locked"
            subtitle={`${stats.unlockedCount} unlocked with key`}
            colorClass="text-rose-500 bg-rose-50 border border-rose-100/60"
          />

          <StatsCard
            title="Duplicates Detected"
            icon={Copy}
            value={loading ? '…' : stats.duplicateCount}
            unit="dupes"
            subtitle={`${stats.cabinetDeletedCount} deleted in cabinet`}
            colorClass="text-indigo-600 bg-indigo-50 border border-indigo-100/60"
          />
        </div>

        {/* ── Main Analytics Section: Timeline & Status Breakdown ── */}
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          {/* Chart 1: Ingestion & Processing Flow (Spans 2 cols) */}
          <div className="lg:col-span-2 rounded-2xl border border-slate-200/60 bg-white p-6 shadow-[0_2px_8px_rgba(148,163,184,0.05)] flex flex-col justify-between">
            <div>
              <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 mb-4">
                <div>
                  <h3 className="text-base font-black text-slate-900">Ingestion & Processing Activity</h3>
                  <p className="text-xs text-slate-500 mt-0.5">
                    {stats.isHourly
                      ? `Hourly timeline for ${stats.flowRangeLabel.replace(' (Hourly)', '')}`
                      : 'Timeline of incoming emails and pushed documents'}
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-4 text-xs font-bold">
                  <div className="flex items-center gap-1.5">
                    <div className="w-2.5 h-2.5 rounded-full bg-blue-500" />
                    <span className="text-slate-600">Incoming Emails</span>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <div className="w-2.5 h-2.5 rounded-full bg-emerald-500" />
                    <span className="text-slate-600">Pushed to Cabinet</span>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <div className="w-2.5 h-2.5 rounded-full bg-amber-500" />
                    <span className="text-slate-600">Pending</span>
                  </div>
                </div>
              </div>

              {loading ? (
                <div className="h-64 flex items-center justify-center text-slate-400">
                  <Loader2 className="animate-spin" size={24} />
                </div>
              ) : (stats.weekDays && stats.weekDays.length > 0) ? (
                <div className="h-64 w-full">
                  <ResponsiveContainer width="100%" height="100%">
                    <AreaChart
                      data={stats.weekDays}
                      margin={{ top: 10, right: 35, left: -20, bottom: 0 }}
                      onClick={(e) => {
                        if (e && e.activePayload && e.activePayload[0]?.payload) {
                          const clicked = e.activePayload[0].payload;
                          setSelectedFlowDay(prev => prev && prev.dateKey === clicked.dateKey ? null : clicked);
                        }
                      }}
                    >
                      <defs>
                        <linearGradient id="colorEmails" x1="0" y1="0" x2="0" y2="1">
                          <stop offset="5%" stopColor="#3b82f6" stopOpacity={0.25} />
                          <stop offset="95%" stopColor="#3b82f6" stopOpacity={0.0} />
                        </linearGradient>
                        <linearGradient id="colorPushed" x1="0" y1="0" x2="0" y2="1">
                          <stop offset="5%" stopColor="#10b981" stopOpacity={0.25} />
                          <stop offset="95%" stopColor="#10b981" stopOpacity={0.0} />
                        </linearGradient>
                        <linearGradient id="colorPending" x1="0" y1="0" x2="0" y2="1">
                          <stop offset="5%" stopColor="#f59e0b" stopOpacity={0.25} />
                          <stop offset="95%" stopColor="#f59e0b" stopOpacity={0.0} />
                        </linearGradient>
                      </defs>
                      <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#f1f5f9" />
                      <XAxis
                        dataKey="date"
                        interval={stats.isHourly ? 1 : 0}
                        tick={{ fontSize: 11, fill: '#64748b', fontWeight: 600 }}
                        axisLine={false}
                        tickLine={false}
                      />
                      <YAxis tick={{ fontSize: 11, fill: '#64748b', fontWeight: 600 }} axisLine={false} tickLine={false} allowDecimals={false} domain={[0, (dataMax) => Math.max(dataMax + 2, 5)]} />
                      <Tooltip
                        content={({ active, payload, label }) => {
                          if (active && payload && payload.length) {
                            const d = payload[0]?.payload || {};
                            return (
                              <div className="rounded-xl bg-slate-900/95 backdrop-blur-sm text-white px-3.5 py-2.5 text-xs shadow-xl border border-slate-700/80 space-y-1.5 min-w-[195px]">
                                <div className="font-bold text-slate-200 border-b border-slate-700/80 pb-1 flex items-center justify-between">
                                  <span>{d.timeRange || label}</span>
                                  {d.emails > 0 && <span className="text-[10px] text-teal-300 font-mono font-normal">Active Intake</span>}
                                </div>
                                <div className="space-y-1 pt-0.5">
                                  <div className="flex items-center justify-between text-[11px]">
                                    <span className="flex items-center gap-1.5 text-blue-300 font-semibold">
                                      <span className="w-2 h-2 rounded-full bg-blue-500" /> Incoming Emails:
                                    </span>
                                    <span className="font-black text-white font-mono">{d.emails || 0}</span>
                                  </div>
                                  <div className="flex items-center justify-between text-[11px]">
                                    <span className="flex items-center gap-1.5 text-emerald-300 font-semibold">
                                      <span className="w-2 h-2 rounded-full bg-emerald-500" /> Pushed to Cabinet:
                                    </span>
                                    <span className="font-black text-white font-mono">{d.pushed || 0}</span>
                                  </div>
                                  <div className="flex items-center justify-between text-[11px]">
                                    <span className="flex items-center gap-1.5 text-amber-300 font-semibold">
                                      <span className="w-2 h-2 rounded-full bg-amber-500" /> Pending:
                                    </span>
                                    <span className="font-black text-white font-mono">{d.pending || 0}</span>
                                  </div>
                                </div>
                              </div>
                            );
                          }
                          return null;
                        }}
                      />
                      <Area type="monotone" dataKey="emails" name="Incoming Emails" stroke="#3b82f6" strokeWidth={2.5} fillOpacity={1} fill="url(#colorEmails)" />
                      <Area type="monotone" dataKey="pushed" name="Pushed to Cabinet" stroke="#10b981" strokeWidth={2.5} fillOpacity={1} fill="url(#colorPushed)" />
                      <Area type="monotone" dataKey="pending" name="Pending" stroke="#f59e0b" strokeWidth={2.5} fillOpacity={1} fill="url(#colorPending)" />
                    </AreaChart>
                  </ResponsiveContainer>
                </div>
              ) : (
                <div className="h-64 flex flex-col items-center justify-center text-slate-400">
                  <BarChart3 size={32} className="opacity-40 mb-2" />
                  <p className="text-xs font-semibold">No sync activity recorded for this period</p>
                </div>
              )}
            </div>

            {/* Bottom Footer: Source details on day click & 7-Day Range Pagination (matching Screenshot 2) */}
            <div className="mt-3 pt-2.5 border-t border-slate-100 flex flex-wrap items-center justify-between gap-3 min-h-[36px]">
              <div className="flex-1 flex items-center gap-2 min-w-0">
                {selectedFlowDay ? (
                  <div className="flex items-center gap-1.5 text-xs whitespace-nowrap">
                    <span className="font-bold text-slate-800 flex items-center gap-1 bg-slate-100 px-2 py-0.5 rounded-lg border border-slate-200 text-[11px]">
                      <Calendar size={12} className="text-teal-600" />
                      <span>{selectedFlowDay.timeRange || selectedFlowDay.date}:</span>
                    </span>
                    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full border text-[10px] font-bold bg-blue-50 text-blue-800 border-blue-200">
                      <span>Emails:</span>
                      <span className="font-mono font-black">{selectedFlowDay.emails}</span>
                    </span>
                    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full border text-[10px] font-bold bg-emerald-50 text-emerald-800 border-emerald-200">
                      <span>Pushed:</span>
                      <span className="font-mono font-black">{selectedFlowDay.pushed}</span>
                    </span>
                    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full border text-[10px] font-bold bg-amber-50 text-amber-800 border-amber-200">
                      <span>Pending:</span>
                      <span className="font-mono font-black">{selectedFlowDay.pending}</span>
                    </span>
                    <button
                      type="button"
                      onClick={() => setSelectedFlowDay(null)}
                      className="text-slate-400 hover:text-slate-600 text-xs font-bold cursor-pointer ml-1 p-0.5"
                      title="Close selection"
                    >
                      ✕
                    </button>
                  </div>
                ) : (
                  <span className="text-[11px] text-slate-400 font-semibold flex items-center gap-1.5 shrink-0">
                    <MousePointerClick size={12} className="text-teal-600 shrink-0" />
                    <span>{stats.isHourly ? 'Click any time point on graph to view details' : 'Click any day point on graph to view source channels'}</span>
                  </span>
                )}
              </div>

              <div className="inline-flex items-center gap-0.5 rounded-lg border border-slate-200/80 p-0.5 bg-slate-50 shadow-2xs shrink-0">
                {/* Fast backward: << */}
                <button
                  type="button"
                  onClick={() => {
                    if (stats.isSingleDay) {
                      shiftSingleDay(-7);
                    } else {
                      setFlowWeekOffset(w => w + 4);
                      setSelectedFlowDay(null);
                    }
                  }}
                  className="p-1 rounded-md text-slate-600 hover:text-teal-700 hover:bg-white cursor-pointer transition-all"
                  title={stats.isSingleDay ? "Jump back 7 days" : "Jump back 4 weeks (1 month)"}
                >
                  <ChevronsLeft size={14} />
                </button>
                {/* Previous 7 days / Previous day: < */}
                <button
                  type="button"
                  onClick={() => {
                    if (stats.isSingleDay) {
                      shiftSingleDay(-1);
                    } else {
                      setFlowWeekOffset(w => w + 1);
                      setSelectedFlowDay(null);
                    }
                  }}
                  className="p-1 rounded-md text-slate-600 hover:text-teal-700 hover:bg-white cursor-pointer transition-all"
                  title={stats.isSingleDay ? "Previous day" : "Previous 7 days"}
                >
                  <ChevronLeft size={14} />
                </button>

                {/* Date Range Text: 24-10-2026 - 30-10-2026 or 30-10-2026 (Hourly) */}
                <span className="px-2 py-0.5 text-[11px] font-mono font-bold text-slate-700 select-none whitespace-nowrap">
                  {stats.flowRangeLabel}
                </span>

                {/* Next 7 days / Next day: > */}
                <button
                  type="button"
                  disabled={stats.isSingleDay ? isSingleDayToday : flowWeekOffset <= 0}
                  onClick={() => {
                    if (stats.isSingleDay) {
                      shiftSingleDay(1);
                    } else {
                      setFlowWeekOffset(w => Math.max(0, w - 1));
                      setSelectedFlowDay(null);
                    }
                  }}
                  className={`p-1 rounded-md transition-all ${
                    (stats.isSingleDay ? isSingleDayToday : flowWeekOffset <= 0)
                      ? 'text-slate-300 cursor-not-allowed'
                      : 'text-slate-600 hover:text-teal-700 hover:bg-white cursor-pointer'
                  }`}
                  title={stats.isSingleDay ? "Next day" : "Next 7 days"}
                >
                  <ChevronRight size={14} />
                </button>
                {/* Fast forward: >> */}
                <button
                  type="button"
                  disabled={stats.isSingleDay ? isSingleDayToday : flowWeekOffset <= 0}
                  onClick={() => {
                    if (stats.isSingleDay) {
                      jumpToToday();
                    } else {
                      setFlowWeekOffset(0);
                      setSelectedFlowDay(null);
                    }
                  }}
                  className={`p-1 rounded-md transition-all ${
                    (stats.isSingleDay ? isSingleDayToday : flowWeekOffset <= 0)
                      ? 'text-slate-300 cursor-not-allowed'
                      : 'text-slate-600 hover:text-teal-700 hover:bg-white cursor-pointer'
                  }`}
                  title="Jump to Today"
                >
                  <ChevronsRight size={14} />
                </button>
              </div>
            </div>
          </div>

          {/* Chart 2: System Status Breakdown */}
          <div className="rounded-2xl border border-slate-200/60 bg-white p-6 shadow-[0_2px_8px_rgba(148,163,184,0.05)] flex flex-col justify-between">
            <div>
              <h3 className="text-base font-black text-slate-900">Processing Breakdown</h3>
              <p className="text-xs text-slate-500 mt-0.5">Status ratio of all processed items</p>
            </div>

            {loading ? (
              <div className="flex-1 flex items-center justify-center text-slate-400 py-10">
                <Loader2 className="animate-spin" size={24} />
              </div>
            ) : stats.donutData.length > 0 ? (
              <div className="flex-1 flex flex-col items-center justify-center py-2">
                <div className="w-full h-44">
                  <ResponsiveContainer width="100%" height="100%">
                    <PieChart>
                      <Pie
                        data={stats.donutData}
                        cx="50%"
                        cy="50%"
                        innerRadius={50}
                        outerRadius={72}
                        paddingAngle={3}
                        dataKey="value"
                      >
                        {stats.donutData.map((entry, idx) => (
                          <Cell key={`cell-${idx}`} fill={entry.color} />
                        ))}
                      </Pie>
                      <Tooltip
                        contentStyle={{ backgroundColor: '#ffffff', borderRadius: '12px', border: '1px solid #e2e8f0', boxShadow: '0 4px 6px -1px rgba(0,0,0,0.1)' }}
                      />
                    </PieChart>
                  </ResponsiveContainer>
                </div>

                {/* Main Dashboard Status List with increased wording and number size (matching Screenshot 4) */}
                <div className="w-full mt-3.5 space-y-2">
                  {stats.donutData.map(seg => (
                    <div
                      key={seg.name}
                      className="flex items-center justify-between py-2 px-3 rounded-xl bg-slate-50/90 border border-slate-200/60 hover:bg-slate-100/80 hover:border-slate-300 transition-all shadow-2xs"
                    >
                      <div className="flex items-center gap-2.5 min-w-0 pr-1">
                        <span
                          className="w-3.5 h-3.5 rounded-full shrink-0 shadow-xs"
                          style={{ backgroundColor: seg.color }}
                        />
                        <span className="text-sm font-extrabold text-slate-800 tracking-tight truncate">
                          {seg.name}
                        </span>
                      </div>
                      <span
                        className="text-sm font-black px-3 py-1 rounded-lg font-mono shrink-0 ml-1 leading-none min-w-[34px] text-center border"
                        style={{
                          backgroundColor: `${seg.color}18`,
                          color: seg.color,
                          borderColor: `${seg.color}35`,
                        }}
                      >
                        {Number(seg.value).toLocaleString()}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            ) : (
              <div className="flex-1 flex flex-col items-center justify-center text-slate-400 py-10">
                <PieIcon size={32} className="opacity-40 mb-2" />
                <p className="text-xs font-semibold">No status data available</p>
              </div>
            )}
          </div>
        </div>

        {/* ── Secondary Analytics (File Types & Top Senders) ── */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          {/* Attachment Formats */}
          <div className="bg-white border border-slate-200 rounded-2xl p-6 shadow-sm">
            <h3 className="text-base font-black text-slate-900">Attachment Formats</h3>
            <p className="text-xs text-slate-500 mt-0.5">Most common files extracted from incoming emails</p>

            {loading ? (
              <div className="h-48 flex items-center justify-center text-slate-400">
                <Loader2 className="animate-spin" size={20} />
              </div>
            ) : stats.fileTypes.length > 0 ? (
              <div className="mt-4 space-y-3">
                {stats.fileTypes.map((item, idx) => {
                  const percent = stats.totalAttachments > 0 ? Math.round((item.count / stats.totalAttachments) * 100) : 0;
                  return (
                    <div key={item.name} className="space-y-1">
                      <div className="flex justify-between text-xs font-bold text-slate-700">
                        <span className="flex items-center gap-1.5">
                          <FileText size={14} className="text-primary-600" />
                          .{item.name.toLowerCase()}
                        </span>
                        <span>
                          {item.count} files <span className="text-slate-400">({percent}%)</span>
                        </span>
                      </div>
                      <div className="w-full h-2 rounded-full bg-slate-100 overflow-hidden">
                        <div
                          className="h-full rounded-full transition-all duration-500"
                          style={{
                            width: `${percent}%`,
                            backgroundColor: PIE_COLORS[idx % PIE_COLORS.length]
                          }}
                        />
                      </div>
                    </div>
                  );
                })}
              </div>
            ) : (
              <div className="h-48 flex flex-col items-center justify-center text-slate-400">
                <Paperclip size={28} className="opacity-40 mb-2" />
                <p className="text-xs font-semibold">No attachments found in the selected emails</p>
              </div>
            )}
          </div>

          {/* Top Senders */}
          <div className="bg-white border border-slate-200 rounded-2xl p-6 shadow-sm">
            <div className="flex items-center justify-between">
              <div>
                <h3 className="text-base font-black text-slate-900">Top Invoicing & Email Senders</h3>
                <p className="text-xs text-slate-500 mt-0.5">Vendors and contacts sending the highest volume</p>
              </div>
              {selectedSenderFilter && (
                <button
                  onClick={() => setSelectedSenderFilter(null)}
                  className="text-xs font-bold text-rose-600 hover:text-rose-700 bg-rose-50 hover:bg-rose-100 px-2.5 py-1 rounded-lg border border-rose-200 transition-colors"
                >
                  Clear Selection
                </button>
              )}
            </div>

            {loading ? (
              <div className="h-48 flex items-center justify-center text-slate-400">
                <Loader2 className="animate-spin" size={20} />
              </div>
            ) : stats.topSenders.length > 0 ? (
              <div className="mt-4 divide-y divide-slate-100">
                {stats.topSenders.map((sender, idx) => {
                  const isSelected = selectedSenderFilter === sender.name;
                  return (
                    <div
                      key={sender.name}
                      onClick={() => handleSenderClick(sender.name)}
                      className={`py-2.5 px-2 -mx-2 rounded-xl flex items-center justify-between cursor-pointer transition-all ${
                        isSelected
                          ? 'bg-primary-50/80 border border-primary-200 shadow-2xs'
                          : 'hover:bg-slate-50/80 border border-transparent'
                      }`}
                      title={`Click to show all ${sender.count} emails from ${sender.name}`}
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <div className={`w-8 h-8 rounded-xl font-black text-xs flex items-center justify-center flex-shrink-0 transition-colors ${
                          isSelected ? 'bg-primary-700 text-white shadow-sm' : 'bg-slate-100 text-slate-600'
                        }`}>
                          {idx + 1}
                        </div>
                        <div className="min-w-0 truncate">
                          <p className={`text-xs font-bold truncate transition-colors ${isSelected ? 'text-primary-900 font-black' : 'text-slate-900'}`}>{sender.name}</p>
                          <p className="text-[10px] text-slate-500 font-semibold">Frequent Sender</p>
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          handleSenderClick(sender.name);
                        }}
                        className={`px-3 py-1 rounded-lg text-xs font-black transition-all shadow-2xs ${
                          isSelected
                            ? 'bg-primary-700 text-white border border-primary-800 ring-2 ring-primary-300'
                            : 'bg-slate-50 hover:bg-primary-50 hover:text-primary-700 border border-slate-200 hover:border-primary-200 text-slate-700'
                        }`}
                        title={`Click count to show all ${sender.count} emails`}
                      >
                        {sender.count} {sender.count === 1 ? 'email' : 'emails'}
                      </button>
                    </div>
                  );
                })}
              </div>
            ) : (
              <div className="h-48 flex flex-col items-center justify-center text-slate-400">
                <Users size={28} className="opacity-40 mb-2" />
                <p className="text-xs font-semibold">No sender activity recorded</p>
              </div>
            )}
          </div>
        </div>

        {/* ── Recent Ingested Emails Table ── */}
        <div ref={tableRef} className="bg-white border border-slate-200 rounded-2xl overflow-hidden shadow-sm scroll-mt-6">
          <div className="px-6 py-4 border-b border-slate-200 flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <h3 className="text-base font-black text-slate-900">Recent Email Ingestion Stream</h3>
                  <span className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-50 text-emerald-700 border border-emerald-200/80">
                    <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse" /> Live
                  </span>
                  {selectedSenderFilter && (
                    <div className="flex items-center gap-1.5 px-2.5 py-0.5 bg-primary-100 text-primary-900 border border-primary-300 rounded-full text-xs font-black animate-in fade-in">
                      <span>Sender: <strong>{selectedSenderFilter}</strong> ({filteredEmails.length} emails)</span>
                      <button
                        onClick={() => setSelectedSenderFilter(null)}
                        className="hover:bg-primary-200 rounded-full p-0.5 text-primary-700 transition-colors"
                        title="Clear sender filter"
                      >
                        <X size={12} />
                      </button>
                    </div>
                  )}
                </div>
                <p className="text-xs text-slate-500 mt-0.5">
                  {selectedSenderFilter
                    ? `Showing all ${filteredEmails.length} emails received from ${selectedSenderFilter}`
                    : `Latest emails synced from ${mailProvider === 'gmail' ? 'Gmail' : mailProvider === 'outlook' ? 'Outlook' : 'Zoho Mail'}`}
                </p>
              </div>
            </div>
            <div className="flex items-center gap-2.5">
              <span className="text-xs font-semibold text-slate-500 bg-slate-100 px-2.5 py-1 rounded-lg border border-slate-200">
                10 per page
              </span>
              <button
                onClick={() => {
                  if (selectedAccount) localStorage.setItem('email_processor_account', selectedAccount);
                  localStorage.setItem('email_processor_provider', mailProvider);
                  navigate('/email-processor');
                }}
                className="flex items-center gap-1.5 text-xs font-bold text-primary-700 hover:text-primary-800 transition-colors ml-1"
              >
                Open Full Inbox Table <ExternalLink size={14} />
              </button>
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse min-w-[700px]">
              <thead className="bg-slate-50 border-b border-slate-200">
                <tr>
                  <th className="px-5 py-3 text-[11px] font-black uppercase tracking-wider text-slate-500">Sender</th>
                  <th className="px-5 py-3 text-[11px] font-black uppercase tracking-wider text-slate-500">Subject</th>
                  <th className="px-5 py-3 text-[11px] font-black uppercase tracking-wider text-slate-500">Attachments</th>
                  <th className="px-5 py-3 text-[11px] font-black uppercase tracking-wider text-slate-500">Status</th>
                  <th className="px-5 py-3 text-[11px] font-black uppercase tracking-wider text-slate-500">Received At</th>
                  <th className="px-5 py-3 text-right text-[11px] font-black uppercase tracking-wider text-slate-500">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {loading ? (
                  <tr>
                    <td colSpan={6} className="px-5 py-8 text-center text-slate-400">
                      <div className="flex items-center justify-center gap-2 text-xs font-bold">
                        <Loader2 className="animate-spin" size={16} /> Loading email stream...
                      </div>
                    </td>
                  </tr>
                ) : displayedEmails.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="px-5 py-8 text-center text-slate-400 text-xs font-semibold">
                      {selectedSenderFilter ? (
                        <div className="flex flex-col items-center justify-center gap-2">
                          <span>No emails found for sender "{selectedSenderFilter}".</span>
                          <button
                            onClick={() => setSelectedSenderFilter(null)}
                            className="px-3 py-1 text-xs font-bold text-primary-700 bg-primary-50 hover:bg-primary-100 rounded-lg transition-colors border border-primary-200"
                          >
                            Clear Sender Filter
                          </button>
                        </div>
                      ) : (timeRange === 'custom' || startDate || endDate) ? (
                        <div className="flex flex-col items-center justify-center gap-2">
                          <span>No emails found for the selected date range ({startDate || 'Any'} to {endDate || 'Now'}).</span>
                          <button
                            onClick={handleClearFilter}
                            className="px-3 py-1 text-xs font-bold text-primary-700 bg-primary-50 hover:bg-primary-100 rounded-lg transition-colors border border-primary-200"
                          >
                            Clear Date Filter
                          </button>
                        </div>
                      ) : (
                        "No emails found for this mailbox."
                      )}
                    </td>
                  </tr>
                ) : (
                  displayedEmails.map(email => {
                    const items = email.items || email.attachments || [];
                    const attItems = items.filter(i => i.item_type !== 'body');
                    const attCount = attItems.length || Number(email.attachment_count) || (items.length > 0 ? items.length : (email.has_attachments ? 1 : 0));

                    const pushCount = email.push_count || (email.items ? email.items.filter(i => i.pushed_count > 0).length : 0);
                    const isProcessed = pushCount > 0 || email.push_status === 'pushed' || email.status === 'PROCESSED' || (email.pushed_count && email.pushed_count > 0);
                    const hasLocked = items.some(i => i.security_status === 'PASSWORD_PROTECTED' || i.security_status === 'INVALID_PASSWORD' || (i.is_encrypted && !i.is_unlocked) || i.is_password_protected);
                    const hasDuplicate = items.some(i => i.is_global_duplicate && !i.pushed_count);
                    const isSkipped = email.status === 'Skipped';

                    const rawDate = email.email_date || email.received_at || email.date || email.created_at;

                    return (
                      <tr key={email.id} className="hover:bg-slate-50/70 transition-colors">
                        <td className="px-5 py-3 text-xs font-bold text-slate-900 max-w-[200px] truncate" title={email.sender}>
                          {senderName(email.sender || email.from_name || email.from_address)}
                        </td>
                        <td className="px-5 py-3 text-xs font-semibold text-slate-700 max-w-[260px] truncate" title={email.subject}>
                          {email.subject || '(No Subject)'}
                        </td>
                        <td className="px-5 py-3 text-xs font-semibold text-slate-600">
                          {attCount > 0 ? (
                            <span className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-md bg-slate-100 text-slate-700 font-bold">
                              <Paperclip size={13} className="text-slate-500 shrink-0" />
                              {attCount} {attCount === 1 ? 'file' : 'files'}
                            </span>
                          ) : (
                            <span className="text-slate-300 font-medium">—</span>
                          )}
                        </td>
                        <td className="px-5 py-3 whitespace-nowrap">
                          {isProcessed ? (
                            <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-black uppercase tracking-wider bg-emerald-50 text-emerald-700 border border-emerald-200">
                              <CheckCircle2 size={11} /> Processed
                            </span>
                          ) : hasLocked ? (
                            <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-black uppercase tracking-wider bg-rose-50 text-rose-700 border border-rose-200">
                              <Lock size={11} /> Locked
                            </span>
                          ) : hasDuplicate ? (
                            <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-black uppercase tracking-wider bg-orange-50 text-orange-700 border border-orange-200">
                              <Copy size={11} /> Duplicate
                            </span>
                          ) : isSkipped ? (
                            <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-black uppercase tracking-wider bg-slate-100 text-slate-600 border border-slate-200">
                              <XCircle size={11} /> Skipped
                            </span>
                          ) : (
                            <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-black uppercase tracking-wider bg-sky-50 text-sky-700 border border-sky-200">
                              <Clock size={11} /> Pending
                            </span>
                          )}
                        </td>
                        <td className="px-5 py-3 text-xs font-medium text-slate-600 whitespace-nowrap">
                          {formatDate(rawDate)}
                        </td>
                        <td className="px-5 py-3 text-right">
                          <button
                            onClick={() => {
                              if (selectedAccount) localStorage.setItem('email_processor_account', selectedAccount);
                              localStorage.setItem('email_processor_provider', mailProvider);
                              navigate('/email-processor', { state: { selectedEmailId: email.id } });
                            }}
                            className="px-3 py-1 text-xs font-bold text-primary-700 hover:text-primary-900 hover:bg-primary-50 rounded-lg transition-all border border-transparent hover:border-primary-100"
                          >
                            View
                          </button>
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>

          {/* ── Bottom Pagination Bar ── */}
          <div className="bg-slate-50 border-t border-slate-200 px-5 py-3 flex flex-wrap items-center justify-between gap-3 text-xs">
            <div className="text-slate-600 font-semibold flex items-center gap-2">
              <span>
                Showing {totalItems === 0 ? 0 : (safeCurrentPage - 1) * pageSize + 1}–{Math.min(safeCurrentPage * pageSize, totalItems)} of {totalItems} emails
              </span>
              {selectedSenderFilter && (
                <span className="text-[11px] text-primary-700 bg-primary-50 px-2 py-0.5 rounded border border-primary-200 font-bold">
                  Filtered by {selectedSenderFilter}
                </span>
              )}
            </div>

            <div className="flex items-center gap-1">
              {/* First Page */}
              <button
                type="button"
                onClick={() => setCurrentPage(1)}
                disabled={safeCurrentPage === 1}
                className="p-1.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-100 disabled:opacity-40 disabled:cursor-not-allowed text-slate-700 transition-colors shadow-2xs"
                title="First Page"
              >
                <ChevronsLeft size={14} />
              </button>
              {/* Previous Page */}
              <button
                type="button"
                onClick={() => setCurrentPage(prev => Math.max(prev - 1, 1))}
                disabled={safeCurrentPage === 1}
                className="p-1.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-100 disabled:opacity-40 disabled:cursor-not-allowed text-slate-700 transition-colors shadow-2xs"
                title="Previous Page"
              >
                <ChevronLeft size={14} />
              </button>

              {/* Page Number Indicator */}
              <div className="flex items-center gap-1.5 px-2">
                <span className="text-slate-500 font-medium">Page</span>
                <span className="px-2.5 py-0.5 bg-white border border-slate-300 text-slate-900 rounded-md font-bold shadow-2xs">
                  {safeCurrentPage}
                </span>
                <span className="text-slate-500 font-medium">of {totalPages}</span>
              </div>

              {/* Next Page */}
              <button
                type="button"
                onClick={() => setCurrentPage(prev => Math.min(prev + 1, totalPages))}
                disabled={safeCurrentPage === totalPages}
                className="p-1.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-100 disabled:opacity-40 disabled:cursor-not-allowed text-slate-700 transition-colors shadow-2xs"
                title="Next Page"
              >
                <ChevronRight size={14} />
              </button>
              {/* Last Page */}
              <button
                type="button"
                onClick={() => setCurrentPage(totalPages)}
                disabled={safeCurrentPage === totalPages}
                className="p-1.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-100 disabled:opacity-40 disabled:cursor-not-allowed text-slate-700 transition-colors shadow-2xs"
                title="Last Page"
              >
                <ChevronsRight size={14} />
              </button>
            </div>
          </div>
        </div>
      </div>

      {/* Date Filter Modal */}
      {isFilterModalOpen && (
        <div className="fixed inset-0 z-[200] flex items-center justify-center bg-slate-900/40 backdrop-blur-sm">
          <div className="bg-white rounded-xl shadow-xl w-[400px] overflow-hidden animate-in fade-in zoom-in-95 duration-200">
            <div className="flex items-center justify-between px-6 py-4 bg-primary-800 text-white">
              <h3 className="text-sm font-bold">Filter Dashboard by Date Range</h3>
              <button onClick={() => setIsFilterModalOpen(false)} className="text-white/70 hover:text-white transition-colors">
                <X size={18} />
              </button>
            </div>
            <div className="px-6 pt-4">
              <label className="flex items-center gap-2 text-xs font-bold text-slate-700 cursor-pointer w-max">
                <input
                  type="checkbox"
                  checked={includeTime}
                  onChange={(e) => {
                    const checked = e.target.checked;
                    setIncludeTime(checked);
                    if (checked) {
                      if (tempStartDate && !tempStartDate.includes('T')) setTempStartDate(`${tempStartDate}T00:00`);
                      if (tempEndDate && !tempEndDate.includes('T')) setTempEndDate(`${tempEndDate}T23:59`);
                    } else {
                      if (tempStartDate && tempStartDate.includes('T')) setTempStartDate(tempStartDate.split('T')[0]);
                      if (tempEndDate && tempEndDate.includes('T')) setTempEndDate(tempEndDate.split('T')[0]);
                    }
                  }}
                  className="rounded border-slate-300 text-primary-800 focus:ring-primary-800"
                />
                Filter by specific time
              </label>
            </div>
            <div className="p-6 pt-4 space-y-4">
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1.5">Start Date {includeTime && '& Time'}</label>
                <input
                  type={includeTime ? "datetime-local" : "date"}
                  value={tempStartDate}
                  onChange={e => setTempStartDate(e.target.value)}
                  className="w-full px-3 py-2 border border-slate-200 rounded-lg text-sm font-semibold outline-none focus:ring-2 focus:ring-primary-800/20 focus:border-primary-800 uppercase"
                />
              </div>
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1.5">End Date {includeTime && '& Time'}</label>
                <input
                  type={includeTime ? "datetime-local" : "date"}
                  value={tempEndDate}
                  onChange={e => setTempEndDate(e.target.value)}
                  className="w-full px-3 py-2 border border-slate-200 rounded-lg text-sm font-semibold outline-none focus:ring-2 focus:ring-primary-800/20 focus:border-primary-800 uppercase"
                />
              </div>
            </div>
            <div className="px-6 py-4 bg-slate-50 border-t border-slate-200 flex items-center justify-between">
              <button
                onClick={handleClearFilter}
                className="px-3 py-2 text-xs font-bold text-rose-600 hover:bg-rose-50 rounded-lg transition-colors"
              >
                Clear Filter
              </button>
              <div className="flex items-center gap-2">
                <button
                  onClick={() => setIsFilterModalOpen(false)}
                  className="px-4 py-2 text-sm font-bold text-slate-600 hover:bg-slate-200 rounded-lg transition-colors"
                >
                  Cancel
                </button>
                <button
                  onClick={handleApplyFilter}
                  className="px-4 py-2 text-sm font-bold text-white bg-primary-800 hover:bg-primary-900 rounded-lg transition-colors shadow-sm"
                >
                  Apply
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
