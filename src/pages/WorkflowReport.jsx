import { useState, useEffect, useMemo, useCallback } from 'react';
import { 
  ArrowLeft, 
  RefreshCw, 
  Download, 
  BarChart2, 
  ChevronLeft, 
  ChevronRight, 
  ChevronsLeft, 
  ChevronsRight, 
  Clock, 
  CheckCircle2, 
  XCircle, 
  AlertCircle, 
  FileText, 
  ChevronDown, 
  ChevronUp, 
  Eye, 
  GitBranch, 
  RotateCcw 
} from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import APIbridge from '../services/APIbridge';
import * as XLSX from 'xlsx';
import { 
  BarChart, 
  Bar, 
  XAxis, 
  YAxis, 
  CartesianGrid, 
  Tooltip as RechartsTooltip, 
  Legend, 
  ResponsiveContainer, 
  PieChart, 
  Pie, 
  Cell, 
  Line, 
  ComposedChart 
} from 'recharts';
import { formatDateTime } from '../utils/dateUtils';
import Tooltip from '../components/common/Tooltip';
import { 
  TopFilterDropdown, 
  TopDatePicker, 
  getFilterInputClass, 
  highlightMatch, 
  CustomChartTooltip, 
  ReportViewModeToggle 
} from '../components/common/ReportSidebarDateFilter';

/**
 * Mini Pagination Bar for Charts matching table design
 */
function ChartPagination({ currentPage, totalItems, itemsPerPage, onPageChange, itemLabel = 'items' }) {
  const totalPages = Math.max(1, Math.ceil(totalItems / itemsPerPage));
  if (totalItems <= itemsPerPage) return null;

  const startIdx = (currentPage - 1) * itemsPerPage + 1;
  const endIdx = Math.min(currentPage * itemsPerPage, totalItems);

  return (
    <div className="pt-3 mt-2 border-t border-slate-100 flex items-center justify-between text-xs">
      <div className="text-slate-500 font-medium">
        Showing <span className="font-bold text-slate-800">{startIdx}-{endIdx}</span> of <span className="font-bold text-slate-800">{totalItems}</span> {itemLabel}
      </div>
      <div className="flex items-center gap-1">
        <button
          type="button"
          onClick={() => onPageChange(1)}
          disabled={currentPage === 1}
          className="p-1 rounded-md border border-slate-200 bg-white hover:bg-slate-50 disabled:opacity-30 disabled:cursor-not-allowed text-slate-500 cursor-pointer"
          title="First Page"
        >
          <ChevronsLeft size={13} />
        </button>
        <button
          type="button"
          onClick={() => onPageChange(Math.max(1, currentPage - 1))}
          disabled={currentPage === 1}
          className="p-1 rounded-md border border-slate-200 bg-white hover:bg-slate-50 disabled:opacity-30 disabled:cursor-not-allowed text-slate-500 cursor-pointer"
          title="Previous Page"
        >
          <ChevronLeft size={13} />
        </button>

        <div className="min-w-[26px] h-[26px] px-2 flex items-center justify-center text-xs font-bold rounded-md bg-slate-800 text-white shadow-xs select-none">
          {currentPage}
        </div>

        <button
          type="button"
          onClick={() => onPageChange(Math.min(totalPages, currentPage + 1))}
          disabled={currentPage === totalPages}
          className="p-1 rounded-md border border-slate-200 bg-white hover:bg-slate-50 disabled:opacity-30 disabled:cursor-not-allowed text-slate-500 cursor-pointer"
          title="Next Page"
        >
          <ChevronRight size={13} />
        </button>
        <button
          type="button"
          onClick={() => onPageChange(totalPages)}
          disabled={currentPage === totalPages}
          className="p-1 rounded-md border border-slate-200 bg-white hover:bg-slate-50 disabled:opacity-30 disabled:cursor-not-allowed text-slate-500 cursor-pointer"
          title="Last Page"
        >
          <ChevronsRight size={13} />
        </button>
      </div>
    </div>
  );
}

