import { useState, useEffect, useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import { AlertCircle, AlertTriangle, Bell, Calendar, Check, CheckCheck, CheckCircle2, ChevronLeft, ChevronRight, Clock, ExternalLink, FileText, GitBranch, Layers, RotateCw, Trash2, Upload, X, XCircle } from 'lucide-react';
import { motion } from 'framer-motion';
import APIbridge from '../../services/APIbridge';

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
  return date.toLocaleDateString('en-IN', { day: '2-digit', month: 'short' });
};

const getTypeIcon = (type) => {
  const t = String(type || '').toLowerCase();
  if (t.includes('mismatch')) {
    return <AlertTriangle size={15} className="text-rose-600" />;
  }
  if (t.includes('overdue_24h')) {
    return <AlertTriangle size={15} className="text-orange-600" />;
  }
  if (t.includes('waiting_approval') || t.includes('approval_pending')) {
    return <Clock size={15} className="text-amber-600" />;
  }
  if (t.includes('erp_failed') || t.includes('erp_push_failed') || t.includes('rejected') || t.includes('wf_rej')) {
    return <XCircle size={15} className="text-rose-600" />;
  }
  if (t.includes('erp_pushed') || t.includes('erp_approved')) {
    return <Upload size={15} className="text-emerald-600" />;
  }
  if (t.includes('qc_completed') || t.includes('upload_approved') || t.includes('workflow_completed') || t.includes('trash_approved')) {
    return <CheckCircle2 size={15} className="text-emerald-600" />;
  }
  if (t.includes('workflow') || t.includes('wf_')) {
    return <GitBranch size={15} className="text-blue-600" />;
  }
  switch (type) {
    case 'Document Expiring':
      return <Calendar size={15} className="text-amber-500" />;
    case 'Document Expired':
      return <AlertTriangle size={15} className="text-rose-500" />;
    case 'Retention Auto Trash':
      return <Trash2 size={15} className="text-slate-600" />;
    case 'Version Created':
      return <Layers size={15} className="text-primary-600" />;
    case 'Version Upload Failed':
    case 'Encryption Failure':
      return <AlertCircle size={15} className="text-rose-600" />;
    default:
      return <FileText size={15} className="text-slate-500" />;
  }
};

const getTypeBg = (type) => {
  const t = String(type || '').toLowerCase();
  if (t.includes('mismatch')) {
    return 'bg-rose-50 border-rose-200';
  }
  if (t.includes('overdue_24h')) {
    return 'bg-orange-50 border-orange-200';
  }
  if (t.includes('waiting_approval') || t.includes('approval_pending')) {
    return 'bg-amber-50 border-amber-200';
  }
  if (t.includes('erp_failed') || t.includes('erp_push_failed') || t.includes('rejected') || t.includes('wf_rej')) {
    return 'bg-rose-50 border-rose-200';
  }
  if (t.includes('erp_pushed') || t.includes('erp_approved') || t.includes('qc_completed') || t.includes('upload_approved') || t.includes('workflow_completed') || t.includes('trash_approved')) {
    return 'bg-emerald-50 border-emerald-200';
  }
  if (t.includes('workflow') || t.includes('wf_')) {
    return 'bg-blue-50 border-blue-200';
  }
  switch (type) {
    case 'Document Expiring':
      return 'bg-amber-50 border-amber-200';
    case 'Document Expired':
      return 'bg-rose-50 border-rose-200';
    case 'Retention Auto Trash':
      return 'bg-slate-100 border-slate-200';
    case 'Version Created':
      return 'bg-primary-50 border-primary-200';
    case 'Version Upload Failed':
    case 'Encryption Failure':
      return 'bg-rose-100 border-rose-300';
    default:
      return 'bg-slate-50 border-slate-200';
  }
};

