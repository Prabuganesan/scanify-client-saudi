import { useState, useEffect, useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import { motion } from 'framer-motion';
import { ShieldAlert, AlertTriangle, Gauge, ExternalLink, CheckCheck, RefreshCw, ChevronRight, X } from 'lucide-react';
import APIbridge from '../../services/APIbridge';

const formatRelativeTime = (dateStr) => {
  if (!dateStr) return '';
  const date = new Date(dateStr);
  const diffSec = Math.floor((Date.now() - date.getTime()) / 1000);
  if (diffSec < 60) return 'Just now';
  const diffMin = Math.floor(diffSec / 60);
  if (diffMin < 60) return `${diffMin}m ago`;
  const diffHour = Math.floor(diffMin / 60);
  if (diffHour < 24) return `${diffHour}h ago`;
  const diffDay = Math.floor(diffHour / 24);
  return diffDay === 1 ? 'Yesterday' : `${diffDay}d ago`;
};

export default function CriticalAlertsDropdown({ onClose, onAlertAction }) {
  const navigate = useNavigate();
  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(true);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [activeFilter, setActiveFilter] = useState('critical'); // 'critical' | 'fraud_risk' | 'low_confidence' | 'mismatches'

  const fetchAlerts = useCallback(async () => {
    setLoading(true);
    setIsRefreshing(true);
    try {
      const res = await APIbridge.getNotifications({
        page: 1,
        limit: 8,
        category: activeFilter,
      });
      setItems(res?.notifications || []);
    } catch {
      setItems([]);
    } finally {
      setLoading(false);
      setTimeout(() => setIsRefreshing(false), 500);
    }
  }, [activeFilter]);

  useEffect(() => {
    fetchAlerts();
  }, [fetchAlerts]);

  const handleOpenItem = async (item) => {
    try {
      if (!item.is_read) {
        await APIbridge.markNotificationAsRead(item.id);
        onAlertAction?.();
      }
    } catch {
      // ignore
    }
    onClose?.();
    if (item.action_url) {
      navigate(item.action_url);
    } else if (item.document_id) {
      navigate(`/documents/${item.document_id}`);
    } else {
      navigate('/notifications?category=fraud_risk');
    }
  };

  const getBadgeInfo = (item) => {
    const t = String(item.notification_type || '').toLowerCase();
    const meta = item.metadata || {};
    if (t.startsWith('fraud_high_risk_')) {
      return {
        label: meta.fraud_status || 'Fraud High Risk',
        score: meta.risk_score !== undefined ? `Risk ${meta.risk_score}/100` : null,
        icon: <ShieldAlert size={15} className="text-rose-600" />,
        bg: 'bg-rose-50 border-rose-200 text-rose-700',
      };
    }
    if (t.startsWith('low_confidence_')) {
      return {
        label: 'Low Confidence',
        score: meta.confidence_score !== undefined ? `${meta.confidence_score}%` : null,
        icon: <Gauge size={15} className="text-amber-600" />,
        bg: 'bg-amber-50 border-amber-200 text-amber-700',
      };
    }
    return {
      label: 'Matching Mismatch',
      score: null,
      icon: <AlertTriangle size={15} className="text-orange-600" />,
      bg: 'bg-orange-50 border-orange-200 text-orange-700',
    };
  };

  return (
    <motion.div
      initial={{ opacity: 0, y: 8, scale: 0.98 }}
      animate={{ opacity: 1, y: 0, scale: 1 }}
      exit={{ opacity: 0, y: 8, scale: 0.98 }}
      transition={{ duration: 0.15 }}
      className="absolute right-0 mt-2 w-[400px] max-w-[92vw] bg-white rounded-2xl shadow-2xl border border-slate-200/90 overflow-hidden z-[200]"
    >
      {/* Dark Header matching NotificationCenter */}
      <div className="px-4 py-3.5 bg-[#0B1120] text-white flex items-center justify-between">
        <div className="flex items-center gap-2.5">
          <ShieldAlert size={18} className="text-rose-400 shrink-0" />
          <div>
            <h3 className="text-xs font-black tracking-wider uppercase text-white leading-tight">
              Critical Risk Inbox
            </h3>
            <p className="text-[11px] text-slate-400 mt-0.5">
              Fraud risk, low confidence &amp; matching mismatches
            </p>
          </div>
        </div>
        <div className="flex items-center gap-1.5">
          <button
            onClick={fetchAlerts}
            className="w-7 h-7 rounded-full flex items-center justify-center text-slate-300 hover:text-white bg-white/10 hover:bg-white/20 transition-all cursor-pointer"
            title="Refresh"
          >
            <RefreshCw size={14} className={isRefreshing || loading ? 'animate-spin' : ''} />
          </button>
          <button
            onClick={onClose}
            className="w-7 h-7 rounded-full flex items-center justify-center text-slate-300 hover:text-white bg-white/10 hover:bg-white/20 transition-all cursor-pointer"
            title="Close"
          >
            <X size={15} />
          </button>
        </div>
      </div>

      {/* Quick Filter Pills */}
      <div className="px-3 py-2 bg-slate-50/70 border-b border-slate-100 flex items-center gap-1.5 flex-wrap">
        {[
          { id: 'critical', label: 'All Critical' },
          { id: 'fraud_risk', label: 'Fraud Risk' },
          { id: 'low_confidence', label: 'Low Confidence' },
          { id: 'mismatches', label: 'Mismatches' },
        ].map((tab) => (
          <button
            key={tab.id}
            onClick={() => setActiveFilter(tab.id)}
            className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold transition-all cursor-pointer ${
              activeFilter === tab.id
                ? 'bg-slate-900 text-white shadow-xs'
                : 'bg-white text-slate-600 hover:bg-slate-100 border border-slate-200/80'
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {/* List */}
      <div className="max-h-[360px] overflow-y-auto divide-y divide-slate-100">
        {loading ? (
          <div className="py-10 text-center text-xs text-slate-400">Loading critical alerts...</div>
        ) : items.length === 0 ? (
          <div className="py-10 px-6 text-center">
            <CheckCheck size={28} className="mx-auto text-emerald-500 mb-2" />
            <p className="text-xs font-semibold text-slate-700">No critical alerts</p>
            <p className="text-[11px] text-slate-400 mt-0.5">
              All fraud checks, extraction confidence scores, and matching statuses look healthy.
            </p>
          </div>
        ) : (
          items.map((item) => {
            const badge = getBadgeInfo(item);
            return (
              <div
                key={item.id}
                onClick={() => handleOpenItem(item)}
                className={`px-4 py-3 hover:bg-slate-50/90 transition-colors cursor-pointer flex items-start gap-3 ${
                  !item.is_read ? 'bg-rose-50/25' : ''
                }`}
              >
                <div className="mt-0.5 p-1.5 rounded-lg bg-slate-100/80 shrink-0">{badge.icon}</div>
                <div className="flex-1 min-w-0">
                  <div className="flex items-center justify-between gap-2 mb-1">
                    <span className={`inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-[10px] font-bold border ${badge.bg}`}>
                      {badge.label}
                      {badge.score && <span className="opacity-80">• {badge.score}</span>}
                    </span>
                    <span className="text-[10px] text-slate-400 shrink-0">
                      {formatRelativeTime(item.created_at)}
                    </span>
                  </div>
                  <p className="text-xs font-semibold text-slate-800 truncate">{item.title}</p>
                  <p className="text-[11px] text-slate-500 line-clamp-2 mt-0.5">{item.message}</p>
                  {item.cabinet_name && (
                    <div className="flex items-center justify-between mt-1.5">
                      <span className="text-[10px] font-medium text-slate-400 truncate">
                        Cabinet: {item.cabinet_name}
                      </span>
                      <span className="inline-flex items-center gap-0.5 text-[10px] font-semibold text-blue-600">
                        Inspect <ExternalLink size={10} />
                      </span>
                    </div>
                  )}
                </div>
              </div>
            );
          })
        )}
      </div>

      {/* Footer */}
      <div className="px-4 py-2.5 bg-slate-50 border-t border-slate-200/80 flex items-center justify-between">
        <button
          onClick={() => {
            onClose?.();
            navigate(`/notifications?category=${activeFilter === 'critical' ? 'fraud_risk' : activeFilter}`);
          }}
          className="w-full flex items-center justify-center gap-1 text-xs font-bold text-rose-600 hover:text-rose-700 py-1 cursor-pointer"
        >
          View All Critical Alerts <ChevronRight size={14} />
        </button>
      </div>
    </motion.div>
  );
}