export default function WorkflowReport() {
  const navigate = useNavigate();
  const [loading, setLoading] = useState(false);
  const [viewMode, setViewMode] = useState('Table'); 
  const [isFilterOpen, setIsFilterOpen] = useState(true);
  
  // Data states
  const [cabinets, setCabinets] = useState([]);
  const [systemCabinets, setSystemCabinets] = useState([]);
  const [detailedData, setDetailedData] = useState([]);
  const [reportTimestamp, setReportTimestamp] = useState(() => Date.now());

  // Applied Filters (Drive Table & Backend Queries)
  const [statusFilter, setStatusFilter] = useState('All');
  const [cabinetFilter, setCabinetFilter] = useState('all'); 
  const [workflowFilter, setWorkflowFilter] = useState('All');
  const [fromDate, setFromDate] = useState('');
  const [toDate, setToDate] = useState('');
  
  // Column Filters (in table header)
  const [columnFilters, setColumnFilters] = useState({
    document_name: '',
    cabinet_name: '',
    triggered_by: '',
    workflow_name: '',
    approver: '',
    status: '',
    triggered_date: '',
    date: ''
  });

  // Pagination
  const [currentPage, setCurrentPage] = useState(1);
  const itemsPerPage = 15;

  // Chart Paginator States
  const [userPage, setUserPage] = useState(1);
  const [trendPage, setTrendPage] = useState(1);
  const [latePage, setLatePage] = useState(1);

  const fetchCabinets = useCallback(async () => {
    try {
      const [res, sysRes] = await Promise.all([
        APIbridge.getWorkflowCabinets().catch(() => ({ data: [] })),
        APIbridge.getCabinets().catch(() => [])
      ]);
      setCabinets(res?.data || []);
      const sysList = Array.isArray(sysRes) ? sysRes : (sysRes?.data || []);
      setSystemCabinets(sysList);
    } catch (error) {
      console.error('Failed to fetch cabinets:', error);
    }
  }, []);

  const fetchData = useCallback(async () => {
    setLoading(true);
    try {
      const params = {};
      if (cabinetFilter !== 'all') params.cabinetId = cabinetFilter;
      const res = await APIbridge.getAllWorkflowDetails(params);
      setDetailedData(res.data || []);
      setReportTimestamp(Date.now());
    } catch (error) {
      console.error('Failed to fetch detailed data:', error);
    } finally {
      setTimeout(() => setLoading(false), 200);
    }
  }, [cabinetFilter]);

  useEffect(() => {
    let active = true;
    (async () => {
      if (!active) return;
      await fetchCabinets();
    })();
    return () => { active = false; };
  }, [fetchCabinets]);

  useEffect(() => {
    let active = true;
    (async () => {
      if (!active) return;
      await fetchData();
      if (!active) return;
      setCurrentPage(1);
      setUserPage(1);
      setTrendPage(1);
      setLatePage(1);
    })();
    return () => { active = false; };
  }, [fetchData]);

  const handleRefresh = () => {
    fetchData();
  };

  const handleResetFilters = () => {
    setStatusFilter('All');
    setCabinetFilter('all');
    setWorkflowFilter('All');
    setFromDate('');
    setToDate('');

    setColumnFilters({
      document_name: '',
      cabinet_name: '',
      triggered_by: '',
      workflow_name: '',
      approver: '',
      status: '',
      triggered_date: '',
      date: ''
    });

    setCurrentPage(1);
    setUserPage(1);
    setTrendPage(1);
    setLatePage(1);
  };

  const handleColumnFilterChange = (key, value) => {
    setColumnFilters(prev => ({ ...prev, [key]: value }));
    setCurrentPage(1);
  };

  const uniqueWorkflows = useMemo(() => {
    const wfs = new Set();
    detailedData.forEach(d => { if(d.workflow_name) wfs.add(d.workflow_name) });
    return Array.from(wfs).sort();
  }, [detailedData]);

  // Group tasks by workflow run so each document appears once with all its approvers
  const documentLevelData = useMemo(() => {
    const map = new Map();
    (detailedData || []).forEach(row => {
      const key = row.run_id ? String(row.run_id) : `${row.document_id || row.document_numeric_id}_${row.workflow_name}`;
      if (!map.has(key)) {
        map.set(key, {
          ...row,
          approver_emails: row.approver_email ? [row.approver_email] : [],
          task_statuses: row.task_status ? [row.task_status] : [],
          tasks: [row]
        });
      } else {
        const existing = map.get(key);
        if (row.approver_email && !existing.approver_emails.includes(row.approver_email)) {
          existing.approver_emails.push(row.approver_email);
        }
        if (row.task_status && !existing.task_statuses.includes(row.task_status)) {
          existing.task_statuses.push(row.task_status);
        }
        existing.tasks.push(row);
      }
    });

    return Array.from(map.values()).map(item => {
      const approverDisplay = item.approver_emails.length > 0 ? item.approver_emails.join(', ') : (item.approver_email || '-');
      const runStatusRaw = String(item.run_status || '').trim();
      const runStatusLower = runStatusRaw.toLowerCase();
      let effectiveStatus = runStatusRaw || item.task_status || 'Pending';
      if (runStatusLower === 'completed' || runStatusLower === 'approved') {
        effectiveStatus = 'Completed';
      } else if (runStatusLower === 'rejected') {
        effectiveStatus = 'Rejected';
      } else if (runStatusLower === 'cancelled') {
        effectiveStatus = 'Cancelled';
      } else if (runStatusLower === 'running' || item.task_statuses.includes('Pending')) {
        effectiveStatus = 'Pending';
      }
      return {
        ...item,
        approver_email: approverDisplay,
        task_status: effectiveStatus,
        raw_approvers: item.approver_emails
      };
    });
  }, [detailedData]);

  // Local filtering based on all criteria
  const filteredData = useMemo(() => {
    let data = documentLevelData;

    if (cabinetFilter !== 'all') {
      data = data.filter(row => {
        const cId = (row.cabinet_id || '').toString();
        const cName = (row.cabinet_name || '').toString().toLowerCase();
        const target = cabinetFilter.toString().toLowerCase();
        return cId === target || cName === target;
      });
    }
    
    if (statusFilter !== 'All' && statusFilter !== 'Enabled') {
      data = data.filter(row => {
        const status = (row.task_status || row.run_status || '').toLowerCase();
        if (statusFilter === 'Approval' || statusFilter === 'Completed') return status === 'approved' || status === 'completed';
        if (statusFilter === 'Rejected') return status === 'rejected';
        if (statusFilter === 'Pending') return status === 'pending' || status === 'running';
        if (statusFilter === 'Cancelled') return status === 'cancelled';
        if (statusFilter === 'Triggered') return true; 
        return true;
      });
    }

    if (workflowFilter !== 'All') {
      data = data.filter(row => row.workflow_name === workflowFilter);
    }

    if (fromDate) {
      const from = new Date(fromDate).getTime();
      data = data.filter(row => new Date(row.created_at || row.trigger_date || row.actioned_at).getTime() >= from);
    }
    if (toDate) {
      const to = new Date(toDate);
      to.setHours(23, 59, 59, 999);
      data = data.filter(row => new Date(row.created_at || row.trigger_date || row.actioned_at).getTime() <= to.getTime());
    }

    return data.filter(row => {
      if (columnFilters.document_name && !row.document_name?.toLowerCase().includes(columnFilters.document_name.toLowerCase())) return false;
      if (columnFilters.cabinet_name && !row.cabinet_name?.toLowerCase().includes(columnFilters.cabinet_name.toLowerCase())) return false;
      if (columnFilters.triggered_by && !row.triggered_by?.toLowerCase().includes(columnFilters.triggered_by.toLowerCase())) return false;
      if (columnFilters.workflow_name && !row.workflow_name?.toLowerCase().includes(columnFilters.workflow_name.toLowerCase())) return false;
      if (columnFilters.approver && !row.approver_email?.toLowerCase().includes(columnFilters.approver.toLowerCase())) return false;
      if (columnFilters.status && !(row.task_status || row.run_status)?.toLowerCase().includes(columnFilters.status.toLowerCase())) return false;
      if (columnFilters.triggered_date) {
        const query = columnFilters.triggered_date.trim().toLowerCase();
        const rawDate = row.trigger_date || row.created_at;
        const formatted = rawDate ? formatDateTime(rawDate).toLowerCase() : '';
        const iso = rawDate ? new Date(rawDate).toLocaleString().toLowerCase() : '';
        const rawStr = rawDate ? String(rawDate).toLowerCase() : '';
        const queryNorm = query.replace(/\//g, '-');
        const formattedNorm = formatted.replace(/\//g, '-');
        const isoNorm = iso.replace(/\//g, '-');
        if (!formatted.includes(query) && !iso.includes(query) && !rawStr.includes(query) &&
            !formattedNorm.includes(queryNorm) && !isoNorm.includes(queryNorm)) return false;
      }
      if (columnFilters.date) {
        const query = columnFilters.date.trim().toLowerCase();
        const rawDate = row.actioned_at;
        const formatted = rawDate ? formatDateTime(rawDate).toLowerCase() : '';
        const iso = rawDate ? new Date(rawDate).toLocaleString().toLowerCase() : '';
        const rawStr = rawDate ? String(rawDate).toLowerCase() : '';
        const queryNorm = query.replace(/\//g, '-');
        const formattedNorm = formatted.replace(/\//g, '-');
        const isoNorm = iso.replace(/\//g, '-');
        if (!formatted.includes(query) && !iso.includes(query) && !rawStr.includes(query) &&
            !formattedNorm.includes(queryNorm) && !isoNorm.includes(queryNorm)) return false;
      }
      return true;
    });
  }, [documentLevelData, cabinetFilter, statusFilter, workflowFilter, fromDate, toDate, columnFilters]);

  const filteredCabinets = useMemo(() => {
    let data = cabinets;
    if (cabinetFilter !== 'all') {
      data = data.filter(c => c.cabinet_id.toString() === cabinetFilter.toString());
    }
    if (workflowFilter !== 'All') {
      data = data.filter(c => c.workflow_name === workflowFilter);
    }
    if (fromDate) {
      const from = new Date(fromDate).getTime();
      data = data.filter(c => new Date(c.workflow_created_at || c.created_at).getTime() >= from);
    }
    if (toDate) {
      const to = new Date(toDate);
      to.setHours(23, 59, 59, 999);
      data = data.filter(c => new Date(c.workflow_created_at || c.created_at).getTime() <= to.getTime());
    }
    return data;
  }, [cabinets, cabinetFilter, workflowFilter, fromDate, toDate]);

  // Convert cabinets to a mock audit trail history
  const auditTrailData = useMemo(() => {
    let history = [];
    filteredCabinets.forEach(c => {
      if (c.workflow_name) {
        if (c.audit_history && Array.isArray(c.audit_history) && c.audit_history.length > 0) {
          c.audit_history.forEach(log => {
            history.push({
              cabinet_id: c.cabinet_id + '_' + Math.random().toString(36).substr(2, 5),
              cabinet_name: c.cabinet_name,
              workflow_name: c.workflow_name,
              action_taken: log.action_taken || 'Workflow Edited',
              action_date: log.action_date || new Date().toISOString(),
              performed_by: log.performed_by || 'Unknown User',
              status: log.status || 'Updated'
            });
          });
        } else {
          history.push({
            cabinet_id: c.cabinet_id,
            cabinet_name: c.cabinet_name,
            workflow_name: c.workflow_name,
            action_taken: 'Workflow Configuration Initialized',
            action_date: c.workflow_created_at || c.created_at || new Date().toISOString(),
            performed_by: 'System',
            status: c.is_active ? 'Enabled' : 'Disabled'
          });
        }
      } else {
        history.push({
          cabinet_id: c.cabinet_id,
          cabinet_name: c.cabinet_name,
          workflow_name: 'None',
          action_taken: 'Cabinet Created without Workflow',
          action_date: c.created_at || new Date().toISOString(),
          performed_by: 'System',
          status: 'No Workflow'
        });
      }
    });
    return history.sort((a,b) => new Date(b.action_date) - new Date(a.action_date));
  }, [filteredCabinets]);

  const totalPages = Math.ceil((statusFilter === 'Enabled' ? auditTrailData.length : filteredData.length) / itemsPerPage);
  const paginatedData = useMemo(() => {
    const startIndex = (currentPage - 1) * itemsPerPage;
    const dataToPaginate = statusFilter === 'Enabled' ? auditTrailData : filteredData;
    return dataToPaginate.slice(startIndex, startIndex + itemsPerPage);
  }, [filteredData, auditTrailData, currentPage, statusFilter]);

  const { kpis, chartData } = useMemo(() => {
    const userStats = {};
    const lateApprovals = {};
    const lateItems = [];
    const trendStats = {};
    let totalApproved = 0;
    let totalRejected = 0;
    let totalPending = 0;
    let totalCancelled = 0;
    let totalApprovalTimeHours = 0;
    let approvedCountWithTime = 0;
    let totalLatePending = 0;
    let totalLateApproved = 0;
    const nowMs = reportTimestamp;

    const formatDate = (dateStr) => {
      const d = new Date(dateStr);
      if (isNaN(d.getTime())) return 'Unknown';
      const y = d.getFullYear();
      const m = String(d.getMonth() + 1).padStart(2, '0');
      const day = String(d.getDate()).padStart(2, '0');
      return `${y}-${m}-${day}`;
    };

    filteredData.forEach(row => {
      const approvers = (row.raw_approvers && row.raw_approvers.length > 0)
        ? row.raw_approvers
        : [row.approver_email || row.triggered_by || 'Unassigned'];

      const dateKey = formatDate(row.actioned_at || row.trigger_date || row.created_at);
      if (dateKey !== 'Unknown' && !trendStats[dateKey]) {
        trendStats[dateKey] = { dateKey, Approved: 0, Rejected: 0, Pending: 0, Cancelled: 0 };
      }

      const status = row.task_status || row.run_status;
      const triggerTime = row.trigger_date || row.created_at;
      const actionedTime = row.actioned_at;

      // User stats across distinct approvers
      approvers.forEach(u => {
        if (!userStats[u]) {
          userStats[u] = { user: u, Approved: 0, Rejected: 0, Pending: 0, Cancelled: 0 };
        }
        if (status === 'Approved' || status === 'Completed') {
          userStats[u].Approved++;
        } else if (status === 'Rejected') {
          userStats[u].Rejected++;
        } else if (status === 'Cancelled') {
          userStats[u].Cancelled++;
        } else if (status === 'Pending' || status === 'Running') {
          userStats[u].Pending++;
        }
      });

      if (status === 'Approved' || status === 'Completed') {
        if (dateKey !== 'Unknown') trendStats[dateKey].Approved++;
        totalApproved++;
        
        if (actionedTime && triggerTime) {
          const diffMs = new Date(actionedTime).getTime() - new Date(triggerTime).getTime();
          const diffHours = diffMs / (1000 * 60 * 60);
          if (!isNaN(diffHours) && diffHours >= 0) {
            totalApprovalTimeHours += diffHours;
            approvedCountWithTime++;
            
            if (diffHours > 24) { 
              approvers.forEach(user => {
                if (!lateApprovals[user]) lateApprovals[user] = { user, Late: 0 };
                lateApprovals[user].Late++;
                totalLateApproved++;

                lateItems.push({
                  id: `${user}-${row.document_name}-${diffHours}`,
                  user,
                  document_name: row.document_name || 'Document',
                  cabinet_name: row.cabinet_name || '-',
                  workflow_name: row.workflow_name || 'Workflow',
                  hours: diffHours,
                  formattedHours: diffHours >= 48 ? `${(diffHours / 24).toFixed(1)} days` : `${diffHours.toFixed(1)} hrs`,
                  type: 'Approved Late',
                  status: 'Approved',
                  date: actionedTime
                });
              });
            }
          }
        }
      }
      else if (status === 'Rejected') {
        if (dateKey !== 'Unknown') trendStats[dateKey].Rejected++;
        totalRejected++;
      }
      else if (status === 'Cancelled') {
        if (dateKey !== 'Unknown') trendStats[dateKey].Cancelled++;
        totalCancelled++;
      }
      else if (status === 'Pending' || status === 'Running') {
        if (dateKey !== 'Unknown') trendStats[dateKey].Pending++;
        totalPending++;

        // Track pending tasks that are overdue (> 24 hours waiting)
        if (triggerTime) {
          const diffMs = nowMs - new Date(triggerTime).getTime();
          const diffHours = diffMs / (1000 * 60 * 60);
          if (!isNaN(diffHours) && diffHours > 24) {
            approvers.forEach(user => {
              if (!lateApprovals[user]) lateApprovals[user] = { user, Late: 0 };
              lateApprovals[user].Late++;
              totalLatePending++;

              lateItems.push({
                id: `${user}-${row.document_name}-${diffHours}`,
                user,
                document_name: row.document_name || 'Document',
                cabinet_name: row.cabinet_name || '-',
                workflow_name: row.workflow_name || 'Workflow',
                hours: diffHours,
                formattedHours: diffHours >= 48 ? `${(diffHours / 24).toFixed(1)} days overdue` : `${diffHours.toFixed(1)} hrs overdue`,
                type: 'Pending Overdue',
                status: 'Pending',
                date: triggerTime
              });
            });
          }
        }
      }
    });

    // Sort late items with longest overdue first
    lateItems.sort((a, b) => b.hours - a.hours);

    // Sort users by total activity
    const sortedUserStats = Object.values(userStats).sort((a, b) => 
      ((b.Approved || 0) + (b.Rejected || 0) + (b.Pending || 0)) - ((a.Approved || 0) + (a.Rejected || 0) + (a.Pending || 0))
    );

    const avgApprovalTime = approvedCountWithTime > 0 
      ? (totalApprovalTimeHours / approvedCountWithTime).toFixed(1) 
      : 0;

    const sortedTrend = Object.values(trendStats)
      .sort((a,b) => new Date(a.dateKey) - new Date(b.dateKey))
      .map(item => {
        const d = new Date(item.dateKey);
        const displayDate = d.toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' });
        return {
          ...item,
          date: displayDate
        };
      });

    return {
      kpis: {
        total: filteredData.length,
        approved: totalApproved,
        rejected: totalRejected,
        pending: totalPending,
        cancelled: totalCancelled,
        avgTime: avgApprovalTime
      },
      chartData: {
        userStats: sortedUserStats,
        lateApprovals: Object.values(lateApprovals),
        lateItems,
        totalLatePending,
        totalLateApproved,
        trendStats: sortedTrend,
        pieData: [
          { name: 'Approved', value: totalApproved },
          { name: 'Pending', value: totalPending },
          { name: 'Rejected', value: totalRejected },
          { name: 'Cancelled', value: totalCancelled }
        ]
      }
    };
  }, [filteredData, reportTimestamp]);

  // Chart Paging Slices
  const usersPerPage = 5;
  const paginatedUserStats = useMemo(() => {
    return chartData.userStats.slice((userPage - 1) * usersPerPage, userPage * usersPerPage);
  }, [chartData.userStats, userPage]);

  // Dynamic Y-axis scale in multiples of 3 (3, 6, 9, 12...)
  const { userMaxVal, userTicks } = useMemo(() => {
    let max = 0;
    paginatedUserStats.forEach(u => {
      const tot = (u.Approved || 0) + (u.Rejected || 0);
      if (tot > max) max = tot;
    });
    const ceiling = Math.max(12, Math.ceil(max / 3) * 3);
    const ticks = [];
    const step = ceiling <= 15 ? 3 : Math.ceil(ceiling / 5 / 3) * 3;
    for (let i = 0; i <= ceiling; i += step) {
      ticks.push(i);
    }
    return { userMaxVal: ceiling, userTicks: ticks };
  }, [paginatedUserStats]);

  const daysPerPage = 7;
  const paginatedTrendStats = useMemo(() => {
    return chartData.trendStats.slice((trendPage - 1) * daysPerPage, trendPage * daysPerPage);
  }, [chartData.trendStats, trendPage]);

  const latePerPage = 5;
  const paginatedLateItems = useMemo(() => {
    return (chartData.lateItems || []).slice((latePage - 1) * latePerPage, latePage * latePerPage);
  }, [chartData.lateItems, latePage]);

  const exportToExcel = () => {
    const exportData = statusFilter === 'Enabled'
      ? auditTrailData.map(c => ({
          'Cabinet Name': c.cabinet_name,
          'Workflow Name': c.workflow_name,
          'Action Taken': c.action_taken,
          'Performed By': c.performed_by,
          'Action Date': new Date(c.action_date).toLocaleString(),
          'Status': c.status
        }))
      : filteredData.map(row => ({
          'Cabinet Name': row.cabinet_name || '-',
          'Document Name': row.document_name,
          'Triggered From': row.triggered_by || 'System User',
          'Workflow Name': row.workflow_name,
          'Step Number': row.step_number || 1,
          'Approver / Action By': row.approver_email || 'Pending',
          'Status': row.task_status || row.run_status,
          'Comments': row.comment || '',
          'Triggered Date': row.trigger_date ? new Date(row.trigger_date).toLocaleString() : '-',
          'Action Date': row.actioned_at ? new Date(row.actioned_at).toLocaleString() : (row.trigger_date ? new Date(row.trigger_date).toLocaleString() : '-'),
          'Pending Actions': row.pending_count || 0
        }));

    const ws = XLSX.utils.json_to_sheet(exportData);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, "Workflow_Report");
    XLSX.writeFile(wb, `Workflow_Execution_Report_${new Date().toISOString().split('T')[0]}.xlsx`);
  };

  const PIE_COLORS = ['#10b981', '#f43f5e', '#f59e0b'];

  const statusOptions = [
    { value: 'All', label: 'All Statuses' },
    { value: 'Approval', label: 'Approval' },
    { value: 'Rejected', label: 'Rejected' },
    { value: 'Pending', label: 'Pending' },
    { value: 'Cancelled', label: 'Cancelled' },
    { value: 'Triggered', label: 'Triggered' },
    { value: 'Completed', label: 'Completed' },
    { value: 'Enabled', label: 'Workflow Config (Audit)' }
  ];

  const cabinetOptions = useMemo(() => {
    const map = new Map();
    (systemCabinets || []).forEach(c => {
      const name = c.name || c.cabinet_name;
      const id = c.id || c.cabinet_id;
      if (name && id && !map.has(String(id))) {
        map.set(String(id), { value: String(id), label: name });
      }
    });
    (cabinets || []).forEach(c => {
      const id = String(c.cabinet_id);
      const name = c.cabinet_name || c.name;
      if (id && name && !map.has(id)) {
        map.set(id, { value: id, label: name });
      }
    });
    const sorted = Array.from(map.values()).sort((a, b) => a.label.localeCompare(b.label));
    return [
      { value: 'all', label: 'All Cabinets' },
      ...sorted
    ];
  }, [cabinets, systemCabinets]);

  const selectedCabinetWorkflows = useMemo(() => {
    if (cabinetFilter === 'all') return [];
    return (cabinets || []).filter(c => String(c.cabinet_id) === String(cabinetFilter));
  }, [cabinets, cabinetFilter]);

  const selectedCabinetName = useMemo(() => {
    if (cabinetFilter === 'all') return '';
    const found = cabinetOptions.find(o => String(o.value) === String(cabinetFilter));
    return found?.label || '';
  }, [cabinetOptions, cabinetFilter]);

  const hasPublishedWorkflow = useMemo(() => {
    if (cabinetFilter === 'all') return true;
    return selectedCabinetWorkflows.some(c => c.workflow_id && Boolean(c.is_active));
  }, [selectedCabinetWorkflows, cabinetFilter]);

  const workflowOptions = [
    { value: 'All', label: 'All Workflows' },
    ...uniqueWorkflows.map(wf => ({ value: wf, label: wf }))
  ];

  const hasActiveFilters = Boolean(
    statusFilter !== 'All' || 
    cabinetFilter !== 'all' || 
    workflowFilter !== 'All' || 
    fromDate || 
    toDate
  );

  return (
    // Outer Container
    <div className="absolute inset-0 w-full h-full bg-slate-50 flex flex-col font-sans text-sm overflow-hidden z-20">
      
      {/* 1. Top Fixed Header matching Model */}
      <div className="bg-white border-b border-slate-200 px-6 py-3.5 flex items-center justify-between shrink-0 shadow-2xs z-30">
        <div className="flex items-center gap-3">
          <Tooltip content="Back to Reports">
            <button 
              onClick={() => navigate('/reports')} 
              className="p-1.5 hover:bg-slate-100 rounded-lg text-slate-600 hover:text-slate-900 transition-colors flex items-center justify-center cursor-pointer"
            >
              <ArrowLeft size={18} strokeWidth={2.2} /> 
            </button>
          </Tooltip>
          
          <div className="w-8 h-8 rounded-lg bg-blue-50 border border-blue-100 flex items-center justify-center text-blue-600 shadow-3xs shrink-0">
            <BarChart2 size={16} strokeWidth={2.2} />
          </div>

          <h1 className="text-lg font-bold text-slate-800 tracking-tight">
            Workflow Execution Report
          </h1>
        </div>
        
        {/* Right Action Buttons */}
        <div className="flex items-center gap-2">
          {/* Toggle View Mode (List vs Dash) */}
          <ReportViewModeToggle viewMode={viewMode} onChange={setViewMode} />
          
          <Tooltip content="Refresh Report Data">
            <button 
              onClick={handleRefresh} 
              className="p-2 bg-white hover:bg-slate-50 text-slate-600 hover:text-slate-900 border border-slate-200 rounded-lg shadow-2xs transition-colors cursor-pointer group"
            >
              <RefreshCw size={14} className={loading ? 'animate-spin text-blue-600' : 'group-hover:text-blue-600'} />
            </button>
          </Tooltip>
          
          <Tooltip content="Export Report to Excel">
            <button 
              onClick={exportToExcel} 
              className="flex items-center gap-2 px-4 py-2 bg-blue-600 hover:bg-blue-700 active:bg-blue-800 text-white font-medium rounded-lg text-xs shadow-sm transition-colors cursor-pointer"
            >
              <Download size={14} strokeWidth={2} /> 
              <span>Export Report</span>
            </button>
          </Tooltip>
        </div>
      </div>

      {/* 2. Top Collapsible Filter Bar matching Model */}
      {isFilterOpen ? (
        <div className="bg-white border-b border-slate-200 px-6 py-3.5 shrink-0 z-20 shadow-2xs transition-all duration-200">
          <div className="flex flex-wrap items-end gap-3 w-full">
            {/* 1. Cabinet Name */}
            <TopFilterDropdown
              label="Cabinet Name"
              value={cabinetFilter}
              options={cabinetOptions}
              onChange={(val) => {
                setCabinetFilter(val);
                setCurrentPage(1);
              }}
              minWidth="min-w-[180px]"
            />

            {/* 2. Workflow Status */}
            <TopFilterDropdown
              label="Workflow Status"
              value={statusFilter}
              options={statusOptions}
              onChange={(val) => {
                setStatusFilter(val);
                setCurrentPage(1);
              }}
              minWidth="min-w-[160px]"
            />

            {/* 3. From Date */}
            <TopDatePicker
              label="From Date"
              value={fromDate}
              onChange={(val) => {
                setFromDate(val);
                setCurrentPage(1);
              }}
              placeholder="DD-MM-YYYY"
              maxDate={toDate || undefined}
            />

            {/* 4. To Date */}
            <TopDatePicker
              label="To Date"
              value={toDate}
              onChange={(val) => {
                setToDate(val);
                setCurrentPage(1);
              }}
              placeholder="DD-MM-YYYY"
              minDate={fromDate || undefined}
            />

            {/* 5. Workflow Name */}
            <TopFilterDropdown
              label="Workflow Name"
              value={workflowFilter}
              options={workflowOptions}
              onChange={(val) => {
                setWorkflowFilter(val);
                setCurrentPage(1);
              }}
              minWidth="min-w-[180px]"
            />

            {/* Collapse & Reset Buttons with chevron directly above Reset */}
            <div className="flex flex-col items-end shrink-0 self-end">
              <div className="h-[21px] flex items-center justify-end w-full mb-1.5">
                <Tooltip content="Close Filters">
                  <button
                    type="button"
                    onClick={() => setIsFilterOpen(false)}
                    className="text-slate-400 hover:text-slate-700 transition-colors cursor-pointer p-0.5 bg-transparent border-none"
                  >
                    <ChevronUp size={18} />
                  </button>
                </Tooltip>
              </div>
              <div className="h-[42px] flex items-center justify-end">
                {hasActiveFilters && (
                  <Tooltip content="Reset Filters">
                    <button
                      type="button"
                      onClick={handleResetFilters}
                      className="h-[42px] w-[42px] bg-white hover:bg-slate-50 active:bg-slate-100 text-slate-700 border border-slate-300 rounded-lg shadow-2xs flex items-center justify-center transition-colors cursor-pointer"
                    >
                      <RotateCcw size={16} strokeWidth={2} className="text-slate-500 hover:text-slate-800" />
                    </button>
                  </Tooltip>
                )}
              </div>
            </div>
          </div>
        </div>
      ) : (
        /* Collapsed Bar with only arrow alone (down arrow) directly aligned above Reset position */
        <div className="bg-white border-b border-slate-200 px-6 py-1 flex justify-end items-center shrink-0 z-20">
          <Tooltip content="Open Filters">
            <button
              type="button"
              onClick={() => setIsFilterOpen(true)}
              className="text-slate-400 hover:text-slate-700 transition-colors cursor-pointer p-0.5 bg-transparent border-none"
            >
              <ChevronDown size={18} />
            </button>
          </Tooltip>
        </div>
      )}

      {/* 3. Main Content Area (Full width, no left sidebar) */}
      <div className="flex-1 flex flex-col relative overflow-hidden bg-white min-h-0">
        
        {viewMode === 'Chart' && statusFilter !== 'Enabled' ? (
          cabinetFilter !== 'all' && !hasPublishedWorkflow && filteredData.length === 0 && !loading ? (
            <div className="flex-1 flex items-center justify-center p-12 bg-slate-50/50">
              <div className="bg-white p-8 rounded-xl border border-slate-200 shadow-sm max-w-md w-full text-center space-y-2">
                <div className="w-12 h-12 rounded-xl bg-amber-50 text-amber-600 flex items-center justify-center mx-auto border border-amber-100 mb-3">
                  <GitBranch size={24} />
                </div>
                <p className="text-base font-bold text-slate-800">No Workflow Configured / Published for this Cabinet</p>
                <p className="text-xs text-slate-500">Cabinet "{selectedCabinetName}" does not have an active or published workflow.</p>
              </div>
            </div>
          ) : (
            // CHART VIEW (BI Dashboard Model)
            <div className="flex-1 overflow-auto p-6 bg-slate-50/50">
              {/* KPI Cards Row */}
              <div className="grid grid-cols-1 md:grid-cols-6 gap-4 mb-6">
                <div className="bg-white p-4 rounded-lg border border-slate-200 shadow-sm flex flex-col">
                  <span className="text-slate-500 text-xs font-semibold uppercase flex items-center gap-1.5 mb-1"><FileText size={14}/> Actions</span>
                  <span className="text-2xl font-bold text-slate-800">{kpis.total}</span>
                </div>
                <div className="bg-white p-4 rounded-lg border border-slate-200 shadow-sm flex flex-col">
                  <span className="text-slate-500 text-xs font-semibold uppercase flex items-center gap-1.5 mb-1"><CheckCircle2 size={14} className="text-emerald-500"/> Approved Count</span>
                  <span className="text-2xl font-bold text-emerald-600">{kpis.approved}</span>
                </div>
                <div className="bg-white p-4 rounded-lg border border-slate-200 shadow-sm flex flex-col">
                  <span className="text-slate-500 text-xs font-semibold uppercase flex items-center gap-1.5 mb-1"><XCircle size={14} className="text-rose-500"/> Rejected Count</span>
                  <span className="text-2xl font-bold text-rose-600">{kpis.rejected}</span>
                </div>
                <div className="bg-white p-4 rounded-lg border border-slate-200 shadow-sm flex flex-col">
                  <span className="text-slate-500 text-xs font-semibold uppercase flex items-center gap-1.5 mb-1"><AlertCircle size={14} className="text-amber-500"/> Pending</span>
                  <span className="text-2xl font-bold text-amber-600">{kpis.pending}</span>
                </div>
                <div className="bg-white p-4 rounded-lg border border-slate-200 shadow-sm flex flex-col">
                  <span className="text-slate-500 text-xs font-semibold uppercase flex items-center gap-1.5 mb-1"><XCircle size={14} className="text-slate-400"/> Cancelled</span>
                  <span className="text-2xl font-bold text-slate-600">{kpis.cancelled}</span>
                </div>
                <div className="bg-white p-4 rounded-lg border border-slate-200 shadow-sm flex flex-col">
                  <span className="text-slate-500 text-xs font-semibold uppercase flex items-center gap-1.5 mb-1"><Clock size={14} className="text-indigo-500"/> Avg Approval Time</span>
                  <span className="text-2xl font-bold text-indigo-700">{kpis.avgTime} <span className="text-sm font-medium">hrs</span></span>
                </div>
              </div>

              <div className="grid grid-cols-1 xl:grid-cols-2 gap-6 mb-6">
                {/* 1. Approval Trend (7 days per page with pagination) */}
                <div className="bg-white p-5 rounded-lg border border-slate-200 shadow-sm flex flex-col justify-between">
                  <div>
                    <h3 className="text-slate-700 font-bold mb-1">Approval Trend</h3>
                    <p className="text-xs text-slate-400 mb-4">Volume of actions over time (7 days per page)</p>
                    <div className="h-64">
                      {paginatedTrendStats.length > 0 ? (
                        <ResponsiveContainer width="100%" height="100%">
                          <ComposedChart data={paginatedTrendStats}>
                            <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#e2e8f0"/>
                            <XAxis dataKey="date" tick={{fontSize: 11}} stroke="#64748b" interval={0} />
                            <YAxis allowDecimals={false} tick={{fontSize: 11}} stroke="#64748b" />
                            <RechartsTooltip content={<CustomChartTooltip />} cursor={{fill: '#f8fafc'}} />
                            <Legend wrapperStyle={{ fontSize: '11px' }}/>
                            <Bar dataKey="Approved" stackId="a" fill="#10b981" />
                            <Bar dataKey="Rejected" stackId="a" fill="#f43f5e" />
                            <Line type="monotone" dataKey="Pending" stroke="#f59e0b" strokeWidth={2} dot={{r: 3}} />
                          </ComposedChart>
                        </ResponsiveContainer>
                      ) : (
                        <div className="h-full flex items-center justify-center text-slate-400">
                          No trend data available for selected filter
                        </div>
                      )}
                    </div>
                  </div>
                  <ChartPagination
                    currentPage={trendPage}
                    totalItems={chartData.trendStats.length}
                    itemsPerPage={daysPerPage}
                    onPageChange={setTrendPage}
                    itemLabel="days"
                  />
                </div>

                {/* 2. Actions by User (5 users per page with dynamic Y-axis 3, 6, 9, 12...) */}
                <div className="bg-white p-5 rounded-lg border border-slate-200 shadow-sm flex flex-col justify-between">
                  <div>
                    <h3 className="text-slate-700 font-bold mb-1">Actions by User</h3>
                    <p className="text-xs text-slate-400 mb-4">Approved/Rejected distribution per user (5 users per page)</p>
                    <div className="h-64">
                      {paginatedUserStats.length > 0 ? (
                        <ResponsiveContainer width="100%" height="100%">
                          <BarChart data={paginatedUserStats}>
                            <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#e2e8f0"/>
                            <XAxis dataKey="user" tick={{fontSize: 11}} stroke="#64748b" interval={0} />
                            <YAxis 
                              allowDecimals={false} 
                              domain={[0, userMaxVal]}
                              ticks={userTicks}
                              tick={{fontSize: 11}} 
                              stroke="#64748b" 
                            />
                            <RechartsTooltip content={<CustomChartTooltip />} cursor={{fill: '#f8fafc'}} />
                            <Legend wrapperStyle={{ fontSize: '11px' }}/>
                            <Bar dataKey="Approved" stackId="a" fill="#10b981" radius={[0,0,4,4]} />
                            <Bar dataKey="Rejected" stackId="a" fill="#f43f5e" radius={[4,4,0,0]} />
                          </BarChart>
                        </ResponsiveContainer>
                      ) : (
                        <div className="h-full flex items-center justify-center text-slate-400">
                          No user actions found
                        </div>
                      )}
                    </div>
                  </div>
                  <ChartPagination
                    currentPage={userPage}
                    totalItems={chartData.userStats.length}
                    itemsPerPage={usersPerPage}
                    onPageChange={setUserPage}
                    itemLabel="users"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 xl:grid-cols-2 gap-6">
                {/* 3. Actions by Status (No hidden percentages, clear count + percent for all statuses) */}
                <div className="bg-white p-5 rounded-lg border border-slate-200 shadow-sm flex flex-col justify-between">
                  <div>
                    <h3 className="text-slate-700 font-bold mb-1">Actions by Status</h3>
                    <p className="text-xs text-slate-400 mb-2">Percentage and volume of total actions by status</p>
                    <div className="h-64 flex items-center justify-center">
                      <ResponsiveContainer width="100%" height="100%">
                        <PieChart>
                          <Pie 
                            data={chartData.pieData.filter(d => d.value > 0)} 
                            cx="50%"
                            cy="45%"
                            innerRadius={45} 
                            outerRadius={70} 
                            paddingAngle={3} 
                            dataKey="value"
                            label={({ percent, value }) => {
                              if (!value || value === 0) return '';
                              const pct = (percent * 100);
                              return pct < 1 && pct > 0 ? `${pct.toFixed(1)}%` : `${Math.round(pct)}%`;
                            }}
                            labelLine={true}
                          >
                            {chartData.pieData.filter(d => d.value > 0).map((entry, index) => {
                              const colorMap = {
                                'Approved': '#10b981',
                                'Pending': '#f59e0b',
                                'Rejected': '#f43f5e',
                                'Cancelled': '#94a3b8'
                              };
                              return (
                                <Cell key={`cell-${index}`} fill={colorMap[entry.name] || PIE_COLORS[index % PIE_COLORS.length]} />
                              );
                            })}
                          </Pie>
                          <RechartsTooltip content={<CustomChartTooltip />} />
                          <Legend 
                            verticalAlign="bottom" 
                            height={40} 
                            iconType="circle" 
                            wrapperStyle={{ fontSize: '11px', paddingTop: '6px' }}
                            formatter={(value, entry) => {
                              const list = chartData?.pieData || [];
                              const item = (entry && entry.payload) || list.find(d => d.name === value) || {};
                              const total = list.reduce((acc, curr) => acc + (curr.value || 0), 0);
                              const val = item.value || 0;
                              const pct = total > 0 ? ((val / total) * 100).toFixed(1) : '0';
                              return (
                                <span className="text-slate-700 font-medium">
                                  {value}: <span className="font-bold text-slate-900">{pct}%</span> ({val})
                                </span>
                              );
                            }}
                          />
                        </PieChart>
                      </ResponsiveContainer>
                    </div>
                  </div>
                </div>

                {/* 4. Users Approving Late & Overdue Tracking (Shows User, Document, and Pending Overdue) */}
                <div className="bg-white p-5 rounded-lg border border-slate-200 shadow-sm flex flex-col justify-between">
                  <div>
                    <div className="flex items-center justify-between mb-1">
                      <h3 className="text-slate-700 font-bold">Users Approving Late</h3>
                      {chartData.lateItems.length > 0 && (
                        <div className="flex items-center gap-1.5 text-xs">
                          {chartData.totalLatePending > 0 && (
                            <span className="px-2 py-0.5 rounded-full font-bold bg-amber-50 text-amber-700 border border-amber-200">
                              {chartData.totalLatePending} Pending Overdue
                            </span>
                          )}
                          {chartData.totalLateApproved > 0 && (
                            <span className="px-2 py-0.5 rounded-full font-bold bg-purple-50 text-purple-700 border border-purple-200">
                              {chartData.totalLateApproved} Late Approved
                            </span>
                          )}
                        </div>
                      )}
                    </div>
                    <p className="text-xs text-slate-400 mb-3">Tasks taking over 24 hours or currently pending overdue</p>

                    <div className="min-h-[220px]">
                      {chartData.lateItems.length > 0 ? (
                        <div className="overflow-x-auto">
                          <table className="w-full text-left text-xs border-collapse">
                            <thead>
                              <tr className="bg-slate-50 border-b border-slate-200 text-slate-600 font-bold">
                                <th className="py-2 px-3">Approver User</th>
                                <th className="py-2 px-3">Document Name</th>
                                <th className="py-2 px-3">Overdue / Taken</th>
                                <th className="py-2 px-3 text-center">Status</th>
                              </tr>
                            </thead>
                            <tbody className="divide-y divide-slate-100">
                              {paginatedLateItems.map((item, idx) => (
                                <tr key={item.id || idx} className="hover:bg-slate-50/70 transition-colors">
                                  <td className="py-2 px-3 font-semibold text-slate-800 max-w-[140px] truncate" title={item.user}>
                                    {item.user}
                                  </td>
                                  <td className="py-2 px-3 text-slate-700 max-w-[180px] truncate" title={item.document_name}>
                                    <div className="flex items-center gap-1.5">
                                      <FileText size={13} className="text-slate-400 shrink-0" />
                                      <span className="truncate">{item.document_name}</span>
                                    </div>
                                  </td>
                                  <td className="py-2 px-3 font-bold text-rose-600 whitespace-nowrap">
                                    {item.formattedHours}
                                  </td>
                                  <td className="py-2 px-3 text-center whitespace-nowrap">
                                    <span className={`inline-block px-2 py-0.5 rounded text-[10px] font-bold ${
                                      item.type === 'Pending Overdue' 
                                        ? 'bg-amber-100 text-amber-800' 
                                        : 'bg-purple-100 text-purple-800'
                                    }`}>
                                      {item.type}
                                    </span>
                                  </td>
                                </tr>
                              ))}
                            </tbody>
                          </table>
                        </div>
                      ) : (
                        <div className="h-48 flex flex-col items-center justify-center text-slate-400 gap-2">
                          <CheckCircle2 size={32} className="text-emerald-500" />
                          <span className="font-semibold text-slate-600">No overdue tasks detected!</span>
                          <span className="text-xs text-slate-400">All workflow actions completed or pending within 24 hours</span>
                        </div>
                      )}
                    </div>
                  </div>

                  <ChartPagination
                    currentPage={latePage}
                    totalItems={chartData.lateItems.length}
                    itemsPerPage={latePerPage}
                    onPageChange={setLatePage}
                    itemLabel="overdue tasks"
                  />
                </div>
              </div>
            </div>
          )
        ) : (
          // TABLE VIEW
          <div className="flex-1 flex flex-col bg-white px-3 sm:px-4 overflow-hidden min-h-0">
            <div className="flex-1 overflow-auto border-x border-slate-200">
              <table className="w-full text-left border-collapse min-w-max">
                <thead className="bg-slate-50 sticky top-0 z-10 border-b border-slate-200 shadow-3xs">
                  {statusFilter === 'Enabled' ? (
                    <tr>
                      <th className="px-3.5 py-3.5 text-xs font-bold uppercase tracking-wider text-slate-700 w-12 text-center border-r border-slate-200">#</th>
                      <th className="px-3.5 py-3.5 text-xs font-bold uppercase tracking-wider text-slate-700 border-r border-slate-200">Cabinet Name</th>
                      <th className="px-3.5 py-3.5 text-xs font-bold uppercase tracking-wider text-slate-700 border-r border-slate-200">Workflow Name</th>
                      <th className="px-3.5 py-3.5 text-xs font-bold uppercase tracking-wider text-slate-700 border-r border-slate-200">Audit Action Taken</th>
                      <th className="px-3.5 py-3.5 text-xs font-bold uppercase tracking-wider text-slate-700 border-r border-slate-200 text-center">Audit Status</th>
                      <th className="px-3.5 py-3.5 text-xs font-bold uppercase tracking-wider text-slate-700 border-r border-slate-200">Performed By</th>
                      <th className="px-3.5 py-3.5 text-xs font-bold uppercase tracking-wider text-slate-700">Action Date</th>
                    </tr>
                  ) : (
                    <>
                      <tr className="bg-slate-50 border-b border-slate-200">
                        <th className="px-3 py-3.5 text-xs font-bold uppercase tracking-wider text-slate-700 w-12 text-center border-r border-slate-200">#</th>
                        <th className="px-3 py-3.5 text-xs font-bold uppercase tracking-wider text-slate-700 border-r border-slate-200">Cabinet Name</th>
                        <th className="px-3 py-3.5 text-xs font-bold uppercase tracking-wider text-slate-700 border-r border-slate-200">Document Name</th>
                        <th className="px-3 py-3.5 text-xs font-bold uppercase tracking-wider text-slate-700 border-r border-slate-200">Triggered From</th>
                        <th className="px-3 py-3.5 text-xs font-bold uppercase tracking-wider text-slate-700 border-r border-slate-200">Workflow Name</th>
                        <th className="px-3 py-3.5 text-xs font-bold uppercase tracking-wider text-slate-700 border-r border-slate-200 text-center">Status</th>
                        <th className="px-3 py-3.5 text-xs font-bold uppercase tracking-wider text-slate-700 border-r border-slate-200">Comments</th>
                        <th className="px-3 py-3.5 text-xs font-bold uppercase tracking-wider text-slate-700 border-r border-slate-200">Action By</th>
                        <th className="px-3 py-3.5 text-xs font-bold uppercase tracking-wider text-slate-700 border-r border-slate-200">Triggered Date</th>
                        <th className="px-3 py-3.5 text-xs font-bold uppercase tracking-wider text-slate-700 border-r border-slate-200">Action Date</th>
                        <th className="px-3 py-3.5 text-xs font-bold uppercase tracking-wider text-slate-700 text-center">Actions</th>
                      </tr>
                      <tr className="bg-slate-50/70 border-b border-slate-200">
                        <td className="p-1.5 border-r border-slate-200 text-center text-slate-300 text-xs"></td>
                        <td className="p-1.5 border-r border-slate-200"><input type="text" value={columnFilters.cabinet_name} onChange={e => handleColumnFilterChange('cabinet_name', e.target.value)} className={getFilterInputClass(columnFilters.cabinet_name)} placeholder="Filter cabinet..." /></td>
                        <td className="p-1.5 border-r border-slate-200"><input type="text" value={columnFilters.document_name} onChange={e => handleColumnFilterChange('document_name', e.target.value)} className={getFilterInputClass(columnFilters.document_name)} placeholder="Filter doc..." /></td>
                        <td className="p-1.5 border-r border-slate-200"><input type="text" value={columnFilters.triggered_by} onChange={e => handleColumnFilterChange('triggered_by', e.target.value)} className={getFilterInputClass(columnFilters.triggered_by)} placeholder="Filter user..." /></td>
                        <td className="p-1.5 border-r border-slate-200"><input type="text" value={columnFilters.workflow_name} onChange={e => handleColumnFilterChange('workflow_name', e.target.value)} className={getFilterInputClass(columnFilters.workflow_name)} placeholder="Filter workflow..." /></td>
                        <td className="p-1.5 border-r border-slate-200"><input type="text" value={columnFilters.status} onChange={e => handleColumnFilterChange('status', e.target.value)} className={getFilterInputClass(columnFilters.status)} placeholder="Filter status..." /></td>
                        <td className="p-1.5 border-r border-slate-200 bg-slate-50/30"></td>
                        <td className="p-1.5 border-r border-slate-200"><input type="text" value={columnFilters.approver} onChange={e => handleColumnFilterChange('approver', e.target.value)} className={getFilterInputClass(columnFilters.approver)} placeholder="Filter approver..." /></td>
                        <td className="p-1.5 border-r border-slate-200"><input type="text" value={columnFilters.triggered_date} onChange={e => handleColumnFilterChange('triggered_date', e.target.value)} className={getFilterInputClass(columnFilters.triggered_date)} placeholder="Filter trigger date..." /></td>
                        <td className="p-1.5 border-r border-slate-200"><input type="text" value={columnFilters.date} onChange={e => handleColumnFilterChange('date', e.target.value)} className={getFilterInputClass(columnFilters.date)} placeholder="Filter action date..." /></td>
                        <td className="p-1.5 bg-slate-50/30"></td>
                      </tr>
                    </>
                  )}
                </thead>
                
                <tbody className="divide-y divide-slate-100">
                  {loading ? (
                    <tr>
                      <td colSpan="11" className="p-16 text-center text-slate-400">
                        <RefreshCw size={32} className="animate-spin mx-auto text-blue-600 mb-3" />
                        <span className="font-medium">Loading report data...</span>
                      </td>
                    </tr>
                  ) : statusFilter === 'Enabled' ? (
                    paginatedData.map((log, idx) => (
                      <tr key={log.cabinet_id + log.action_taken + idx} className="hover:bg-slate-50 transition-colors border-b border-slate-200">
                        <td className="px-3.5 py-2.5 text-slate-400 text-xs text-center font-medium border-r border-slate-200">
                          {(currentPage - 1) * itemsPerPage + idx + 1}
                        </td>
                        <td className="px-3.5 py-2.5 text-slate-800 font-medium whitespace-nowrap border-r border-slate-200">{log.cabinet_name}</td>
                        <td className="px-3.5 py-2.5 text-slate-600 whitespace-nowrap border-r border-slate-200">{log.workflow_name}</td>
                        <td className="px-3.5 py-2.5 text-slate-700 whitespace-nowrap border-r border-slate-200 font-medium">{log.action_taken}</td>
                        <td className="px-3.5 py-2.5 whitespace-nowrap text-center border-r border-slate-200">
                          <span className={`px-2 py-0.5 rounded font-bold uppercase tracking-wider text-[10px] ${log.status === 'Enabled' ? 'bg-emerald-100 text-emerald-700' : log.status === 'Disabled' ? 'bg-rose-100 text-rose-700' : 'bg-slate-100 text-slate-700'}`}>
                            {log.status}
                          </span>
                        </td>
                        <td className="px-3.5 py-2.5 text-slate-700 whitespace-nowrap border-r border-slate-200">{log.performed_by}</td>
                        <td className="px-3.5 py-2.5 text-slate-500 whitespace-nowrap text-[11px]">
                          {log.action_date ? formatDateTime(log.action_date) : '-'}
                        </td>
                      </tr>
                    ))
                  ) : cabinetFilter !== 'all' && !hasPublishedWorkflow && filteredData.length === 0 ? (
                    <tr>
                      <td colSpan="11" className="p-16 text-center text-slate-400">
                        <div className="py-6 space-y-2 max-w-md mx-auto">
                          <div className="w-12 h-12 rounded-xl bg-amber-50 text-amber-600 flex items-center justify-center mx-auto border border-amber-100 mb-3">
                            <GitBranch size={24} />
                          </div>
                          <p className="text-sm font-bold text-slate-800">No Workflow Configured / Published for this Cabinet</p>
                          <p className="text-xs text-slate-500">Cabinet "{selectedCabinetName}" does not have an active or published workflow.</p>
                        </div>
                      </td>
                    </tr>
                  ) : paginatedData.length === 0 ? (
                    <tr><td colSpan="11" className="p-12 text-center text-slate-400">No matching records found.</td></tr>
                  ) : (
                    paginatedData.map((row, idx) => {
                      const rowNumber = (currentPage - 1) * itemsPerPage + idx + 1;
                      const statusStr = (row.task_status || row.run_status || '').toLowerCase();
                      
                      return (
                        <tr key={idx} className="hover:bg-blue-50/20 transition-colors border-b border-slate-100">
                          <td className="px-3.5 py-2.5 text-slate-400 text-xs text-center font-medium border-r border-slate-100">
                            {rowNumber}
                          </td>
                          <td className="px-3.5 py-2.5 text-slate-700 font-semibold whitespace-nowrap border-r border-slate-100">
                            {highlightMatch(row.cabinet_name || '-', columnFilters.cabinet_name)}
                          </td>
                          <td className="px-3.5 py-2.5 text-blue-600 hover:text-blue-800 font-medium whitespace-nowrap border-r border-slate-100">
                            <span 
                              onClick={() => navigate(`/documents/${row.document_id || row.document_numeric_id || row.document_name}`)}
                              className="cursor-pointer hover:underline"
                              title={row.document_name}
                            >
                              {highlightMatch(row.document_name, columnFilters.document_name)}
                            </span>
                          </td>
                          <td className="px-3.5 py-2.5 text-slate-600 whitespace-nowrap border-r border-slate-100">
                            {highlightMatch(row.triggered_by || 'System User', columnFilters.triggered_by)}
                          </td>
                          <td className="px-3.5 py-2.5 text-slate-700 whitespace-nowrap border-r border-slate-100 truncate max-w-[150px]" title={row.workflow_name}>
                            {highlightMatch(row.workflow_name, columnFilters.workflow_name)}
                          </td>
                          <td className="px-3.5 py-2.5 whitespace-nowrap text-center border-r border-slate-100">
                            <span className={`px-2.5 py-0.5 rounded-full font-bold uppercase tracking-wider text-[10px] inline-block
                              ${statusStr === 'approved' || statusStr === 'completed' ? 'bg-emerald-50 text-emerald-700 border border-emerald-200/60' : 
                                statusStr === 'rejected' ? 'bg-rose-50 text-rose-700 border border-rose-200/60' : 
                                statusStr === 'cancelled' ? 'bg-slate-100 text-slate-600 border border-slate-200' :
                                'bg-amber-50 text-amber-700 border border-amber-200/60'}`}>
                              {highlightMatch(row.task_status || row.run_status || 'Pending', columnFilters.status)}
                            </span>
                          </td>
                          <td className="px-3.5 py-2.5 text-slate-500 italic max-w-[200px] truncate border-r border-slate-100" title={row.comment}>
                            {row.comment || '-'}
                          </td>
                          <td className="px-3.5 py-2.5 text-slate-700 whitespace-nowrap border-r border-slate-100">
                            {highlightMatch(row.approver_email || '-', columnFilters.approver)}
                          </td>
                          <td className="px-3.5 py-2.5 text-slate-600 whitespace-nowrap text-xs border-r border-slate-100">
                            {row.trigger_date ? highlightMatch(formatDateTime(row.trigger_date), columnFilters.triggered_date) : '-'}
                          </td>
                          <td className="px-3.5 py-2.5 text-slate-600 whitespace-nowrap text-xs border-r border-slate-100">
                            {row.actioned_at ? highlightMatch(formatDateTime(row.actioned_at), columnFilters.date) : '-'}
                          </td>
                          <td className="px-3.5 py-2.5 text-center whitespace-nowrap">
                            <Tooltip content="Open Document">
                              <button
                                onClick={() => navigate(`/documents/${row.document_id || row.document_numeric_id || row.document_name}`)}
                                className="p-1.5 text-slate-600 hover:text-blue-600 hover:bg-blue-50 border border-slate-200 rounded-lg transition-colors inline-flex items-center justify-center cursor-pointer shadow-3xs"
                              >
                                <Eye size={15} />
                              </button>
                            </Tooltip>
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>
            
            {/* Pagination Controls - Clean Style matching Model */}
            {!loading && totalPages > 0 && (
              <div className="bg-white border-t border-x border-slate-200 px-4 py-2.5 flex items-center justify-between shrink-0 text-xs">
                <div className="text-slate-500 font-medium">
                  Showing {(statusFilter === 'Enabled' ? auditTrailData.length : filteredData.length) === 0 ? 0 : (currentPage - 1) * itemsPerPage + 1}-{Math.min(currentPage * itemsPerPage, statusFilter === 'Enabled' ? auditTrailData.length : filteredData.length)} of {statusFilter === 'Enabled' ? auditTrailData.length : filteredData.length} Results
                </div>
                <div className="flex items-center gap-1">
                  <Tooltip content="First Page">
                    <button 
                      onClick={() => setCurrentPage(1)} 
                      disabled={currentPage === 1}
                      className="p-1.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 disabled:opacity-40 disabled:cursor-not-allowed text-slate-600 shadow-3xs transition-colors"
                    >
                      <ChevronsLeft size={14} />
                    </button>
                  </Tooltip>
                  <Tooltip content="Previous Page">
                    <button 
                      onClick={() => setCurrentPage(prev => Math.max(prev - 1, 1))} 
                      disabled={currentPage === 1}
                      className="p-1.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 disabled:opacity-40 disabled:cursor-not-allowed text-slate-600 shadow-3xs transition-colors"
                    >
                      <ChevronLeft size={14} />
                    </button>
                  </Tooltip>
                  
                  <div className="px-3 py-1 bg-blue-600 text-white rounded-lg font-bold text-xs shadow-xs mx-1">
                    {currentPage}
                  </div>
                  
                  <Tooltip content="Next Page">
                    <button 
                      onClick={() => setCurrentPage(prev => Math.min(prev + 1, totalPages))} 
                      disabled={currentPage === totalPages}
                      className="p-1.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 disabled:opacity-40 disabled:cursor-not-allowed text-slate-600 shadow-3xs transition-colors"
                    >
                      <ChevronRight size={14} />
                    </button>
                  </Tooltip>
                  <Tooltip content="Last Page">
                    <button 
                      onClick={() => setCurrentPage(totalPages)} 
                      disabled={currentPage === totalPages}
                      className="p-1.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 disabled:opacity-40 disabled:cursor-not-allowed text-slate-600 shadow-3xs transition-colors"
                    >
                      <ChevronsRight size={14} />
                    </button>
                  </Tooltip>
                </div>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
