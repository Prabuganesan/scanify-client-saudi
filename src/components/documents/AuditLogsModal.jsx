import React, { useState, useEffect } from 'react';
import { Activity, Download, Filter, Info, Loader2, RefreshCcw, Search, ShieldCheck, SlidersHorizontal, User, X } from 'lucide-react';
import { motion, AnimatePresence } from 'framer-motion';
import * as XLSX from 'xlsx';
import APIbridge from '../../services/APIbridge';

export default function AuditLogsModal({ isOpen, onClose, defaultSearch = '' }) {
  const [logs, setLogs] = useState([]);
  const [loading, setLoading] = useState(true);
  const [level, setLevel] = useState('All');
  const [search, setSearch] = useState(defaultSearch);
  const [page, setPage] = useState(1);
  const [expandedId, setExpandedId] = useState(null);

  const [showFilters, setShowFilters] = useState(false);
  const [userFilter, setUserFilter] = useState('');
  const [emailFilter, setEmailFilter] = useState('');
  const [roleFilter, setRoleFilter] = useState('All');
  const [actionFilter, setActionFilter] = useState('');
  const [dateFilter, setDateFilter] = useState('');
  const [exporting, setExporting] = useState(false);

  // Update search if defaultSearch prop changes
  useEffect(() => {
    setSearch(defaultSearch);
  }, [defaultSearch]);

  const fetchLogs = async (overrides = {}) => {
    setLoading(true);
    try {
      const params = {
        level, search, page, limit: 50,
        userFilter, emailFilter,
        roleFilter: roleFilter === 'All' ? undefined : roleFilter,
        actionFilter, dateFilter,
        ...overrides,
      };
      const data = await APIbridge.getLogs(params);
      setLogs(data.data || []);
    } catch (err) {
      console.error(err);
    } finally {
      setLoading(false);
    }
  };

  // Fetch when modal opens or level/page changes
  useEffect(() => {
    if (isOpen) fetchLogs();
  }, [isOpen, level, page]);

  // Reset state when modal closes
  useEffect(() => {
    if (!isOpen) {
      setLevel('All');
      setSearch(defaultSearch);
      setPage(1);
      setExpandedId(null);
      setShowFilters(false);
      setUserFilter('');
      setEmailFilter('');
      setRoleFilter('All');
      setActionFilter('');
      setDateFilter('');
    }
  }, [isOpen]);

  const handleSearchSubmit = (e) => {
    e.preventDefault();
    setPage(1);
    fetchLogs({ page: 1 });
  };

  const handleApplyFilters = () => {
    setPage(1);
    setShowFilters(false);
    fetchLogs({ page: 1 });
  };

  const handleClearFilters = () => {
    const cleared = { userFilter: '', emailFilter: '', roleFilter: 'All', actionFilter: '', dateFilter: '' };
    setUserFilter('');
    setEmailFilter('');
    setRoleFilter('All');
    setActionFilter('');
    setDateFilter('');
    setPage(1);
    setShowFilters(false);
    fetchLogs({ page: 1, ...cleared });
  };

  const handleExportExcel = async () => {
    setExporting(true);
    try {
      const params = {
        level, search, page: 1, limit: 10000, userFilter, emailFilter,
        roleFilter: roleFilter === 'All' ? undefined : roleFilter,
        actionFilter, dateFilter,
      };
      const res = await APIbridge.getLogs(params);
      const allLogs = res.data || [];
      if (allLogs.length === 0) { alert('No logs found to export.'); return; }
      const headers = ['User', 'Email', 'Role', 'Action', 'Description', 'IP Address', 'Time'];
      const rows = allLogs.map(log => [
        log.username || 'System', log.user_email, log.role || 'User',
        log.action, log.description || '', log.ip_address || 'localhost',
        new Date(log.created_at).toLocaleString()
      ]);
      const ws = XLSX.utils.aoa_to_sheet([headers, ...rows]);
      ws['!cols'] = headers.map(h => ({ wch: Math.max(h.length, 15) }));
      const wb = XLSX.utils.book_new();
      XLSX.utils.book_append_sheet(wb, ws, 'Activity Logs');
      const ts = new Date().toISOString().replace(/[:.-]/g, '').slice(0, 14);
      XLSX.writeFile(wb, `System_Activity_Logs_${ts}.xlsx`);
    } catch (err) {
      alert('Failed to export activity logs. Please try again.');
    } finally {
      setExporting(false);
    }
  };

  const getRoleBadge = (role) => {
    const cleanRole = String(role || 'user').toLowerCase();
    switch (cleanRole) {
      case 'super_admin': return <span className="bg-rose-50 text-rose-700 border border-rose-200 px-2 py-0.5 rounded-lg text-xs font-semibold">Super Admin</span>;
      case 'org_admin':   return <span className="bg-slate-100 text-slate-800 border border-slate-200 px-2 py-0.5 rounded-lg text-xs font-semibold">Admin</span>;
      case 'user':        return <span className="bg-slate-50 text-slate-700 border border-slate-200 px-2 py-0.5 rounded-lg text-xs font-semibold">User</span>;
      case 'system':      return <span className="bg-amber-50 text-amber-700 border border-amber-200 px-2 py-0.5 rounded-lg text-xs font-semibold">System</span>;
      default:            return <span className="bg-slate-50 text-slate-600 border border-slate-200 px-2 py-0.5 rounded-lg text-xs font-semibold">{role}</span>;
    }
  };

  const getLevelDot = (lvl) => {
    switch (lvl?.toUpperCase()) {
      case 'INFO':  return <span className="w-2.5 h-2.5 rounded-full bg-slate-900 animate-pulse" title="INFO" />;
      case 'WARN':  return <span className="w-2.5 h-2.5 rounded-full bg-amber-500" title="WARN" />;
      case 'ERROR': return <span className="w-2.5 h-2.5 rounded-full bg-rose-500 animate-bounce" title="ERROR" />;
      default:      return <span className="w-2.5 h-2.5 rounded-full bg-slate-400" title={lvl} />;
    }
  };

  return (
    <AnimatePresence>
      {isOpen && (
        <div className="fixed inset-0 z-[200] flex items-center justify-center p-4 md:p-8">
          {/* Backdrop */}
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="absolute inset-0 bg-slate-900/60 backdrop-blur-sm"
            onClick={onClose}
          />

          {/* Modal */}
          <motion.div
            initial={{ opacity: 0, y: 40, scale: 0.97 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 40, scale: 0.97 }}
            transition={{ type: 'spring', damping: 28, stiffness: 200 }}
            className="relative z-10 bg-white rounded-[2rem] shadow-2xl w-full max-w-7xl flex flex-col border border-slate-200"
            style={{ maxHeight: '92vh' }}
          >
            {/* Header */}
            <div className="px-8 py-6 border-b border-slate-200 flex items-center justify-between bg-white flex-shrink-0 rounded-t-[2rem]">
              <div className="flex items-center gap-4">
                <ShieldCheck size={26} className="text-slate-800" />
                <div>
                  <h2 className="text-2xl font-black text-slate-800">System Audit Logs</h2>
                  <p className="text-sm text-slate-500 font-medium">Monitor real-time system logs and event trails</p>
                </div>
              </div>
              <div className="flex items-center gap-2">
                <button
                  onClick={() => fetchLogs()}
                  className="p-2.5 rounded-xl border border-slate-200 text-slate-400 hover:border-slate-900 hover:text-slate-900 transition-all bg-white shadow-sm"
                  title="Refresh Logs"
                >
                  <RefreshCcw size={15} />
                </button>
                <button
                  onClick={onClose}
                  className="w-10 h-10 flex items-center justify-center rounded-xl bg-slate-50 border border-slate-200 text-slate-500 hover:text-rose-600 hover:bg-rose-50 transition-all"
                >
                  <X size={20} />
                </button>
              </div>
            </div>

            {/* Scrollable Body */}
            <div className="flex-1 overflow-y-auto p-6 space-y-4">

              {/* Filter and Search Bar */}
              <div className="bg-white border border-slate-200 rounded-2xl p-4 flex flex-wrap items-center justify-between gap-3 shadow-sm">
                <div className="flex items-center gap-3">
                  <select
                    className="bg-slate-50 border border-slate-200 rounded-xl px-4 py-2.5 text-sm outline-none focus:border-slate-900 focus:bg-white transition-all text-slate-700 font-semibold cursor-pointer"
                    value={level}
                    onChange={(e) => { setLevel(e.target.value); setPage(1); }}
                  >
                    <option value="All">All Levels</option>
                    <option value="INFO">Info</option>
                    <option value="WARN">Warning</option>
                    <option value="ERROR">Error</option>
                  </select>
                </div>

                <div className="flex items-center gap-3 flex-1 md:flex-initial justify-end">
                  <form onSubmit={handleSearchSubmit} className="relative flex-1 md:w-64">
                    <input
                      type="text"
                      className="w-full bg-slate-50 border border-slate-200 rounded-xl pl-10 pr-4 py-2.5 text-sm outline-none focus:border-slate-900 focus:bg-white transition-all text-slate-700"
                      placeholder="Search..."
                      value={search}
                      onChange={(e) => setSearch(e.target.value)}
                    />
                    <Search className="absolute left-3.5 top-3 text-slate-400" size={16} />
                  </form>

                  <button
                    onClick={handleExportExcel}
                    disabled={exporting}
                    className="bg-white hover:bg-slate-50 text-slate-700 border border-slate-200 flex items-center gap-2 px-4 py-2.5 rounded-xl transition-all font-bold text-sm shadow-sm disabled:opacity-75 cursor-pointer"
                    title="Download Excel Report"
                  >
                    {exporting ? <Loader2 className="animate-spin" size={16} /> : <Download size={16} />}
                    Download Report
                  </button>

                  <button
                    onClick={() => setShowFilters(true)}
                    className="bg-slate-900 hover:bg-slate-800 text-white flex items-center gap-2 px-4 py-2.5 rounded-xl transition-all font-bold text-sm shadow-sm cursor-pointer"
                  >
                    <SlidersHorizontal size={16} />
                    Filters
                  </button>
                </div>
              </div>

              {/* Logs Table */}
              {loading ? (
                <div className="flex justify-center p-20">
                  <Loader2 className="animate-spin text-slate-900" />
                </div>
              ) : (
                <div className="bg-white border border-slate-200 rounded-2xl shadow-sm overflow-hidden">
                  <table className="w-full text-left border-collapse">
                    <thead>
                      <tr className="bg-slate-50 border-b border-slate-200">
                        <th className="px-6 py-4 font-bold text-slate-700 text-xs uppercase tracking-wider">User</th>
                        <th className="px-6 py-4 font-bold text-slate-700 text-xs uppercase tracking-wider">Email</th>
                        <th className="px-6 py-4 font-bold text-slate-700 text-xs uppercase tracking-wider">Role</th>
                        <th className="px-6 py-4 font-bold text-slate-700 text-xs uppercase tracking-wider">Action</th>
                        <th className="px-6 py-4 font-bold text-slate-700 text-xs uppercase tracking-wider">Time</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {logs.length === 0 ? (
                        <tr>
                          <td colSpan="5" className="p-8 text-center text-slate-400 font-medium">
                            No logs found matching your criteria.
                          </td>
                        </tr>
                      ) : logs.map((log) => (
                        <React.Fragment key={log.id}>
                          <tr
                            className="hover:bg-slate-50 transition-colors cursor-pointer"
                            onClick={() => setExpandedId(expandedId === log.id ? null : log.id)}
                          >
                            <td className="px-6 py-4 font-semibold text-slate-800">{log.username || 'System'}</td>
                            <td className="px-6 py-4 text-slate-600 font-medium">{log.user_email}</td>
                            <td className="px-6 py-4">{getRoleBadge(log.role)}</td>
                            <td className="px-6 py-4 font-semibold text-slate-800">
                              <div className="flex items-center gap-2">
                                {getLevelDot(log.level)}
                                <span>{log.action}</span>
                              </div>
                              {log.description && (
                                <div className="text-[11px] font-medium text-slate-400 mt-0.5 ml-4">{log.description}</div>
                              )}
                            </td>
                            <td className="px-6 py-4 text-slate-500 text-xs font-semibold">
                              {new Date(log.created_at).toLocaleString()}
                            </td>
                          </tr>
                          {expandedId === log.id && (
                            <tr className="bg-slate-50/50">
                              <td colSpan="5" className="px-6 py-4">
                                <pre className="text-xs text-slate-600 overflow-x-auto p-4 bg-slate-50 rounded-xl border border-slate-200 font-mono">
                                  {JSON.stringify(log.metadata, null, 2)}
                                </pre>
                              </td>
                            </tr>
                          )}
                        </React.Fragment>
                      ))}
                    </tbody>
                  </table>
                  {/* Pagination */}
                  <div className="px-6 py-4 border-t border-slate-100 flex justify-between items-center bg-slate-50/50">
                    <button
                      className="btn-secondary text-xs py-1.5 px-3 shadow-none border border-slate-200"
                      disabled={page === 1}
                      onClick={() => setPage(p => p - 1)}
                    >
                      Previous Page
                    </button>
                    <span className="text-slate-500 text-xs font-semibold">Page {page}</span>
                    <button
                      className="btn-secondary text-xs py-1.5 px-3 shadow-none border border-slate-200"
                      disabled={logs.length < 50}
                      onClick={() => setPage(p => p + 1)}
                    >
                      Next Page
                    </button>
                  </div>
                </div>
              )}
            </div>

            {/* Sliding Filters Drawer — inside the modal overlay */}
            <AnimatePresence>
              {showFilters && (
                <>
                  <motion.div
                    initial={{ opacity: 0 }}
                    animate={{ opacity: 1 }}
                    exit={{ opacity: 0 }}
                    onClick={() => setShowFilters(false)}
                    className="absolute inset-0 bg-slate-900/40 backdrop-blur-sm z-40 rounded-[2rem]"
                  />
                  <motion.div
                    initial={{ x: '100%' }}
                    animate={{ x: 0 }}
                    exit={{ x: '100%' }}
                    transition={{ type: 'spring', damping: 25, stiffness: 220 }}
                    className="absolute right-0 top-0 h-full w-80 bg-white shadow-2xl z-50 flex flex-col rounded-r-[2rem]"
                  >
                    <div className="flex items-center justify-between p-5 text-white flex-shrink-0" style={{ background: '#0f172a', borderRadius: '0 2rem 0 0' }}>
                      <span className="font-bold text-lg">Filters</span>
                      <button onClick={() => setShowFilters(false)} className="p-1 hover:bg-white/10 rounded-full transition-colors">
                        <X size={20} />
                      </button>
                    </div>

                    <div className="flex-1 p-6 space-y-5 overflow-y-auto">
                      <div>
                        <label className="block text-xs font-bold text-slate-500 uppercase tracking-wider mb-2">User</label>
                        <input type="text" value={userFilter} onChange={(e) => setUserFilter(e.target.value)}
                          className="w-full bg-slate-50 border border-slate-200 rounded-xl px-4 py-2.5 text-sm outline-none focus:border-slate-900 focus:bg-white transition-all text-slate-700 font-semibold"
                          placeholder="Enter user name..." />
                      </div>
                      <div>
                        <label className="block text-xs font-bold text-slate-500 uppercase tracking-wider mb-2">Email</label>
                        <input type="text" value={emailFilter} onChange={(e) => setEmailFilter(e.target.value)}
                          className="w-full bg-slate-50 border border-slate-200 rounded-xl px-4 py-2.5 text-sm outline-none focus:border-slate-900 focus:bg-white transition-all text-slate-700 font-semibold"
                          placeholder="Enter user email..." />
                      </div>
                      <div>
                        <label className="block text-xs font-bold text-slate-500 uppercase tracking-wider mb-2">User Role</label>
                        <select value={roleFilter} onChange={(e) => setRoleFilter(e.target.value)}
                          className="w-full bg-slate-50 border border-slate-200 rounded-xl px-4 py-2.5 text-sm outline-none focus:border-slate-900 focus:bg-white transition-all text-slate-700 font-semibold cursor-pointer">
                          <option value="All">All Roles</option>
                          <option value="org_admin">Admin</option>
                          <option value="user">User</option>
                          <option value="super_admin">Super Admin</option>
                        </select>
                      </div>
                      <div>
                        <label className="block text-xs font-bold text-slate-500 uppercase tracking-wider mb-2">Action</label>
                        <input type="text" value={actionFilter} onChange={(e) => setActionFilter(e.target.value)}
                          className="w-full bg-slate-50 border border-slate-200 rounded-xl px-4 py-2.5 text-sm outline-none focus:border-slate-900 focus:bg-white transition-all text-slate-700 font-semibold"
                          placeholder="Enter log action..." />
                      </div>
                      <div>
                        <label className="block text-xs font-bold text-slate-500 uppercase tracking-wider mb-2">Date</label>
                        <input type="date" value={dateFilter} onChange={(e) => setDateFilter(e.target.value)}
                          className="w-full bg-slate-50 border border-slate-200 rounded-xl px-4 py-2.5 text-sm outline-none focus:border-slate-900 focus:bg-white transition-all text-slate-700 font-semibold cursor-pointer" />
                      </div>
                    </div>

                    <div className="p-5 border-t border-slate-100 flex items-center gap-3 bg-slate-50 rounded-br-[2rem]">
                      <button onClick={handleClearFilters}
                        className="flex-1 bg-rose-50 text-rose-700 hover:bg-rose-100 border border-rose-200 py-2.5 rounded-xl font-bold text-sm transition-all shadow-sm">
                        Clear Filters
                      </button>
                      <button onClick={handleApplyFilters}
                        className="flex-1 bg-slate-900 hover:bg-slate-800 text-white py-2.5 rounded-xl font-bold text-sm transition-all shadow-sm">
                        Apply Filters
                      </button>
                    </div>
                  </motion.div>
                </>
              )}
            </AnimatePresence>
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );
}