const getWorkflowStatusPill = (type) => {
  const t = String(type || '').toLowerCase();
  if (t.includes('overdue_24h')) {
    return { label: '24h+ Overdue', cls: 'bg-orange-100 text-orange-800 border-orange-200' };
  }
  if (t.includes('waiting_approval') || t.includes('approval_pending')) {
    return { label: 'Waiting Approval', cls: 'bg-amber-100 text-amber-800 border-amber-200' };
  }
  if (t.includes('erp_failed') || t.includes('erp_push_failed')) {
    return { label: 'ERP Push Failed', cls: 'bg-rose-100 text-rose-800 border-rose-200' };
  }
  if (t.includes('rejected') || t.includes('wf_rej')) {
    return { label: 'Rejected', cls: 'bg-rose-100 text-rose-800 border-rose-200' };
  }
  if (t.includes('erp_pushed')) {
    return { label: 'ERP Pushed', cls: 'bg-emerald-100 text-emerald-800 border-emerald-200' };
  }
  if (t.includes('qc_completed')) {
    return { label: 'QC Completed', cls: 'bg-emerald-100 text-emerald-800 border-emerald-200' };
  }
  if (t.includes('trash_approved')) {
    return { label: 'Deletion Approved', cls: 'bg-slate-100 text-slate-700 border-slate-200' };
  }
  if (t.includes('upload_approved') || t.includes('workflow_completed') || t.includes('erp_approved')) {
    return { label: 'Approved', cls: 'bg-emerald-100 text-emerald-800 border-emerald-200' };
  }
  return null;
};

