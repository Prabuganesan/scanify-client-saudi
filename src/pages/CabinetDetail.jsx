import { useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate, useParams, Link, useSearchParams } from 'react-router-dom';
import { AlertTriangle, Check, ChevronRight, Save, ShieldAlert, ShieldCheck, X } from 'lucide-react';
import { ALLOWED_FORMAT_CARDS } from '../utils/allowedDocumentTypes';
import { useApp } from '../context/AppContext';
import APIbridge from '../services/APIbridge';
import CustomDropdown from '../components/common/CustomDropdown';
import ErpMatchingSection from '../components/cabinet/ErpMatchingSection';
import TaxComplianceSection from '../components/cabinet/TaxComplianceSection';
import MailFetchConfigCard from './components/MailFetchConfigCard';
import { getStoredCabinetZatcaFlag, isZatcaEnabled, saveStoredCabinetZatcaFlag } from '../config/cabinetConfigRegistry';
import {
  initErpMatchProfiles,
  normalizeErpKey,
  normalizeMatchConfig,
  prepareErpProfilesForSave,
  switchErpSystem,
  validateMatchConfig,
} from '../components/cabinet/erpMatchingUtils';

const ERP_SYSTEM_OPTIONS = [
  { value: 'SAP', label: 'SAP' },
  { value: 'TALLY', label: 'Tally' },
];

const TABS = [
  { key: 'basic', label: 'Basic Details' },
  { key: 'indexing', label: 'Indexing' },
  { key: 'fraud', label: 'Fraud Detection' },
  { key: 'tax_compliance', label: 'Tax & Compliance' },
  { key: 'erp', label: 'ERP' },
  { key: 'workflow', label: 'Workflow' },
  { key: 'retention', label: 'Retention Policy' },
  { key: 'versioning', label: 'Versioning' },
  { key: 'encryption', label: 'Encryption' },
];

const retentionUnitToDays = {
  Days: 1,
  Months: 30,
  Years: 365,
};

const Toggle = ({ checked, onChange, disabled }) => (
  <button
    type="button"
    onClick={disabled ? undefined : onChange}
    className={`relative inline-flex h-8 w-16 items-center rounded-full transition-colors ${checked ? 'bg-primary-700' : 'bg-slate-300'} ${disabled ? 'opacity-50 cursor-not-allowed' : ''}`}
  >
    <span
      className={`inline-block h-6 w-6 transform rounded-full bg-white transition-transform ${checked ? 'translate-x-9' : 'translate-x-1'}`}
    />
  </button>
);

