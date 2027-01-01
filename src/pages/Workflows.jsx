import { useState, useEffect, useMemo, useCallback } from 'react';
import { useNavigate, useSearchParams, Link } from 'react-router-dom';
import { useApp } from '../context/AppContext';
import { workflowService } from '../components/cabinet/workflow/services/workflowService';
import CabinetWorkflows from '../components/cabinet/CabinetWorkflows';
import { GitBranch, Settings, ShieldAlert } from 'lucide-react';

export default function Workflows() {
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const { user } = useApp();
  const isAdmin = user?.role === 'org_admin' || user?.role === 'super_admin';

  const [loading, setLoading] = useState(true);
  const [allCabinets, setAllCabinets] = useState([]);

  const loadCabinets = useCallback(async (skipInitLoading = false) => {
    if (!skipInitLoading) setLoading(true);
    try {
      const list = await workflowService.getEnabledCabinets();
      setAllCabinets(Array.isArray(list) ? list : []);
    } catch (err) {
      console.error('Failed to load enabled cabinets for workflows:', err);
      setAllCabinets([]);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    let active = true;
    const t = setTimeout(async () => {
      if (!active) return;
      if (isAdmin) {
        await loadCabinets(true);
      } else {
        setLoading(false);
      }
    }, 0);
    return () => {
      active = false;
      clearTimeout(t);
    };
  }, [isAdmin, loadCabinets]);

  // Listen for cabinet workflow toggle changes across pages
  useEffect(() => {
    const handleToggle = () => {
      loadCabinets();
    };
    window.addEventListener('scanify_cabinet_workflow_toggled', handleToggle);
    return () => window.removeEventListener('scanify_cabinet_workflow_toggled', handleToggle);
  }, [loadCabinets]);

  // Remove padding from main.scanify-content on Workflows page so there is zero outer padding (no green space)
  useEffect(() => {
    const main = document.querySelector('.scanify-content');
    if (main) {
      main.style.padding = '0';
      return () => {
        main.style.removeProperty('padding');
        main.style.padding = '';
      };
    }
  }, []);

  // Filter ONLY cabinets that have workflow turned ON (persisted in database table)
  const enabledCabinets = useMemo(() => {
    if (!Array.isArray(allCabinets)) return [];
    return allCabinets.filter((cab) => {
      if (!cab) return false;
      if (cab.status === 'trashed' || cab.status === 'deleted') return false;

      if (cab.enable_workflow === true || cab.enable_workflow === 1 || cab.enable_workflow === '1') {
        return true;
      }
      const matchConfig = typeof cab.three_way_match_config === 'string'
        ? (() => { try { return JSON.parse(cab.three_way_match_config); } catch { return {}; } })()
        : (cab.three_way_match_config || {});
      if (matchConfig.enable_workflow === true || matchConfig.enable_workflow === 1 || matchConfig.enable_workflow === '1') {
        return true;
      }
      return false;
    });
  }, [allCabinets]);

  // Derive cabinet selection synchronously so initial mount never fires a wrong cabinet request before URL syncs
  const selectedCabinetId = useMemo(() => {
    if (enabledCabinets.length === 0) return '';
    const paramCab = searchParams.get('cabinet');

    if (paramCab === 'all' && enabledCabinets.length > 1) {
      return 'all';
    }
    if (paramCab) {
      const found = enabledCabinets.find((c) => c.name === paramCab || String(c.id) === String(paramCab));
      if (found) return found.name || String(found.id);
    }
    if (enabledCabinets.length === 1) {
      return enabledCabinets[0].name || String(enabledCabinets[0].id);
    }
    return 'all';
  }, [enabledCabinets, searchParams]);

  // Keep URL param synced cleanly when only 1 enabled cabinet exists
  useEffect(() => {
    if (enabledCabinets.length !== 1) return undefined;
    const single = enabledCabinets[0].name || String(enabledCabinets[0].id);
    if (searchParams.get('cabinet') !== single) {
      setSearchParams({ cabinet: single }, { replace: true });
    }
    return undefined;
  }, [enabledCabinets, searchParams, setSearchParams]);

  const handleCabinetChange = (newCabinetId) => {
    if (newCabinetId === 'all') {
      setSearchParams({ cabinet: 'all' });
    } else {
      const cab = enabledCabinets.find(c => String(c.id) === String(newCabinetId) || c.name === String(newCabinetId));
      const val = cab ? (cab.name || String(cab.id)) : newCabinetId;
      setSearchParams({ cabinet: val });
    }
  };

  if (!isAdmin) {
    return (
      <div className="min-h-[70vh] flex flex-col items-center justify-center p-8 text-center font-sans">
        <div className="w-16 h-16 rounded-2xl bg-rose-50 border border-rose-200 text-rose-600 flex items-center justify-center mb-4">
          <ShieldAlert size={32} />
        </div>
        <h2 className="text-xl font-black text-slate-900">Access Restricted</h2>
        <p className="text-sm text-slate-500 max-w-md mt-2">
          Workflow administration is restricted to organization administrators. Please contact your administrator if you need access.
        </p>
        <button
          onClick={() => navigate('/documents')}
          className="mt-6 px-5 py-2.5 bg-slate-900 hover:bg-slate-800 text-white rounded-xl text-xs font-bold transition-all shadow-sm cursor-pointer"
        >
          Back to Documents
        </button>
      </div>
    );
  }

  if (loading) {
    return (
      <div className="min-h-[70vh] flex flex-col items-center justify-center p-8 text-center font-sans">
        <div className="animate-spin rounded-full h-9 w-9 border-b-2 border-primary-600 mb-3"></div>
        <p className="text-xs font-bold text-slate-500 uppercase tracking-widest">Loading Workflows...</p>
      </div>
    );
  }

  if (enabledCabinets.length === 0) {
    return (
      <div className="min-h-[80vh] flex flex-col items-center justify-center p-8 text-center font-sans">
        <div className="w-16 h-16 rounded-2xl bg-amber-50 border border-amber-200 text-amber-600 flex items-center justify-center mb-4 shadow-sm">
          <GitBranch size={32} />
        </div>
        <h2 className="text-2xl font-black text-slate-900">No Workflow-Enabled Cabinets</h2>
        <p className="text-sm text-slate-500 max-w-md mt-2 leading-relaxed">
          Workflows are currently disabled for all cabinets. To start designing approval flows, please enable <strong>Workflow</strong> on your cabinets in Cabinet Settings.
        </p>
        <div className="mt-6 flex items-center gap-3">
          <Link
            to="/cabinets"
            className="inline-flex items-center gap-2 px-5 py-2.5 bg-primary-600 hover:bg-primary-700 text-white rounded-xl text-xs font-bold transition-all shadow-sm"
          >
            <Settings size={15} />
            Go to Cabinets Settings
          </Link>
        </div>
      </div>
    );
  }

  const isAll = selectedCabinetId === 'all' && enabledCabinets.length > 1;
  const selectedCabinet = !isAll
    ? (enabledCabinets.find((c) => c.name === selectedCabinetId || String(c.id) === String(selectedCabinetId) || c.cabinet_name === selectedCabinetId) ||
       allCabinets.find((c) => c.name === selectedCabinetId || String(c.id) === String(selectedCabinetId) || c.cabinet_name === selectedCabinetId) ||
       (selectedCabinetId && selectedCabinetId !== 'all' ? { id: selectedCabinetId, name: selectedCabinetId, cabinet_name: selectedCabinetId } : enabledCabinets[0]))
    : null;
  const targetCabinetId = isAll ? 'all' : (selectedCabinet?.name || String(selectedCabinet?.id) || selectedCabinetId);
  const targetCabinetName = isAll ? 'All Cabinets' : (selectedCabinet?.cabinet_name || selectedCabinet?.name || selectedCabinetId);

  return (
    <div className="w-full h-full flex flex-col overflow-hidden bg-slate-50">
      <CabinetWorkflows
        cabinetId={targetCabinetId}
        cabinetName={targetCabinetName}
        cabinetsList={enabledCabinets}
        onCabinetChange={handleCabinetChange}
        onClose={() => navigate('/documents')}
      />
    </div>
  );
}