export default function NotificationCenter({ onClose, onNotificationAction }) {
  const navigate = useNavigate();
  const [activeTab, setActiveTab] = useState('all'); // 'all' | 'unread'
  const [page, setPage] = useState(1);
  const [loading, setLoading] = useState(false);
  const [data, setData] = useState({ notifications: [], total: 0, unread_count: 0, page: 1, limit: 10 });

  const fetchNotifications = useCallback(async (silent = false) => {
    if (!silent) setLoading(true);
    try {
      const isReadParam = activeTab === 'unread' ? 'false' : null;
      const res = await APIbridge.getNotifications({ page, limit: 10, is_read: isReadParam, from_tray: true });
      setData(res);
    } catch (err) {
      console.error('Failed to fetch notifications:', err);
    } finally {
      if (!silent) setLoading(false);
    }
  }, [page, activeTab]);

  useEffect(() => {
    let active = true;
    Promise.resolve().then(() => {
      if (active) fetchNotifications();
    });

    const handleUpdate = () => {
      fetchNotifications(true);
    };

    const interval = setInterval(() => {
      fetchNotifications(true);
    }, 3000);

    window.addEventListener('scanify_notifications_updated', handleUpdate);

    return () => {
      active = false;
      clearInterval(interval);
      window.removeEventListener('scanify_notifications_updated', handleUpdate);
    };
  }, [fetchNotifications]);

  const handleMarkRead = async (e, id) => {
    e.stopPropagation();
    try {
      await APIbridge.markNotificationRead(id);
      fetchNotifications();
      if (onNotificationAction) onNotificationAction();
    } catch (err) {
      console.error('Failed to mark read:', err);
    }
  };

  const handleMarkAllRead = async () => {
    try {
      await APIbridge.markAllNotificationsRead();
      fetchNotifications();
      if (onNotificationAction) onNotificationAction();
    } catch (err) {
      console.error('Failed to mark all read:', err);
    }
  };

  const handleDelete = async (e, id) => {
    e.stopPropagation();
    try {
      await APIbridge.deleteNotification(id);
      fetchNotifications();
      if (onNotificationAction) onNotificationAction();
    } catch (err) {
      console.error('Failed to delete notification:', err);
    }
  };

  const handleClearRead = async () => {
    try {
      await APIbridge.clearReadNotifications();
      fetchNotifications();
      if (onNotificationAction) onNotificationAction();
    } catch (err) {
      console.error('Failed to clear read:', err);
    }
  };

  const handleNotificationClick = async (n) => {
    if (!n.is_read) {
      try {
        await APIbridge.markNotificationRead(n.id);
        if (onNotificationAction) onNotificationAction();
      } catch {
        // continue navigation
      }
    }
    if (onClose) onClose();
    if (n.action_url) {
      const route = n.action_url.replace('#', '');
      navigate(route);
    } else if (n.document_id) {
      navigate(`/documents/${n.document_id}`);
    }
  };

  const totalPages = Math.ceil((data.total || 0) / (data.limit || 10)) || 1;

  return (
    <motion.div
      initial={{ opacity: 0, y: 10, scale: 0.98 }}
      animate={{ opacity: 1, y: 0, scale: 1 }}
      exit={{ opacity: 0, y: 10, scale: 0.98 }}
      className="absolute right-0 mt-2 w-96 sm:w-[420px] bg-white rounded-2xl shadow-2xl border border-slate-200 z-[100] overflow-hidden flex flex-col"
      style={{ maxHeight: '560px' }}
    >
      {/* Header */}
      <div className="px-5 py-4 bg-slate-900 text-white flex items-center justify-between border-b border-slate-800">
        <div className="flex items-center gap-2.5">
          <Bell size={18} className="text-primary-400" />
          <span className="text-sm font-black uppercase tracking-wider">Notifications</span>
          {data.unread_count > 0 && (
            <span className="bg-rose-500 text-white text-[10px] font-black px-2 py-0.5 rounded-full">
              {data.unread_count} new
            </span>
          )}
        </div>
        <div className="flex items-center gap-2">
          {data.unread_count > 0 && (
            <button
              onClick={handleMarkAllRead}
              className="text-[10px] font-bold text-slate-300 hover:text-white flex items-center gap-1 bg-white/10 hover:bg-white/20 px-2.5 py-1 rounded-lg transition-all"
              title="Mark all as read"
            >
              <CheckCheck size={12} /> Mark all read
            </button>
          )}
          <button onClick={onClose} className="text-slate-400 hover:text-white p-1 rounded-lg transition-colors">
            <X size={18} />
          </button>
        </div>
      </div>

      {/* Filter Tabs */}
      <div className="px-4 py-2 bg-slate-50 border-b border-slate-200 flex items-center justify-between">
        <div className="flex gap-1 p-0.5 bg-slate-200/70 rounded-xl">
          <button
            onClick={() => { setActiveTab('all'); setPage(1); }}
            className={`px-3 py-1 text-xs font-black rounded-lg transition-all ${
              activeTab === 'all' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            All
          </button>
          <button
            onClick={() => { setActiveTab('unread'); setPage(1); }}
            className={`px-3 py-1 text-xs font-black rounded-lg transition-all flex items-center gap-1.5 ${
              activeTab === 'unread' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            Unread
            {data.unread_count > 0 && (
              <span className="w-2 h-2 rounded-full bg-rose-500" />
            )}
          </button>
        </div>

        <button
          onClick={handleClearRead}
          className="text-[10px] font-bold text-slate-500 hover:text-rose-600 transition-colors flex items-center gap-1"
          title="Clear read notifications"
        >
          <Trash2 size={12} /> Clear read
        </button>
      </div>

      {/* List Content */}
      <div className="flex-1 overflow-y-auto p-2 space-y-1.5 custom-scrollbar min-h-[200px]" style={{ overscrollBehavior: 'contain' }}>
        {loading && data.notifications.length === 0 ? (
          <div className="flex flex-col items-center justify-center py-12 text-slate-400">
            <RotateCw size={24} className="animate-spin mb-2" />
            <p className="text-xs font-semibold">Loading notifications...</p>
          </div>
        ) : data.notifications.length === 0 ? (
          <div className="flex flex-col items-center justify-center py-12 text-slate-400 text-center">
            <Bell size={32} className="text-slate-300 mb-2" />
            <p className="text-xs font-bold text-slate-600 uppercase tracking-wider">No notifications</p>
            <p className="text-[11px] text-slate-400 mt-1">You're all caught up!</p>
          </div>
        ) : (
          data.notifications.map((n) => (
            <div
              key={n.id}
              onClick={() => handleNotificationClick(n)}
              className={`p-3.5 rounded-xl border transition-all cursor-pointer relative group ${
                n.is_read ? 'bg-white border-slate-200/80 hover:bg-slate-50' : 'bg-primary-500/5 border-primary-400/30 hover:bg-primary-500/10 shadow-sm'
              }`}
            >
              <div className="flex items-start gap-3">
                <div className={`w-8 h-8 rounded-xl flex items-center justify-center border flex-shrink-0 ${getTypeBg(n.notification_type)}`}>
                  {getTypeIcon(n.notification_type)}
                </div>

                <div className="flex-1 min-w-0 pr-6">
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-1.5 min-w-0">
                      <p className={`text-xs font-bold truncate ${n.is_read ? 'text-slate-800' : 'text-slate-900 font-extrabold'}`}>
                        {n.title}
                      </p>
                      {(() => {
                        const pill = getWorkflowStatusPill(n.notification_type);
                        return pill ? (
                          <span className={`px-1.5 py-0.5 rounded text-[9px] font-black uppercase tracking-wide border shrink-0 ${pill.cls}`}>
                            {pill.label}
                          </span>
                        ) : null;
                      })()}
                    </div>
                    <span className="text-[10px] text-slate-400 font-semibold flex-shrink-0">
                      {formatRelativeTime(n.created_at)}
                    </span>
                  </div>

                  <p className="text-xs text-slate-600 mt-0.5 line-clamp-2 leading-relaxed">
                    {n.message}
                  </p>

                  {(n.document_name || n.cabinet_name) && (
                    <div className="flex items-center gap-2 mt-2 text-[10px] font-bold text-slate-500">
                      {n.cabinet_name && (
                        <span className="bg-slate-100 border border-slate-200 px-2 py-0.5 rounded text-slate-600 truncate max-w-[140px]">
                          {n.cabinet_name}
                        </span>
                      )}
                      {n.document_name && (
                        <span className="text-primary-700 font-bold truncate max-w-[160px]">
                          {n.document_name}
                        </span>
                      )}
                    </div>
                  )}
                </div>

                {/* Unread Badge Dot */}
                {!n.is_read && (
                  <span className="w-2.5 h-2.5 rounded-full bg-primary-600 absolute top-4 right-4 shadow-sm" />
                )}
              </div>

              {/* Action Toolbar on Hover / Item Controls */}
              <div className="mt-2.5 pt-2 border-t border-slate-100 flex items-center justify-between text-[11px] font-bold">
                <button
                  onClick={(e) => { e.stopPropagation(); handleNotificationClick(n); }}
                  className="text-primary-600 hover:text-primary-700 flex items-center gap-1 transition-colors"
                >
                  <ExternalLink size={12} /> View Document
                </button>

                <div className="flex items-center gap-2">
                  {!n.is_read && (
                    <button
                      onClick={(e) => handleMarkRead(e, n.id)}
                      className="text-slate-400 hover:text-emerald-600 p-1 rounded transition-colors"
                      title="Mark as read"
                    >
                      <Check size={14} />
                    </button>
                  )}
                  <button
                    onClick={(e) => handleDelete(e, n.id)}
                    className="text-slate-400 hover:text-rose-600 p-1 rounded transition-colors"
                    title="Delete notification"
                  >
                    <Trash2 size={13} />
                  </button>
                </div>
              </div>
            </div>
          ))
        )}
      </div>

      {/* Pagination Footer */}
      {totalPages > 1 && (
        <div className="px-4 py-2.5 bg-slate-50 border-t border-slate-200 flex items-center justify-between text-xs font-bold text-slate-600">
          <span>
            Page {page} of {totalPages}
          </span>
          <div className="flex items-center gap-1">
            <button
              disabled={page <= 1}
              onClick={() => setPage((p) => Math.max(1, p - 1))}
              className="p-1 rounded-lg border border-slate-200 bg-white disabled:opacity-40 hover:bg-slate-100 transition-colors text-slate-700"
            >
              <ChevronLeft size={16} />
            </button>
            <button
              disabled={page >= totalPages}
              onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
              className="p-1 rounded-lg border border-slate-200 bg-white disabled:opacity-40 hover:bg-slate-100 transition-colors text-slate-700"
            >
              <ChevronRight size={16} />
            </button>
          </div>
        </div>
      )}
    </motion.div>
  );
}