export default function CabinetDetail() {
  const { id } = useParams();
  const navigate = useNavigate();
  const { user, activeCabinet, activeCabinetPermissions, setActiveWorkspace, setActiveCabinet, fetchCabinets } = useApp();
  const isRoleAdmin = user?.role === 'org_admin' || user?.role === 'super_admin';
  const isAdmin = isRoleAdmin || (
    Boolean(activeCabinetPermissions?.can_manage_settings) &&
    String(activeCabinet || '') === String(id || '')
  );

  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [searchParams] = useSearchParams();
  const initialTab = searchParams.get('tab') || 'basic';
  const [activeTab, setActiveTab] = useState(initialTab);
  const [error, setError] = useState('');

  const [workspaces, setWorkspaces] = useState([]);
  const [services, setServices] = useState([]);
  const [mailboxes, setMailboxes] = useState([]);
  const [serviceMessage, setServiceMessage] = useState('');
  const [orgEncryptionKey, setOrgEncryptionKey] = useState('');

  const [cabinetName, setCabinetName] = useState('');
  const [workspaceLabel, setWorkspaceLabel] = useState('');
  const initialEncryptionEnabled = useRef(0);

  const [form, setForm] = useState({
    workspace: '',
    cabinet_name: '',
    description: '',
    ai_agent_service: '',
    assigned_mailbox: '',
    status: 'Active',
    retention_policy_enabled: 0,
    retention_time_unit: 'Days',
    retention_time_period: 365,
    expiry_notification_period: 30,
    expiry_based_on: 'Modified Date',
    versioning_enabled: 0,
    version_control: 'Based on numbering',
    max_versions: 10,
    encryption_enabled: 0,
    allowed_document_types: [],
    erp_system: '',
    erp_match_profiles: {},
    enable_three_way_matching: 0,
    three_way_match_config: { price_tolerance_pct: 0, amount_tolerance_pct: 0, quantity_tolerance_pct: 0 },
    enable_two_way_matching: 0,
    two_way_match_config: { price_tolerance_pct: 0, amount_tolerance_pct: 0, quantity_tolerance_pct: 0 },
    enable_gst_validation: 0,
    enable_zatca_validation: 0,
    enable_workflow: 0,
    enable_fraud_detection: 1,
    fraud_detection_config: { enabled_stages: ['exact_file_duplicate'], duplicate_scope: 'cabinet', duplicate_threshold: 80, auto_run_on_extract: false },
    mail_fetch_config: { only_after_connect: true, fetch_mode: 'last_1_month', from_date: '' },
    schema_id: '',
    document_type: 'Invoice',
  });

  const [initialFormSnapshot, setInitialFormSnapshot] = useState(null);
  const [erpCurrency, setErpCurrency] = useState('INR');

  useEffect(() => {
    let cancelled = false;
    const erpKey = String(form.erp_system || '').trim().toUpperCase();
    const fetchCurrency = async () => {
      if (!erpKey) {
        if (!cancelled) setErpCurrency('INR');
        return;
      }
      try {
        const cfg = erpKey.includes('TALLY')
          ? await APIbridge.getTallyConfig()
          : (erpKey.includes('SAP') ? await APIbridge.getSapConfig() : null);
        if (!cancelled) {
          setErpCurrency(String(cfg?.currency || 'INR').trim().toUpperCase());
        }
      } catch {
        if (!cancelled) setErpCurrency('INR');
      }
    };
    fetchCurrency();
    return () => { cancelled = true; };
  }, [form.erp_system]);

  const isDirty = useMemo(() => {
    if (!initialFormSnapshot) return false;
    return JSON.stringify(form) !== initialFormSnapshot;
  }, [form, initialFormSnapshot]);

  useEffect(() => {
    const handleBeforeUnload = (e) => {
      if (isDirty) {
        e.preventDefault();
        e.returnValue = 'You have unsaved changes. Are you sure you want to leave?';
      }
    };
    window.addEventListener('beforeunload', handleBeforeUnload);
    return () => window.removeEventListener('beforeunload', handleBeforeUnload);
  }, [isDirty]);

  const visibleTabs = useMemo(
    () => (isAdmin ? TABS : TABS.filter((t) => t.key !== 'workflow')),
    [isAdmin]
  );

  const selectedWorkspace = useMemo(
    () => workspaces.find((workspace) => workspace.name === form.workspace),
    [workspaces, form.workspace]
  );

  useEffect(() => {
    let cancelled = false;
    const loadWorkspaces = async () => {
      try {
        const rows = await APIbridge.getList('Scanify Workspace', {
          fields: '["name","workspace_name","status"]',
          filters: { status: 'Active' },
          limit_page_length: 500,
        });
        if (cancelled) return;
        setWorkspaces(Array.isArray(rows) ? rows : []);
      } catch (e) {
        console.error('Failed to load workspaces', e);
      }
    };
    loadWorkspaces();
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    let cancelled = false;
    const loadServices = async () => {
      try {
        const res = await APIbridge.getList('AI Agent Service', {
          fields: '["name", "service_name"]',
          filters: { status: 'Active' },
          limit_page_length: 500
        });
        if (cancelled) return;
        setServices(Array.isArray(res) ? res : []);
        setServiceMessage(res?.length ? '' : 'No active services found.');
      } catch (e) {
        if (cancelled) return;
        console.error('Failed to load services', e);
        setServices([]);
        setServiceMessage('Failed to load services.');
      }
    };
    loadServices();
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    let cancelled = false;
    const loadMailboxes = async () => {
      try {
        const [gmailRes, outlookRes, zohoRes] = await Promise.all([
          APIbridge.getGmailAccounts().catch(() => ({ accounts: [] })),
          APIbridge.getOutlookAccounts().catch(() => ({ accounts: [] })),
          APIbridge.getZohoMailAccounts().catch(() => ([]))
        ]);
        if (cancelled) return;
        const gmails = (gmailRes?.accounts || []).map(acc => ({ email: acc.email_address, type: 'Gmail' }));
        const outlooks = (outlookRes?.accounts || []).map(acc => ({ email: acc.email_address, type: 'Outlook' }));
        const zohoArr = Array.isArray(zohoRes) ? zohoRes : (zohoRes?.accounts || []);
        const zohos = zohoArr.map(acc => ({ email: acc.email_address, type: 'Zoho Mail' }));
        setMailboxes([...gmails, ...outlooks, ...zohos]);
      } catch (e) {
        console.error('Failed to load mailboxes', e);
      }
    };
    loadMailboxes();
    return () => {
      cancelled = true;
    };
  }, []);

  const [schemas, setSchemas] = useState([]);

  useEffect(() => {
    let cancelled = false;
    const loadSchemasOnly = async () => {
      try {
        const schemasRes = await APIbridge.client.get('/schemas').catch(() => null);
        if (cancelled) return;
        if (schemasRes && schemasRes.status === 200) {
          const schemaData = schemasRes.data;
          setSchemas(Array.isArray(schemaData) ? schemaData : []);
        }
      } catch (err) {
        console.error('Failed to load schemas in CabinetDetail', err);
      }
    };
    loadSchemasOnly();
    return () => { cancelled = true; };
  }, []);

  useEffect(() => {
    let cancelled = false;
    const loadCabinet = async () => {
      if (!id) return;
      setLoading(true);
      setError('');
      try {
        const orgId = user?.org_id || user?.orgId || 1;
        const [cab, cabConfigRes] = await Promise.all([
          APIbridge.getDoc('Scanify Cabinet', id),
          APIbridge.client.get(`/schemas/cabinet/${id}`, { params: { org_id: orgId } }).catch(() => null)
        ]);
        if (cancelled) return;

        setCabinetName(cab.cabinet_name || cab.name || id);
        setActiveCabinet(cab.name || id);
        setActiveWorkspace(cab.workspace);

        initialEncryptionEnabled.current = Number(cab.encryption_enabled || 0);

        let ws = null;
        try {
          ws = await APIbridge.getDoc('Scanify Workspace', cab.workspace);
          if (!cancelled) setWorkspaceLabel(ws?.workspace_name || cab.workspace);
        } catch {
          if (!cancelled) setWorkspaceLabel(cab.workspace || '');
        }

        let schemaId = '';
        let documentType = 'Invoice';
        let zatcaFeatureFlag;
        if (cabConfigRes && cabConfigRes.status === 200) {
          const cabConfig = cabConfigRes.data;
          if (cabConfig && cabConfig.schema_id) {
            schemaId = String(cabConfig.schema_id);
            documentType = cabConfig.document_type || 'Invoice';
          }
          if (typeof cabConfig?.feature_flags?.enable_zatca_validation === 'boolean') {
            zatcaFeatureFlag = cabConfig.feature_flags.enable_zatca_validation;
          }
        }

        const canonicalErp = normalizeErpKey(cab.erp_system) || cab.erp_system || '';
        const featureFlags = cabConfigRes?.data?.feature_flags || {};
        const isWorkflowActive = Boolean(
          cab.enable_workflow ||
          cab.three_way_match_config?.enable_workflow ||
          featureFlags.enable_workflow
        );

        const initialData = initErpMatchProfiles({
          workspace: cab.workspace || '',
          cabinet_name: cab.cabinet_name || '',
          description: cab.description || '',
          ai_agent_service: cab.ai_agent_service || '',
          assigned_mailbox: cab.assigned_mailbox || '',
          status: cab.status || 'Active',
          retention_policy_enabled: Number(cab.retention_policy_enabled || 0),
          retention_time_unit: cab.retention_time_unit || 'Days',
          retention_time_period: Number(cab.retention_time_period || 365),
          expiry_notification_period: Number(cab.expiry_notification_period || 30),
          expiry_based_on: cab.expiry_based_on || 'Modified Date',
          versioning_enabled: Number(cab.versioning_enabled || 0),
          version_control: cab.version_control || 'Based on numbering',
          max_versions: Number(cab.max_versions ?? 10),
          encryption_enabled: Number(cab.encryption_enabled || 0),
          allowed_document_types: (!cab.allowed_document_types || cab.allowed_document_types.length === 0) ? ['*'] : cab.allowed_document_types,
          erp_system: canonicalErp,
          erp_match_profiles: cab.erp_match_profiles || {},
          enable_three_way_matching: Number(cab.enable_three_way_matching || 0),
          three_way_match_config: cab.three_way_match_config || { price_tolerance_pct: 0, amount_tolerance_pct: 0, quantity_tolerance_pct: 0 },
          enable_two_way_matching: Number(cab.enable_two_way_matching || 0),
          two_way_match_config: cab.two_way_match_config || { price_tolerance_pct: 0, amount_tolerance_pct: 0, quantity_tolerance_pct: 0 },
          enable_gst_validation: (cab.enable_gst_validation === true || cab.enable_gst_validation === 1 || cab.enable_gst_validation === '1') ? 1 : 0,
          enable_zatca_validation: (() => {
            if (typeof zatcaFeatureFlag === 'boolean') return zatcaFeatureFlag ? 1 : 0;
            const stored = getStoredCabinetZatcaFlag(cab.id || cab.name || id, cab.cabinet_name);
            return typeof stored === 'boolean' ? (stored ? 1 : 0) : 0;
          })(),
          enable_workflow: isWorkflowActive ? 1 : 0,
          enable_fraud_detection: cab.enable_fraud_detection !== undefined && cab.enable_fraud_detection !== null ? Number(cab.enable_fraud_detection) : 1,
          fraud_detection_config: (() => {
            const raw = cab.fraud_detection_config;
            const parsed = typeof raw === 'string' ? JSON.parse(raw) : (raw || {});
            const stages = Array.isArray(parsed.enabled_stages) ? parsed.enabled_stages : ['exact_file_duplicate'];
            return {
              enabled_stages: stages,
              duplicate_scope: parsed.duplicate_scope || 'cabinet',
              duplicate_threshold: parsed.duplicate_threshold ?? 80,
              auto_run_on_extract: Boolean(parsed.auto_run_on_extract),
            };
          })(),
          mail_fetch_config: (() => {
            const raw = cab.mail_fetch_config;
            const parsed = typeof raw === 'string' ? (() => { try { return JSON.parse(raw); } catch { return {}; } })() : (raw || {});
            return {
              only_after_connect: parsed.only_after_connect !== undefined ? Boolean(parsed.only_after_connect) : true,
              fetch_mode: parsed.fetch_mode || 'last_1_month',
              from_date: parsed.from_date || '',
            };
          })(),
          schema_id: schemaId,
          document_type: documentType,
        });
        setForm(initialData);
        setInitialFormSnapshot(JSON.stringify(initialData));

        // Fetch Organisation Key status for validation
        try {
          const encStatusRes = await APIbridge.client.get('/org/encryption-status');
          setOrgEncryptionKey(encStatusRes.data?.has_key ? 'configured' : '');
        } catch (encErr) {
          console.error('Failed to load encryption status', encErr);
          setOrgEncryptionKey(''); // Fail closed
        }
      } catch (e) {
        console.error('Failed to load cabinet', e);
        setError('Failed to load cabinet details. It may not exist or access is denied.');
      } finally {
        if (!cancelled) setLoading(false);
      }
    };

    loadCabinet();
    return () => {
      cancelled = true;
    };
  }, [id, setActiveCabinet, setActiveWorkspace, user, isRoleAdmin]);

  const onSave = async (event) => {
    event?.preventDefault?.();
    if (!id) return;

    if (!form.workspace) {
      alert('Please select workspace.');
      setActiveTab('basic');
      return;
    }
    if (!form.cabinet_name.trim()) {
      alert('Cabinet name is required.');
      setActiveTab('basic');
      return;
    }
    if (Number(form.retention_policy_enabled) === 1) {
      if (!form.retention_time_unit || Number(form.retention_time_period) <= 0) {
        alert('Retention fields are required.');
        setActiveTab('retention');
        return;
      }
      if (Number(form.expiry_notification_period) < 0 || !form.expiry_based_on) {
        alert('Expiry configuration is required.');
        setActiveTab('retention');
        return;
      }
    }
    if (Number(form.versioning_enabled) === 1 && !form.version_control) {
      alert('Version control is required.');
      setActiveTab('versioning');
      return;
    }
    if (Number(form.enable_three_way_matching) && Number(form.enable_two_way_matching)) {
      alert('3-Way Matching and 2-Way Matching cannot be enabled at the same time.');
      setActiveTab('erp');
      return;
    }
    if (Number(form.enable_three_way_matching)) {
      const tolCheck = validateMatchConfig(form.three_way_match_config, erpCurrency);
      if (!tolCheck.valid) {
        alert(Object.values(tolCheck.errors)[0] || 'Invalid 3-Way Matching tolerance configuration.');
        setActiveTab('erp');
        return;
      }
    }
    if (Number(form.enable_two_way_matching)) {
      const tolCheck = validateMatchConfig(form.two_way_match_config, erpCurrency);
      if (!tolCheck.valid) {
        alert(Object.values(tolCheck.errors)[0] || 'Invalid 2-Way Matching tolerance configuration.');
        setActiveTab('erp');
        return;
      }
    }
    const wasEncryptionOff = initialEncryptionEnabled.current === 0;
    const enablingEncryption = Number(form.encryption_enabled) === 1;

    if (enablingEncryption && wasEncryptionOff) {
      // validation for enabling handled by UI alert
    }

    const retentionDays = Number(form.retention_policy_enabled)
      ? Number(form.retention_time_period || 0) * (retentionUnitToDays[form.retention_time_unit] || 1)
      : 0;

    setSaving(true);
    try {
      const payload = {
        workspace: form.workspace,
        cabinet_name: form.cabinet_name.trim(),
        description: form.description || '',
        ai_agent_service: form.ai_agent_service || '',
        assigned_mailbox: form.assigned_mailbox || '',
        status: form.status || 'Active',
        retention_policy_enabled: Number(form.retention_policy_enabled || 0),
        retention_time_unit: form.retention_time_unit || 'Days',
        retention_time_period: Number(form.retention_time_period || 0),
        expiry_notification_period: Number(form.expiry_notification_period || 0),
        expiry_based_on: form.expiry_based_on || 'Modified Date',
        retention_days: retentionDays,
        versioning_enabled: Number(form.versioning_enabled || 0),
        version_control: form.version_control || 'Based on numbering',
        max_versions: Number(form.max_versions ?? 10),
        encryption_enabled: Number(form.encryption_enabled || 0),
        allowed_document_types: (form.allowed_document_types || []).includes('*') ? [] : form.allowed_document_types,
        erp_system: form.erp_system || '',
        erp_match_profiles: prepareErpProfilesForSave(form),
        enable_three_way_matching: Number(form.enable_three_way_matching || 0),
        three_way_match_config: {
          ...normalizeMatchConfig(form.three_way_match_config || { price_tolerance_pct: 0, amount_tolerance_pct: 0, quantity_tolerance_pct: 0 }),
          enable_workflow: Number(form.enable_workflow || 0),
        },
        enable_two_way_matching: Number(form.enable_two_way_matching || 0),
        two_way_match_config: normalizeMatchConfig(form.two_way_match_config || { price_tolerance_pct: 0, amount_tolerance_pct: 0, quantity_tolerance_pct: 0 }),
        enable_gst_validation: Number(form.enable_gst_validation || 0),
        enable_workflow: Number(form.enable_workflow || 0),
        enable_fraud_detection: Number(form.enable_fraud_detection || 0),
        fraud_detection_config: form.fraud_detection_config || { enabled_stages: [], duplicate_scope: 'cabinet', duplicate_threshold: 80, auto_run_on_extract: false },
        mail_fetch_config: {
          only_after_connect: Boolean(form.mail_fetch_config?.only_after_connect ?? true),
          fetch_mode: form.mail_fetch_config?.fetch_mode || 'last_1_month',
          from_date: form.mail_fetch_config?.from_date || null,
        },
      };

      if (isZatcaEnabled()) {
        saveStoredCabinetZatcaFlag(form.name || id, cabinetName || form.cabinet_name, Boolean(Number(form.enable_zatca_validation || 0)));
      }

      // If workflow disabled, immediately revert all existing workflows for this cabinet to draft in backend
      if (isAdmin && !Number(form.enable_workflow)) {
        await APIbridge.client.post(`/org/workflows/cabinet/${encodeURIComponent(id)}/disable-all`).catch(() => null);
      }

      const updated = await APIbridge.updateDoc('Scanify Cabinet', id, payload);
      initialEncryptionEnabled.current = Number(updated?.encryption_enabled || payload.encryption_enabled || 0);
      setCabinetName(updated?.cabinet_name || updated?.name || cabinetName);

      if (typeof window !== 'undefined') {
        window.dispatchEvent(new CustomEvent('scanify_cabinet_workflow_toggled', {
          detail: { cabinet: id, cabinetName: form.cabinet_name, enabled: Boolean(form.enable_workflow) }
        }));
      }

      try {
        await APIbridge.client.put(`/schemas/cabinet/${id}`, {
          org_id: user?.org_id || user?.orgId || 1,
          document_type: form.schema_id ? (form.document_type || 'Invoice') : 'General',
          schema_id: form.schema_id ? parseInt(form.schema_id, 10) : null,
          feature_flags: {
            enable_fraud_detection: !!Number(form.enable_fraud_detection),
            enable_three_way_matching: !!Number(form.enable_three_way_matching),
            enable_gst_validation: !!Number(form.enable_gst_validation || 0),
            ...(isZatcaEnabled() ? { enable_zatca_validation: !!Number(form.enable_zatca_validation || 0) } : {}),
            enable_chatbot: true,
            enable_erp_sync: !!form.erp_system,
            enable_workflow: !!Number(form.enable_workflow),
          }
        });
      } catch (schemaErr) {
        console.error('Failed to link schema config to cabinet on save:', schemaErr);
        const schemaMsg = schemaErr?.response?.data?.message || schemaErr?.message || 'Unknown error';
        alert(`Cabinet saved, but failed to save Document Schema link: ${schemaMsg}`);
      }

      try {
        if (fetchCabinets) {
          await fetchCabinets(form.workspace);
        }
      } catch (refErr) {
        console.warn('Failed to refresh cabinets after update', refErr);
      }

      navigate('/cabinets');
    } catch (e) {
      console.error('Cabinet update failed', e);
      const message = e?.response?.data?.message || e?.message || 'Unknown error';
      alert(`Failed to update cabinet: ${message}`);
    } finally {
      setSaving(false);
    }
  };

  const onCancel = () => {
    navigate('/cabinets');
  };

  if (loading) {
    return <div className="p-8 text-center text-slate-500">Loading cabinet...</div>;
  }

  if (error) {
    return (
      <div className="p-8 text-center text-rose-600">
        <p>{error}</p>
        <button onClick={() => navigate('/cabinets')} className="mt-4 btn-primary">Back to Cabinets</button>
      </div>
    );
  }

  const descriptions = {
    basic: 'Configure cabinet information and upload restrictions.',
    workflow: 'Configure approval workflows and document routing for this cabinet.',
    indexing: 'Configure AI processing and mailbox ingestion.',
    tax_compliance: isZatcaEnabled()
      ? 'Configure GST verification and Saudi ZATCA compliance rules for this cabinet.'
      : 'Configure GST verification and live validation rules for this cabinet.',
    erp: 'Configure ERP integration and PO line-matching rules for this cabinet.',
    retention: 'Configure automatic document lifecycle.',
    versioning: 'Configure document version management.',
    encryption: 'Configure document security and protection.',
  };

  return (
    <>
      <div className="border-b border-slate-200 pb-3">
        <div className="flex items-start justify-between">
          <div>
            <p className="text-xs font-black text-slate-400 uppercase tracking-widest">WORKSPACE</p>
            <h1 className="text-2xl font-black text-slate-700 mt-1">{isAdmin ? 'Edit Cabinet' : 'Cabinet Details'}</h1>
            <div className="flex items-center gap-2 text-sm text-slate-700 mt-1">
              <button onClick={() => navigate('/workspaces')} className="hover:text-primary-700">Workspace</button>
              <ChevronRight size={14} />
              <button
                onClick={() => (form.workspace ? navigate(`/workspaces/${form.workspace}`) : navigate('/workspaces'))}
                className="hover:text-primary-700"
              >
                {workspaceLabel || selectedWorkspace?.workspace_name || 'Select Workspace'}
              </button>
              <ChevronRight size={14} />
              <span className="text-slate-400">{cabinetName || id}</span>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onCancel}
              className="px-5 py-2.5 rounded-lg bg-slate-100 text-slate-700 text-sm font-semibold inline-flex items-center gap-2"
            >
              <X size={18} /> Cancel
            </button>
            {isAdmin && (
              <button
                type="submit"
                form="cabinet-edit-form"
                disabled={saving}
                className="px-5 py-2.5 rounded-lg bg-primary-800 text-white text-sm font-semibold inline-flex items-center gap-2 disabled:opacity-50"
              >
                <Save size={18} /> {saving ? 'Saving...' : 'Save'}
              </button>
            )}
          </div>
        </div>
      </div>

      <form id="cabinet-edit-form" onSubmit={onSave} className="space-y-4">
        <div className="bg-white border border-slate-200 rounded-xl shadow-sm">
          {/* Scrollable Tabs navigation */}
          <div className="w-full border-b border-slate-100 overflow-hidden">
            <div className="flex overflow-x-auto whitespace-nowrap scrollbar-none gap-6 px-6 py-4">
              {visibleTabs.map((tab) => {
                const isActive = activeTab === tab.key;
                return (
                  <button
                    key={tab.key}
                    type="button"
                    onClick={() => setActiveTab(tab.key)}
                    className={`text-sm font-bold pb-2 border-b-2 flex-shrink-0 transition-colors ${isActive ? 'text-primary-800 border-primary-700' : 'text-slate-400 border-transparent hover:text-primary-700'
                      }`}
                  >
                    {tab.label}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="px-6 pb-6 pt-2">
            {activeTab !== 'indexing' && (
              <div className="bg-slate-50 border-l-4 border-primary-700 px-4 py-3 rounded-r-lg mb-6 text-xs text-slate-700 font-medium flex-shrink-0">
                {descriptions[activeTab]}
              </div>
            )}
            {activeTab === 'basic' && (
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 animate-fadeIn">
                {/* Left Column - Main Details */}
                <div className="lg:col-span-7 space-y-6">
                  <div>
                    <label className="block text-sm font-semibold text-slate-800 mb-2">Workspace*</label>
                    <select
                      value={form.workspace}
                      onChange={(e) => setForm((state) => ({ ...state, workspace: e.target.value }))}
                      disabled={!isAdmin}
                      className="w-full h-11 rounded-lg border border-slate-300 px-3 text-sm text-slate-700 bg-white focus:ring-2 focus:ring-primary-500 focus:border-transparent outline-none"
                    >
                      <option value="" disabled>Select workspace</option>
                      {workspaces.map((workspace) => (
                        <option key={workspace.name} value={workspace.name}>{workspace.workspace_name || workspace.name}</option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label className="block text-sm font-semibold text-slate-800 mb-2">Cabinet Name*</label>
                    <input
                      type="text"
                      value={form.cabinet_name}
                      onChange={(e) => setForm((state) => ({ ...state, cabinet_name: e.target.value }))}
                      disabled={!isAdmin}
                      className="w-full h-11 rounded-lg border border-slate-300 px-3 text-sm text-slate-700 bg-white focus:ring-2 focus:ring-primary-500 focus:border-transparent outline-none"
                      placeholder="Enter cabinet name"
                    />
                  </div>

                  <div>
                    <label className="block text-sm font-semibold text-slate-800 mb-2">Description</label>
                    <textarea
                      rows={4}
                      value={form.description}
                      onChange={(e) => setForm((state) => ({ ...state, description: e.target.value }))}
                      disabled={!isAdmin}
                      className="w-full rounded-lg border border-slate-300 px-3 py-2.5 text-sm text-slate-700 bg-white focus:ring-2 focus:ring-primary-500 focus:border-transparent outline-none"
                      placeholder="Enter description"
                    />
                  </div>

                  <div>
                    <label className="block text-sm font-semibold text-slate-800 mb-2">Status</label>
                    <select
                      value={form.status}
                      onChange={(e) => setForm((state) => ({ ...state, status: e.target.value }))}
                      disabled={!isAdmin}
                      className="w-full h-11 rounded-lg border border-slate-300 px-3 text-sm text-slate-700 bg-white focus:ring-2 focus:ring-primary-500 focus:border-transparent outline-none"
                    >
                      <option value="Active">Active</option>
                      <option value="Archived">Archived</option>
                    </select>
                  </div>
                </div>

                {/* Right Column - Allowed Document Types selectable cards */}
                <div className="lg:col-span-5 space-y-4">
                  <div>
                    <label className="block text-sm font-semibold text-slate-800 mb-1">Allowed Document Type</label>
                    <p className="text-xs text-slate-500 mb-4">Select the allowed format for this cabinet.</p>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                      {ALLOWED_FORMAT_CARDS.map((item) => {
                        const IconComponent = item.icon;
                        const isSelected = item.extensions.some(ext => (form.allowed_document_types || []).includes(ext));
                        return (
                          <button
                            key={item.type}
                            type="button"
                            onClick={() => {
                              if (!isAdmin) return;
                              setForm(state => {
                                let newTypes = [...(state.allowed_document_types || [])];
                                if (isSelected) {
                                  if (item.type === 'all') {
                                    newTypes = newTypes.filter(ext => ext !== '*');
                                  } else {
                                    newTypes = newTypes.filter(ext => !item.extensions.includes(ext));
                                  }
                                } else {
                                  if (item.type === 'all') {
                                    newTypes = ['*'];
                                  } else {
                                    newTypes = newTypes.filter(ext => ext !== '*');
                                    newTypes = [...newTypes, ...item.extensions];
                                  }
                                }
                                return { ...state, allowed_document_types: [...new Set(newTypes)] };
                              });
                            }}
                            className={`flex items-start gap-3 p-4 rounded-xl border text-left transition-all duration-200 select-none ${isSelected
                              ? 'bg-white border-primary-600 shadow-sm ring-2 ring-primary-100'
                              : 'bg-slate-50 border-slate-200 hover:border-slate-300 hover:bg-slate-100/50'
                              } ${!isAdmin ? 'opacity-70 cursor-not-allowed' : ''}`}
                          >
                            <div className={`p-2 rounded-lg ${item.colorClass} shrink-0`}>
                              <IconComponent size={18} />
                            </div>
                            <div className="space-y-0.5 flex-1 min-w-0">
                              <div className="flex items-center justify-between gap-2">
                                <span className="font-bold text-slate-800 text-xs uppercase">{item.label}</span>
                                <div className={`w-4 h-4 rounded-sm border flex items-center justify-center shrink-0 transition-all ${isSelected
                                  ? 'border-primary-600 bg-primary-600 text-white'
                                  : 'border-slate-300 bg-white'
                                  }`}>
                                  {isSelected && <Check size={12} strokeWidth={3} />}
                                </div>
                              </div>
                              <p className="text-[10px] text-slate-400 font-semibold leading-tight">{item.ext}</p>
                              <p className="text-[10px] text-slate-500 font-medium leading-tight">{item.desc}</p>
                            </div>
                          </button>
                        );
                      })}
                    </div>
                  </div>
                </div>
              </div>
            )}

            {activeTab === 'workflow' && isAdmin && (
              <div className="space-y-6 animate-fadeIn">
                <div className="p-6 rounded-2xl bg-white border border-slate-200 shadow-sm">
                  <div className="flex items-center justify-between">
                    <div>
                      <h4 className="text-base font-bold text-slate-800">Workflow Approval Engine</h4>
                      <p className="text-xs text-slate-500 mt-1">
                        Enable document routing, approval hierarchies, and multi-stage workflow execution for this cabinet.
                      </p>
                    </div>
                    <div className="flex items-center gap-3">
                      <span className={`text-xs font-black uppercase tracking-wider ${Number(form.enable_workflow) ? 'text-emerald-600' : 'text-slate-400'}`}>
                        {Number(form.enable_workflow) ? 'Enabled' : 'Disabled'}
                      </span>
                      <Toggle
                        checked={Boolean(Number(form.enable_workflow))}
                        disabled={!isAdmin}
                        onChange={() => {
                          if (!isAdmin) return;
                          const nextVal = Number(form.enable_workflow) ? 0 : 1;
                          setForm((state) => ({
                            ...state,
                            enable_workflow: nextVal,
                          }));
                        }}
                      />
                    </div>
                  </div>
                </div>
              </div>
            )}

            {activeTab === 'retention' && (
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-8">
                <div className="space-y-5">
                  <div className="flex items-center justify-between">
                    <label className="text-sm font-semibold text-slate-800">Retention Policy*</label>
                    <Toggle
                      checked={Number(form.retention_policy_enabled) === 1}
                      disabled={!isAdmin}
                      onChange={() => setForm((state) => ({ ...state, retention_policy_enabled: Number(state.retention_policy_enabled) ? 0 : 1 }))}
                    />
                  </div>

                  <div>
                    <label className="block text-sm font-semibold text-slate-800 mb-2">Retention Time Unit*</label>
                    <select
                      value={form.retention_time_unit}
                      onChange={(e) => setForm((state) => ({ ...state, retention_time_unit: e.target.value }))}
                      disabled={!isAdmin || Number(form.retention_policy_enabled) === 0}
                      className="w-full h-11 rounded-lg border border-slate-300 px-3 text-sm text-slate-700 bg-white disabled:bg-slate-50 disabled:text-slate-400 disabled:cursor-not-allowed focus:ring-2 focus:ring-primary-500 focus:border-transparent outline-none transition-all"
                    >
                      <option value="Days">Days</option>
                      <option value="Months">Months</option>
                      <option value="Years">Years</option>
                    </select>
                  </div>

                  <div>
                    <label className="block text-sm font-semibold text-slate-800 mb-2">Retention Time Period*</label>
                    <input
                      type="number"
                      min={1}
                      value={form.retention_time_period}
                      onChange={(e) => setForm((state) => ({ ...state, retention_time_period: e.target.value }))}
                      disabled={!isAdmin || Number(form.retention_policy_enabled) === 0}
                      className="w-full h-11 rounded-lg border border-slate-300 px-3 text-sm text-slate-700 bg-white disabled:bg-slate-50 disabled:text-slate-400 disabled:cursor-not-allowed focus:ring-2 focus:ring-primary-500 focus:border-transparent outline-none transition-all"
                      placeholder="Enter any value"
                    />
                  </div>
                </div>

                <div className="space-y-5">
                  <div>
                    <label className="block text-sm font-semibold text-slate-800 mb-2">Expiry Notification Period*</label>
                    <input
                      type="number"
                      min={0}
                      value={form.expiry_notification_period}
                      onChange={(e) => setForm((state) => ({ ...state, expiry_notification_period: e.target.value }))}
                      disabled={!isAdmin || Number(form.retention_policy_enabled) === 0}
                      className="w-full h-11 rounded-lg border border-slate-300 px-3 text-sm text-slate-700 bg-white disabled:bg-slate-50 disabled:text-slate-400 disabled:cursor-not-allowed focus:ring-2 focus:ring-primary-500 focus:border-transparent outline-none transition-all"
                      placeholder="Enter number of days"
                    />
                  </div>

                  <div>
                    <label className="block text-sm font-semibold text-slate-800 mb-2">Expiry Based on*</label>
                    <select
                      value={form.expiry_based_on}
                      onChange={(e) => setForm((state) => ({ ...state, expiry_based_on: e.target.value }))}
                      disabled={!isAdmin || Number(form.retention_policy_enabled) === 0}
                      className="w-full h-11 rounded-lg border border-slate-300 px-3 text-sm text-slate-700 bg-white disabled:bg-slate-50 disabled:text-slate-400 disabled:cursor-not-allowed focus:ring-2 focus:ring-primary-500 focus:border-transparent outline-none transition-all"
                    >
                      <option value="Created Date">Created Date</option>
                      <option value="Modified Date">Modified Date</option>
                      <option value="Upload Date">Upload Date</option>
                    </select>
                  </div>
                </div>
              </div>
            )}

            {activeTab === 'indexing' && (
              <div className={form.assigned_mailbox ? 'grid grid-cols-1 lg:grid-cols-2 gap-6 animate-fadeIn' : 'max-w-2xl space-y-6 animate-fadeIn'}>
                <div className="p-6 rounded-2xl bg-white border border-slate-200 shadow-sm space-y-5">
                  <div>
                    <h4 className="text-xs font-bold text-slate-800 uppercase tracking-wider mb-1">Ingestion & Processing</h4>
                    <p className="text-[11px] text-slate-400">Configure automated processing fields, mailbox integrations, and background extraction loops.</p>
                  </div>

                  <div>
                    <label className="block text-sm font-semibold text-slate-800 mb-2">AI Agent Service</label>
                    <select
                      value={form.ai_agent_service}
                      disabled={!isAdmin}
                      onChange={(e) => {
                        const selectedAgent = e.target.value;
                        setForm((state) => {
                          const match = schemas.find(s =>
                            s.document_type.toLowerCase() === selectedAgent.toLowerCase() ||
                            selectedAgent.toLowerCase().includes(s.document_type.toLowerCase()) ||
                            s.schema_name.toLowerCase().includes(selectedAgent.toLowerCase())
                          );
                          return {
                            ...state,
                            ai_agent_service: selectedAgent,
                            schema_id: match ? String(match.id) : state.schema_id,
                            document_type: match ? match.document_type : state.document_type
                          };
                        });
                      }}
                      className="w-full h-11 rounded-lg border border-slate-300 px-3 text-sm text-slate-700 bg-white focus:ring-2 focus:ring-primary-500 focus:border-transparent outline-none"
                    >
                      <option value="">No service assigned</option>
                      {services.map((srv) => (
                        <option key={srv.name} value={srv.name}>{srv.service_name || srv.name}</option>
                      ))}
                    </select>
                    {serviceMessage ? (
                      <p className="mt-2 text-xs text-amber-700">{serviceMessage}</p>
                    ) : null}
                    <p className="mt-1.5 text-[10px] text-slate-500 leading-normal">Assign an extractor agent to parse, tag, and extract key fields and table items automatically.</p>
                  </div>

                  <div>
                    <div className="flex justify-between items-center mb-2">
                      <label className="block text-sm font-semibold text-slate-800">Document Schema</label>
                      <span className="text-xs text-indigo-600 font-semibold">Schema & Dot-Notation Rules</span>
                    </div>
                    <select
                      value={form.schema_id}
                      disabled={!isAdmin}
                      onChange={(e) => {
                        const selectedId = e.target.value;
                        const match = schemas.find(s => String(s.id) === String(selectedId));
                        setForm((state) => ({
                          ...state,
                          schema_id: selectedId,
                          document_type: match ? match.document_type : state.document_type
                        }));
                      }}
                      className="w-full h-11 rounded-lg border border-indigo-200 px-3 text-sm text-slate-700 bg-indigo-50/40 focus:ring-2 focus:ring-indigo-500 focus:border-transparent outline-none font-medium disabled:bg-slate-100 disabled:cursor-not-allowed"
                    >
                      <option value="">No Document Schema (None Selected)</option>
                      {schemas.map((sch) => (
                        <option key={sch.id} value={sch.id}>
                          {sch.schema_name} ({sch.document_type})
                        </option>
                      ))}
                    </select>
                    <p className="mt-1.5 text-[10px] text-slate-500 leading-normal">Defines field definitions, line item structures, EAV search vectors, and UI template rules for documents in this cabinet.</p>
                  </div>

                  <div>
                    <label className="block text-sm font-semibold text-slate-800 mb-2">Assigned Mailbox</label>
                    <select
                      value={form.assigned_mailbox}
                      disabled={!isAdmin}
                      onChange={(e) => {
                        setForm((state) => ({
                          ...state,
                          assigned_mailbox: e.target.value,
                        }));
                      }}
                      className="w-full h-11 rounded-lg border border-slate-300 px-3 text-sm text-slate-700 bg-white focus:ring-2 focus:ring-primary-500 focus:border-transparent outline-none"
                    >
                      <option value="">No mailbox assigned</option>
                      {mailboxes.map((mb) => (
                        <option key={mb.email} value={mb.email}>{mb.email} ({mb.type})</option>
                      ))}
                    </select>
                    <p className="mt-1.5 text-[10px] text-slate-500 leading-normal">Synchronizes attachments received in this mailbox automatically. Matches layout boundaries and imports valid formats.</p>
                  </div>
                </div>

                {/* Right Column: Mail Fetch Configuration (shown only when a mailbox is assigned) */}
                {Boolean(form.assigned_mailbox) && (
                  <MailFetchConfigCard
                    mailFetchConfig={form.mail_fetch_config}
                    disabled={!isAdmin}
                    onChange={(nextCfg) => setForm((state) => ({ ...state, mail_fetch_config: nextCfg }))}
                  />
                )}
              </div>
            )}

            {activeTab === 'versioning' && (
              <div className="space-y-6">
                <div className="bg-blue-50 border border-blue-200 rounded-xl p-4 text-sm text-blue-800">
                  <p className="font-semibold mb-1">How Versioning Works</p>
                  <p>When enabled, each time a document's file is replaced, the previous file is automatically saved as a version snapshot. You can view and restore past versions from the Document Detail page.</p>
                </div>
                <div className="grid grid-cols-1 lg:grid-cols-2 gap-8">
                  <div className="space-y-5">
                    <div className="flex items-center justify-between">
                      <div>
                        <label className="text-sm font-semibold text-slate-800">Enable Versioning</label>
                        <p className="text-xs text-slate-500 mt-0.5">Track file history on every upload</p>
                      </div>
                      <Toggle
                        checked={Number(form.versioning_enabled) === 1}
                        disabled={!isAdmin}
                        onChange={() => setForm((state) => ({ ...state, versioning_enabled: Number(state.versioning_enabled) ? 0 : 1 }))}
                      />
                    </div>

                    <div>
                      <label className="block text-sm font-semibold text-slate-800 mb-2">Version Numbering Strategy</label>
                      <select
                        value={form.version_control}
                        onChange={(e) => setForm((state) => ({ ...state, version_control: e.target.value }))}
                        disabled={!isAdmin || Number(form.versioning_enabled) === 0}
                        className="w-full h-11 rounded-lg border border-slate-300 px-3 text-sm text-slate-700 bg-white disabled:bg-slate-50 disabled:text-slate-400 disabled:cursor-not-allowed focus:ring-2 focus:ring-primary-500 focus:border-transparent outline-none transition-all"
                      >
                        <option value="Major.Minor">Major.Minor (v1.0, v1.1, v2.0...)</option>
                        <option value="Based on numbering">Sequential (v1, v2, v3...)</option>
                      </select>
                    </div>
                  </div>

                  <div className="space-y-5">
                    <div>
                      <label className="block text-sm font-semibold text-slate-800 mb-2">Max Versions to Keep</label>
                      <input
                        type="number"
                        min={0}
                        value={form.max_versions}
                        onChange={(e) => setForm((state) => ({ ...state, max_versions: e.target.value }))}
                        disabled={!isAdmin || Number(form.versioning_enabled) === 0}
                        className="w-full h-11 rounded-lg border border-slate-300 px-3 text-sm text-slate-700 bg-white disabled:bg-slate-50 disabled:text-slate-400 disabled:cursor-not-allowed focus:ring-2 focus:ring-primary-500 focus:border-transparent outline-none transition-all"
                        placeholder="0 = unlimited"
                      />
                      <p className="mt-1.5 text-xs text-slate-500">Oldest versions are deleted automatically when this limit is exceeded. Set to 0 for unlimited.</p>
                    </div>
                  </div>
                </div>
              </div>
            )}

            {activeTab === 'encryption' && (
              <div className="space-y-6">
                <div className="bg-amber-50 border border-amber-200 rounded-xl p-4 flex gap-3">
                  <AlertTriangle size={18} className="text-amber-600 flex-shrink-0 mt-0.5" />
                  <div className="text-sm text-amber-800">
                    <p className="font-semibold mb-1">Protect New Documents with Encryption</p>
                    <p>When encryption is enabled, all new documents uploaded to this cabinet are securely encrypted while stored. Existing documents are not affected.</p>
                  </div>
                </div>

                <div className="space-y-6">
                  <div className="p-5 rounded-2xl bg-slate-50 border border-slate-200">
                    <div className="flex items-center gap-3 mb-4">
                      <div className="w-10 h-10 rounded-xl bg-primary-100 flex items-center justify-center text-primary-700">
                        <ShieldCheck size={20} />
                      </div>
                      <div>
                        <h4 className="text-sm font-black text-slate-900">Organisation-Managed Encryption</h4>
                        <p className="text-[11px] text-slate-500 font-bold uppercase tracking-wider">AES-256-GCM Protection</p>
                      </div>
                    </div>
                    <p className="text-sm text-slate-600 leading-relaxed">
                      Your organisation securely manages the encryption key. Scanify automatically encrypts new documents when this setting is enabled and decrypts them when authorised users preview or download them.
                    </p>

                    <div className="mt-6 pt-6 border-t border-slate-200">
                      <div className="flex items-center justify-between">
                        <div>
                          <p className="text-sm font-bold text-slate-800">Encrypt New Documents</p>
                          <p className="text-xs text-slate-500">
                            {Number(form.encryption_enabled) === 1
                              ? "New documents will be securely encrypted when stored."
                              : "New documents will be stored without encryption."}
                          </p>
                        </div>
                        <div className="flex items-center gap-3">
                          <span className={`text-xs font-semibold ${Number(form.encryption_enabled) === 1 ? 'text-primary-700' : 'text-slate-500'}`}>
                            {Number(form.encryption_enabled) === 1 ? 'Encryption Enabled' : 'Encryption Disabled'}
                          </span>
                          <Toggle
                            checked={Number(form.encryption_enabled) === 1}
                            disabled={!isAdmin}
                            onChange={() => {
                              if (Number(form.encryption_enabled) === 0 && !orgEncryptionKey) {
                                alert('Cannot enable encryption: No organisation key has been generated. Please contact your administrator.');
                                return;
                              }
                              setForm((state) => ({ ...state, encryption_enabled: Number(state.encryption_enabled) ? 0 : 1 }));
                            }}
                          />
                        </div>
                      </div>
                    </div>

                    {Number(form.encryption_enabled) === 1 && !orgEncryptionKey && (
                      <div className="mt-4 p-4 bg-rose-50 border border-rose-200 rounded-xl flex gap-3 animate-pulse">
                        <AlertTriangle size={20} className="text-rose-600 shrink-0 mt-0.5" />
                        <div>
                          <p className="text-xs font-black text-rose-800 uppercase tracking-wider mb-1">Security Configuration Incomplete</p>
                          <p className="text-xs text-rose-700 leading-relaxed font-medium">
                            No encryption key has been generated for this organisation. Encryption will not be applied to new documents until an administrator generates a key in the <strong>Admin App &gt; Security</strong> tab.
                          </p>
                        </div>
                      </div>
                    )}
                  </div>

                  {Number(form.encryption_enabled) === 1 && (
                    <div className="p-4 bg-primary-50 border border-primary-200 rounded-xl flex gap-3">
                      <ShieldCheck size={18} className="text-primary-700 shrink-0" />
                      <p className="text-xs text-primary-900 font-medium leading-relaxed">
                        Encryption is active. All new files will be encrypted using the organizational master key.
                        Decryption occurs automatically for authorized users during view and download.
                      </p>
                    </div>
                  )}
                </div>
              </div>
            )}

            {activeTab === 'tax_compliance' && (
              <TaxComplianceSection
                Toggle={Toggle}
                disabled={!isAdmin}
                gstEnabled={form.enable_gst_validation}
                onToggleGst={() => setForm((state) => ({
                  ...state,
                  enable_gst_validation: Number(state.enable_gst_validation || 0) ? 0 : 1
                }))}
                zatcaEnabled={form.enable_zatca_validation}
                onToggleZatca={() => setForm((state) => ({
                  ...state,
                  enable_zatca_validation: Number(state.enable_zatca_validation || 0) ? 0 : 1
                }))}
              />
            )}

            {activeTab === 'erp' && (
              <div className="space-y-6">
                {/* ── SEPARATE DEDICATED CARD: ERP INTEGRATION ── */}
                <div className="p-5 rounded-2xl bg-white border border-slate-200 shadow-sm">
                  <div className="flex items-center justify-between border-b border-slate-100 pb-4 mb-6">
                    <div>
                      <h4 className="text-sm font-bold text-slate-800">ERP Integration</h4>
                      <p className="text-xs text-slate-500 mt-0.5">Configure which ERP system this cabinet will integrate with for posting extracted data.</p>
                    </div>
                    <Toggle
                      disabled={!isAdmin}
                      checked={!!form.erp_system}
                      onChange={() => setForm((state) => switchErpSystem(state, state.erp_system ? '' : 'SAP'))}
                    />
                  </div>

                  {!!form.erp_system && (
                    <div className="space-y-6 animate-fadeIn">
                      <div>
                        <label className="block text-xs font-black uppercase tracking-wider text-slate-700 mb-2">ERP System</label>
                        <CustomDropdown
                          options={ERP_SYSTEM_OPTIONS}
                          value={form.erp_system || ''}
                          onChange={(nextErp) => setForm((state) => switchErpSystem(state, nextErp))}
                          placeholder="Select ERP System"
                          disabled={!isAdmin}
                          className="w-full lg:w-1/2"
                        />
                      </div>

                      <ErpMatchingSection
                        form={form}
                        setForm={setForm}
                        Toggle={Toggle}
                        currency={erpCurrency}
                        disabled={!isAdmin}
                      />
                    </div>
                  )}

                </div>
              </div>)}

            {activeTab === 'fraud' && (
              <div className="space-y-6 animate-fadeIn">
                <div className="p-5 rounded-2xl bg-white border border-slate-200 shadow-sm space-y-6">
                  {/* Master Engine Control Header */}
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-slate-100 pb-4">
                    <div>
                      <div className="flex items-center gap-2.5">
                        <h4 className="text-sm font-bold text-slate-800">Enable AI Fraud Detection Engine</h4>
                        {Number(form.enable_fraud_detection) === 1 ? (
                          <span className="px-2.5 py-0.5 rounded-full text-[10px] font-black uppercase tracking-wider bg-emerald-100 text-emerald-700 border border-emerald-200">
                            Engine Active
                          </span>
                        ) : (
                          <span className="px-2.5 py-0.5 rounded-full text-[10px] font-black uppercase tracking-wider bg-slate-100 text-slate-600 border border-slate-200">
                            Engine Inactive
                          </span>
                        )}
                      </div>
                      <p className="text-xs text-slate-500 mt-1">
                        Comprehensive security pipeline including Duplicate Detection, Document Integrity Forensics, and Vendor Credential Risk.
                      </p>
                    </div>
                    <div className="flex items-center gap-3 flex-shrink-0">
                      <Link
                        to={`/fraud-dashboard?cabinet=${encodeURIComponent(form.cabinet_name || cabinetName || id)}`}
                        className="flex items-center gap-2 px-3.5 py-2 bg-violet-600 hover:bg-violet-700 text-white rounded-xl text-xs font-black uppercase tracking-widest transition-all shadow-md"
                      >
                        <ShieldAlert size={14} />
                        <span>Fraud Dashboard</span>
                      </Link>
                      <Toggle
                        disabled={!isAdmin}
                        checked={Number(form.enable_fraud_detection) === 1}
                        onChange={() => setForm((state) => ({
                          ...state,
                          enable_fraud_detection: Number(state.enable_fraud_detection) ? 0 : 1
                        }))}
                      />
                    </div>
                  </div>

                  {/* Engine Inactive Warning Callout */}
                  {Number(form.enable_fraud_detection) !== 1 && (
                    <div className="rounded-xl border border-amber-200 bg-amber-50/70 p-3.5 flex items-start gap-3 text-amber-900 text-xs">
                      <AlertTriangle size={18} className="text-amber-600 flex-shrink-0 mt-0.5" />
                      <div>
                        <p className="font-bold">Fraud Detection Engine is Paused for this Cabinet</p>
                        <p className="text-[11px] text-amber-800 mt-0.5">
                          Documents uploaded to this cabinet will bypass automated security scans. Existing stage configurations below are preserved and will activate when the engine is turned ON.
                        </p>
                      </div>
                    </div>
                  )}

                  {/* Active Detection Stages Container */}
                  <div className={"space-y-6 pt-1 transition-opacity duration-200 " + (Number(form.enable_fraud_detection) !== 1 ? "opacity-60" : "")}>
                    <div>
                      <div className="flex items-center justify-between mb-3">
                        <h5 className="text-xs font-black uppercase tracking-wider text-slate-700">Active Detection Stages</h5>
                        {Number(form.enable_fraud_detection) !== 1 && (
                          <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider">
                            Engine Inactive (Config Preserved)
                          </span>
                        )}
                      </div>

                      <div className="space-y-4">
                        {(() => {
                          const isEngineOn = Number(form.enable_fraud_detection) === 1;
                          const stages = form.fraud_detection_config?.enabled_stages || [];

                          const isExactEnabled = stages.includes('exact_file_duplicate') || stages.includes('duplicate_check');
                          const isContentEnabled = stages.includes('content_duplicate') || stages.includes('duplicate_check');
                          const isTamperEnabled = stages.includes('tamper_analysis');
                          const isVendorRiskEnabled = stages.includes('vendor_risk');

                          const toggleStage = (stageKey) => {
                            if (!isAdmin || !isEngineOn) return;
                            setForm(state => {
                              let curr = state.fraud_detection_config?.enabled_stages || [];
                              if (curr.includes('duplicate_check')) {
                                const expanded = new Set(curr.filter(s => s !== 'duplicate_check'));
                                expanded.add('exact_file_duplicate');
                                expanded.add('content_duplicate');
                                curr = Array.from(expanded);
                              }
                              const isCurrentlyOn = curr.includes(stageKey);
                              const next = isCurrentlyOn ? curr.filter(s => s !== stageKey) : [...curr, stageKey];
                              return {
                                ...state,
                                fraud_detection_config: {
                                  ...state.fraud_detection_config,
                                  enabled_stages: next
                                }
                              };
                            });
                          };

                          return (
                            <>
                              {/* Stage 1: Exact File Duplicate (Clone) Detection */}
                              <div className={"rounded-xl border p-4 space-y-3 transition-colors " + (isExactEnabled && isEngineOn ? "border-indigo-200 bg-indigo-50/30" : "border-slate-200 bg-slate-50/50")}>
                                <div className="flex items-start justify-between gap-3">
                                  <label className={"flex items-start gap-3 select-none flex-1 " + (!isAdmin || !isEngineOn ? "cursor-not-allowed" : "cursor-pointer")}>
                                    <input
                                      type="checkbox"
                                      disabled={!isAdmin || !isEngineOn}
                                      checked={isExactEnabled}
                                      onChange={() => toggleStage('exact_file_duplicate')}
                                      className="mt-0.5 accent-indigo-600 w-4 h-4 rounded"
                                    />
                                    <div>
                                      <div className="flex items-center gap-2">
                                        <p className="text-xs font-bold text-slate-800">Exact File Duplicate (Clone) Detection</p>
                                        <span className="px-1.5 py-0.5 text-[9px] font-black uppercase tracking-wider bg-indigo-100 text-indigo-700 rounded">
                                          Default Active
                                        </span>
                                      </div>
                                      <p className="text-[11px] text-slate-500 mt-0.5">
                                        Detect 100% identical re-uploaded files and exact duplicate copies across documents via SHA-256 hash.
                                      </p>
                                    </div>
                                  </label>
                                  <span className={"text-[10px] font-bold px-2 py-0.5 rounded-md uppercase tracking-wider " + (isExactEnabled && isEngineOn ? "bg-emerald-100 text-emerald-700" : "bg-slate-100 text-slate-500")}>
                                    {isExactEnabled && isEngineOn ? "ON" : "OFF"}
                                  </span>
                                </div>
                              </div>

                              {/* Stage 2: Document Content Duplicate */}
                              <div className={"rounded-xl border p-4 space-y-4 transition-colors " + (isContentEnabled && isEngineOn ? "border-violet-200 bg-violet-50/30" : "border-slate-200 bg-slate-50/50")}>
                                <div className="flex items-start justify-between gap-3">
                                  <label className={"flex items-start gap-3 select-none flex-1 " + (!isAdmin || !isEngineOn ? "cursor-not-allowed" : "cursor-pointer")}>
                                    <input
                                      type="checkbox"
                                      disabled={!isAdmin || !isEngineOn}
                                      checked={isContentEnabled}
                                      onChange={() => toggleStage('content_duplicate')}
                                      className="mt-0.5 accent-indigo-600 w-4 h-4 rounded"
                                    />
                                    <div>
                                      <div className="flex items-center gap-2">
                                        <p className="text-xs font-bold text-slate-800">Document Content Duplicate Detection</p>
                                        <span className="px-1.5 py-0.5 text-[9px] font-black uppercase tracking-wider bg-slate-200 text-slate-600 rounded">
                                          Off By Default
                                        </span>
                                      </div>
                                      <p className="text-[11px] text-slate-500 mt-0.5">
                                        Detect matching text, invoice numbers, fuzzy number matches (Levenshtein), and financial overlaps.
                                      </p>
                                    </div>
                                  </label>
                                  <span className={"text-[10px] font-bold px-2 py-0.5 rounded-md uppercase tracking-wider " + (isContentEnabled && isEngineOn ? "bg-emerald-100 text-emerald-700" : "bg-slate-100 text-slate-500")}>
                                    {isContentEnabled && isEngineOn ? "ON" : "OFF"}
                                  </span>
                                </div>

                                {isContentEnabled && (
                                  <div className="pl-7 pt-2 border-t border-slate-200/80 grid grid-cols-1 md:grid-cols-2 gap-4">
                                    <div>
                                      <label className="block text-[11px] font-semibold text-slate-700 mb-1">Duplicate Check Scope</label>
                                      <select
                                        disabled={!isAdmin || !isEngineOn}
                                        value={form.fraud_detection_config?.duplicate_scope || 'cabinet'}
                                        onChange={(e) => setForm(state => ({ ...state, fraud_detection_config: { ...state.fraud_detection_config, duplicate_scope: e.target.value } }))}
                                        className="w-full p-2 text-xs rounded-lg border border-slate-300 focus:outline-none focus:ring-2 focus:ring-indigo-500 bg-white appearance-none disabled:bg-slate-100"
                                      >
                                        <option value="cabinet">This Cabinet Only</option>
                                        <option value="org">Entire Organization</option>
                                      </select>
                                    </div>
                                    <div>
                                      <label className="block text-[11px] font-semibold text-slate-700 mb-1">Similarity Threshold (%)</label>
                                      <input
                                        type="number"
                                        min="50"
                                        max="100"
                                        step="1"
                                        disabled={!isAdmin || !isEngineOn}
                                        value={form.fraud_detection_config?.duplicate_threshold ?? 80}
                                        onChange={(e) => setForm(state => ({ ...state, fraud_detection_config: { ...state.fraud_detection_config, duplicate_threshold: Number(e.target.value) } }))}
                                        className="w-full h-9 rounded-lg border border-slate-300 px-3 text-xs bg-white focus:ring-2 focus:ring-indigo-500 outline-none disabled:bg-slate-100"
                                      />
                                      <p className="text-[10px] text-slate-400 mt-1">Invoice numbers above this threshold are flagged as duplicates.</p>
                                    </div>
                                  </div>
                                )}
                              </div>

                              {/* Stage 3: Tamper & Edit Detection */}
                              <div className={"rounded-xl border p-4 space-y-3 transition-colors " + (isTamperEnabled && isEngineOn ? "border-red-200 bg-red-50/30" : "border-slate-200 bg-slate-50/50")}>
                                <div className="flex items-start justify-between gap-3">
                                  <label className={"flex items-start gap-3 select-none flex-1 " + (!isAdmin || !isEngineOn ? "cursor-not-allowed" : "cursor-pointer")}>
                                    <input
                                      type="checkbox"
                                      disabled={!isAdmin || !isEngineOn}
                                      checked={isTamperEnabled}
                                      onChange={() => toggleStage('tamper_analysis')}
                                      className="mt-0.5 accent-indigo-600 w-4 h-4 rounded"
                                    />
                                    <div>
                                      <div className="flex items-center gap-2">
                                        <p className="text-xs font-bold text-slate-800">Document Integrity &amp; Tamper Detection</p>
                                        <span className="px-1.5 py-0.5 text-[9px] font-black uppercase tracking-wider bg-slate-200 text-slate-600 rounded">
                                          Off By Default
                                        </span>
                                      </div>
                                      <p className="text-[11px] text-slate-500 mt-0.5">
                                        Detect Photoshop / PDF24 modifications, incremental PDF revisions, creation date anomalies, and font/layout tampering. Blocks AI extraction if tampered.
                                      </p>
                                    </div>
                                  </label>
                                  <span className={"text-[10px] font-bold px-2 py-0.5 rounded-md uppercase tracking-wider " + (isTamperEnabled && isEngineOn ? "bg-emerald-100 text-emerald-700" : "bg-slate-100 text-slate-500")}>
                                    {isTamperEnabled && isEngineOn ? "ON" : "OFF"}
                                  </span>
                                </div>
                              </div>

                              {/* Stage 4: Vendor Risk & Bank Details Audit */}
                              <div className={"rounded-xl border p-4 space-y-3 transition-colors " + (isVendorRiskEnabled && isEngineOn ? "border-amber-200 bg-amber-50/30" : "border-slate-200 bg-slate-50/50")}>
                                <div className="flex items-start justify-between gap-3">
                                  <label className={"flex items-start gap-3 select-none flex-1 " + (!isAdmin || !isEngineOn ? "cursor-not-allowed" : "cursor-pointer")}>
                                    <input
                                      type="checkbox"
                                      disabled={!isAdmin || !isEngineOn}
                                      checked={isVendorRiskEnabled}
                                      onChange={() => toggleStage('vendor_risk')}
                                      className="mt-0.5 accent-indigo-600 w-4 h-4 rounded"
                                    />
                                    <div>
                                      <div className="flex items-center gap-2">
                                        <p className="text-xs font-bold text-slate-800">Vendor Risk &amp; Bank Details Audit</p>
                                        <span className="px-1.5 py-0.5 text-[9px] font-black uppercase tracking-wider bg-slate-200 text-slate-600 rounded">
                                          Off By Default
                                        </span>
                                      </div>
                                      <p className="text-[11px] text-slate-500 mt-0.5">
                                        Detect if vendor payment account number or IFSC/routing code changes relative to the historical vendor baseline. Flags bank credential mismatches as High Risk.
                                      </p>
                                    </div>
                                  </label>
                                  <span className={"text-[10px] font-bold px-2 py-0.5 rounded-md uppercase tracking-wider " + (isVendorRiskEnabled && isEngineOn ? "bg-emerald-100 text-emerald-700" : "bg-slate-100 text-slate-500")}>
                                    {isVendorRiskEnabled && isEngineOn ? "ON" : "OFF"}
                                  </span>
                                </div>
                              </div>
                            </>
                          );
                        })()}
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            )}

          </div>
        </div>
      </form>
    </>
  );
}

