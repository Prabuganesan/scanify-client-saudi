import { useEffect, useMemo, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { AlertTriangle, Check, ChevronRight, Save, ShieldCheck } from 'lucide-react';
import { ALLOWED_FORMAT_CARDS } from '../utils/allowedDocumentTypes';
import APIbridge from '../services/APIbridge';
import { useApp } from '../context/AppContext';
import CustomDropdown from '../components/common/CustomDropdown';
import ConfirmDialog from '../components/common/ConfirmDialog';
import ErpMatchingSection from '../components/cabinet/ErpMatchingSection';
import TaxComplianceSection from '../components/cabinet/TaxComplianceSection';
import MailFetchConfigCard from './components/MailFetchConfigCard';
import { isZatcaEnabled, saveStoredCabinetZatcaFlag } from '../config/cabinetConfigRegistry';
import {
  normalizeMatchConfig,
  prepareErpProfilesForSave,
  switchErpSystem,
  validateMatchConfig,
} from '../components/cabinet/erpMatchingUtils';
import {
  CABINET_DUPLICATE_ERROR,
  isDuplicateName,
  normalizeEntityName,
} from '../utils/nameValidation';

const CREATE_CABINET_INITIAL_FORM = {
  workspace: '',
  cabinet_name: '',
  description: '',
  ai_agent_service: '',
  assigned_mailbox: '',
  retention_policy_enabled: 0,
  retention_time_unit: 'Days',
  retention_time_period: 365,
  expiry_notification_period: 30,
  expiry_based_on: 'Modified Date',
  versioning_enabled: 0,
  version_control: 'Based on numbering',
  max_versions: 10,
  encryption_enabled: 0,
  allowed_document_types: ['*'],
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
  fraud_detection_config: {
    enabled_stages: ['exact_file_duplicate'],
    duplicate_scope: 'cabinet',
    duplicate_threshold: 80,
    auto_run_on_extract: false,
  },
  mail_fetch_config: { only_after_connect: true, fetch_mode: 'last_1_month', from_date: '' },
  schema_id: '',
  document_type: 'Invoice',
};

const CREATE_ERP_SYSTEM_OPTIONS = [
  { value: '', label: 'Select ERP System (None)' },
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

const Toggle = ({ checked, onChange, disabled = false }) => (
  <button
    type="button"
    disabled={disabled}
    onClick={() => !disabled && onChange?.()}
    className={`relative inline-flex h-8 w-16 items-center rounded-full transition-colors ${checked ? 'bg-primary-700' : 'bg-slate-300'} ${disabled ? 'opacity-50 cursor-not-allowed' : ''}`}
  >
    <span
      className={`inline-block h-6 w-6 transform rounded-full bg-white transition-transform ${checked ? 'translate-x-9' : 'translate-x-1'}`}
    />
  </button>
);

export default function CabinetCreate() {
  const navigate = useNavigate();
  const { user, fetchCabinets } = useApp();
  const isAdmin = user?.role === 'org_admin' || user?.role === 'super_admin';
  const visibleTabs = useMemo(
    () => (isAdmin ? TABS : TABS.filter((tab) => tab.key !== 'workflow')),
    [isAdmin]
  );
  const [searchParams] = useSearchParams();
  const workspaceFromQuery = searchParams.get('workspace') || '';
  const source = searchParams.get('source') || '';
  const fromCabinetsMenu = source === 'cabinets';

  const [workspaces, setWorkspaces] = useState([]);
  const [existingCabinets, setExistingCabinets] = useState([]);
  const [cabinetNameError, setCabinetNameError] = useState('');
  const [popupNotice, setPopupNotice] = useState({ open: false, title: '', message: '' });
  const showPopup = (title, message) => setPopupNotice({ open: true, title, message });
  const [services, setServices] = useState([]);
  const [mailboxes, setMailboxes] = useState([]);
  const [serviceMessage, setServiceMessage] = useState('');
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [activeTab, setActiveTab] = useState('basic');
  const [orgEncryptionKey, setOrgEncryptionKey] = useState('');

  const [form, setForm] = useState({
    ...CREATE_CABINET_INITIAL_FORM,
    workspace: workspaceFromQuery,
  });

  const [defaultWorkspace, setDefaultWorkspace] = useState(workspaceFromQuery);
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
    if (!defaultWorkspace) return false;
    return JSON.stringify(form) !== JSON.stringify({
      ...CREATE_CABINET_INITIAL_FORM,
      workspace: defaultWorkspace,
    });
  }, [form, defaultWorkspace]);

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

  useEffect(() => {
    let cancelled = false;
    const loadWorkspaces = async () => {
      setLoading(true);
      try {
        const rows = await APIbridge.getList('Scanify Workspace', {
          fields: '["name","workspace_name","status"]',
          filters: { status: 'Active' },
          limit_page_length: 500,
        });
        if (cancelled) return;
        const active = Array.isArray(rows) ? rows : [];
        setWorkspaces(active);

        const initialWs = workspaceFromQuery || (active.length > 0 ? active[0].name : '');
        if (initialWs) {
          setDefaultWorkspace(initialWs);
          setForm((state) => ({ ...state, workspace: initialWs }));
          // Fetch Org Key for validation independently of ws.client_environment
          try {
            const encStatusRes = await APIbridge.client.get('/org/encryption-status');
            if (!cancelled) {
              setOrgEncryptionKey(encStatusRes.data?.has_key ? 'configured' : '');
            }
          } catch (encErr) {
            console.error('Failed to load encryption status', encErr);
            if (!cancelled) setOrgEncryptionKey(''); // Fail closed
          }
        }
      } catch (error) {
        console.error('Failed to load workspaces for cabinet creation', error);
      } finally {
        if (!cancelled) setLoading(false);
      }
    };
    loadWorkspaces();
    return () => {
      cancelled = true;
    };
  }, [workspaceFromQuery]);

  useEffect(() => {
    let cancelled = false;
    const loadWorkspaceCabinets = async () => {
      if (!form.workspace) {
        setExistingCabinets([]);
        return;
      }
      try {
        const rows = await APIbridge.getList('Scanify Cabinet', {
          fields: '["name","cabinet_name","workspace"]',
          filters: { workspace: form.workspace },
          limit_page_length: 500,
        });
        if (!cancelled) {
          setExistingCabinets(Array.isArray(rows) ? rows : []);
        }
      } catch {
        if (!cancelled) setExistingCabinets([]);
      }
    };
    loadWorkspaceCabinets();
    return () => {
      cancelled = true;
    };
  }, [form.workspace]);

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
      } catch (error) {
        if (cancelled) return;
        console.error('Failed to load services', error);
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
    const loadSchemas = async () => {
      try {
        const res = await APIbridge.client.get('/schemas');
        if (res.status === 200) {
          const data = res.data;
          if (!cancelled) setSchemas(Array.isArray(data) ? data : []);
        }
      } catch (err) {
        console.error('Failed to load schemas', err);
      }
    };
    loadSchemas();
    return () => { cancelled = true; };
  }, []);

  const selectedWorkspace = useMemo(
    () => workspaces.find((workspace) => String(workspace.name) === String(form.workspace)),
    [workspaces, form.workspace]
  );

  const submitCreate = async (event) => {
    event.preventDefault();

    if (!form.workspace) {
      showPopup('Validation Error', 'Please select workspace.');
      setActiveTab('basic');
      return;
    }
    const trimmedCabinetName = normalizeEntityName(form.cabinet_name);
    if (!trimmedCabinetName) {
      setCabinetNameError('Cabinet name is required.');
      showPopup('Validation Error', 'Cabinet name is required.');
      setActiveTab('basic');
      return;
    }
    const existingCabinetNames = (existingCabinets || []).map((c) => c.cabinet_name || c.name);
    if (isDuplicateName(trimmedCabinetName, existingCabinetNames)) {
      setCabinetNameError(CABINET_DUPLICATE_ERROR);
      showPopup('Duplicate Cabinet Name', CABINET_DUPLICATE_ERROR);
      setActiveTab('basic');
      return;
    }
    setCabinetNameError('');
    if (Number(form.retention_policy_enabled) === 1) {
      if (!form.retention_time_unit || Number(form.retention_time_period) <= 0) {
        showPopup('Validation Error', 'Retention fields are required.');
        setActiveTab('retention');
        return;
      }
      if (Number(form.expiry_notification_period) < 0 || !form.expiry_based_on) {
        showPopup('Validation Error', 'Expiry configuration is required.');
        setActiveTab('retention');
        return;
      }
    }
    if (Number(form.versioning_enabled) === 1 && !form.version_control) {
      showPopup('Validation Error', 'Version control is required.');
      setActiveTab('versioning');
      return;
    }
    if (Number(form.enable_three_way_matching) && Number(form.enable_two_way_matching)) {
      showPopup('Validation Error', '2-Way Matching and 3-Way Matching cannot be enabled at the same time. Please choose only one matching mode.');
      setActiveTab('erp');
      return;
    }
    if (Number(form.enable_three_way_matching)) {
      const tolCheck = validateMatchConfig(form.three_way_match_config, erpCurrency);
      if (!tolCheck.valid) {
        showPopup('Validation Error', Object.values(tolCheck.errors)[0] || 'Invalid 3-Way Matching tolerance configuration.');
        setActiveTab('erp');
        return;
      }
    }
    if (Number(form.enable_two_way_matching)) {
      const tolCheck = validateMatchConfig(form.two_way_match_config, erpCurrency);
      if (!tolCheck.valid) {
        showPopup('Validation Error', Object.values(tolCheck.errors)[0] || 'Invalid 2-Way Matching tolerance configuration.');
        setActiveTab('erp');
        return;
      }
    }
    // encryption_password check removed - handled by org key alert

    const retentionDays = Number(form.retention_policy_enabled)
      ? Number(form.retention_time_period || 0) * (retentionUnitToDays[form.retention_time_unit] || 1)
      : 0;

    setSubmitting(true);
    try {
      const created = await APIbridge.createDoc('Scanify Cabinet', {
        workspace: form.workspace,
        cabinet_name: trimmedCabinetName,
        description: form.description || '',
        ai_agent_service: form.ai_agent_service || '',
        assigned_mailbox: form.assigned_mailbox || '',
        status: 'Active',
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
          ...normalizeMatchConfig(form.three_way_match_config),
          enable_workflow: Number(form.enable_workflow || 0),
        },
        enable_two_way_matching: Number(form.enable_two_way_matching || 0),
        two_way_match_config: normalizeMatchConfig(form.two_way_match_config),
        enable_gst_validation: Number(form.enable_gst_validation || 0),
        enable_workflow: Number(form.enable_workflow || 0),
        enable_fraud_detection: Number(form.enable_fraud_detection !== undefined ? form.enable_fraud_detection : 1),
        fraud_detection_config: form.fraud_detection_config || { enabled_stages: ['exact_file_duplicate'], duplicate_scope: 'cabinet', duplicate_threshold: 80, auto_run_on_extract: false },
        mail_fetch_config: {
          only_after_connect: Boolean(form.mail_fetch_config?.only_after_connect ?? true),
          fetch_mode: form.mail_fetch_config?.fetch_mode || 'last_1_month',
          from_date: form.mail_fetch_config?.from_date || null,
        },
      });

      const cabinetId = created?.name || created?.id;
      if (cabinetId) {
        if (isZatcaEnabled()) {
          saveStoredCabinetZatcaFlag(cabinetId, form.cabinet_name, Boolean(Number(form.enable_zatca_validation || 0)));
        }

        try {
          await APIbridge.client.put(`/schemas/cabinet/${cabinetId}`, {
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
              enable_workflow: !!Number(form.enable_workflow || 0),
            }
          });
        } catch (schemaErr) {
          console.error('Failed to link schema config to cabinet:', schemaErr);
        }
      }

      try {
        if (fetchCabinets) {
          await fetchCabinets(form.workspace);
        }
      } catch (refErr) {
        console.warn('Failed to refresh cabinets after creation', refErr);
      }

      const createdTarget = cabinetId || form.cabinet_name.trim();
      if (workspaceFromQuery) {
        navigate(`/workspaces/${encodeURIComponent(workspaceFromQuery)}`, {
          state: { highlightCabinet: createdTarget },
        });
      } else {
        navigate('/cabinets', {
          state: { highlightCabinet: createdTarget },
        });
      }
    } catch (error) {
      console.error('Cabinet creation failed', error);
      const message = error?.response?.data?.message || error?.message || 'Unknown error';
      if (message === CABINET_DUPLICATE_ERROR || error?.response?.status === 409) {
        setCabinetNameError(CABINET_DUPLICATE_ERROR);
        showPopup('Duplicate Cabinet Name', CABINET_DUPLICATE_ERROR);
        setActiveTab('basic');
      } else {
        showPopup('Cabinet Creation Failed', `Failed to create cabinet: ${message}`);
      }
    } finally {
      setSubmitting(false);
    }
  };

  const descriptions = {
    basic: 'Configure cabinet information and upload restrictions.',
    workflow: 'Configure document approval workflows, routing rules, and multi-stage pipelines for this cabinet.',
    indexing: 'Configure AI processing agent, document schema, and mailbox ingestion.',
    fraud: 'Configure AI fraud inspection engine and duplicate invoice thresholds.',
    tax_compliance: isZatcaEnabled()
      ? 'Configure GST verification and Saudi ZATCA compliance rules for this cabinet.'
      : 'Configure GST verification and live validation rules for this cabinet.',
    erp: 'Configure ERP system integration (SAP, Tally) and PO line-matching rules.',
    retention: 'Configure automatic document lifecycle and retention rules.',
    versioning: 'Configure document version management.',
    encryption: 'Configure document security and protection.',
  };

  return (
    <>
      <div className="border-b border-slate-200 pb-3">
        <div className="flex items-start justify-between">
          <div>
            {fromCabinetsMenu ? (
              <p className="text-xs font-black text-slate-400 uppercase tracking-widest">WORKSPACE</p>
            ) : (
              <p className="text-xs font-black text-slate-400 uppercase tracking-widest">{selectedWorkspace?.workspace_name || selectedWorkspace?.name || 'Select Workspace'}</p>
            )}
            <h1 className="text-2xl font-black text-slate-700 mt-1">Create Cabinet</h1>
            <div className="flex items-center gap-2 text-sm text-slate-700 mt-1">
              <button type="button" onClick={() => navigate('/workspaces')} className="hover:text-primary-700">Workspace</button>
              <ChevronRight size={14} className="text-slate-400" />
              <button
                type="button"
                onClick={() => (form.workspace ? navigate(`/workspaces/${form.workspace}`) : navigate('/workspaces'))}
                className="hover:text-primary-700 font-semibold"
              >
                {selectedWorkspace?.workspace_name || selectedWorkspace?.name || 'Select Workspace'}
              </button>
              <ChevronRight size={14} className="text-slate-400" />
              <span className="text-slate-400 font-semibold">New Cabinet</span>
            </div>
          </div>
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => navigate(-1)}
              disabled={submitting}
              className="px-5 py-2.5 rounded-lg border border-slate-300 text-slate-700 text-sm font-semibold hover:bg-slate-50 transition-colors"
            >
              Cancel
            </button>
            <button
              type="submit"
              form="cabinet-create-form"
              disabled={loading || submitting || !isDirty}
              className="px-5 py-2.5 rounded-lg bg-primary-800 text-white text-sm font-semibold inline-flex items-center gap-2 disabled:bg-slate-100 disabled:text-slate-400 disabled:cursor-not-allowed transition-colors"
            >
              {submitting ? (
                <>
                  <svg className="animate-spin -ml-1 mr-2 h-4 w-4 text-slate-400" xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24">
                    <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4"></circle>
                    <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"></path>
                  </svg>
                  Saving...
                </>
              ) : (
                <>
                  <Save size={18} /> Save Changes
                </>
              )}
            </button>
          </div>
        </div>
      </div>

      <form id="cabinet-create-form" onSubmit={submitCreate} className="space-y-4">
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
            {loading ? (
              <div className="text-slate-500">Loading workspace data...</div>
            ) : (
              <>
                {activeTab === 'basic' && (
                  <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 animate-fadeIn">
                    {/* Left Column - Main Details */}
                    <div className="lg:col-span-7 space-y-6">
                      <div>
                        <label className="block text-sm font-semibold text-slate-800 mb-2">Workspace*</label>
                        {workspaceFromQuery ? (
                          <div className="w-full h-11 rounded-lg border border-slate-200 bg-slate-50 px-3 flex items-center text-sm text-slate-700 font-medium cursor-not-allowed opacity-80">
                            {selectedWorkspace?.workspace_name || selectedWorkspace?.name || workspaceFromQuery}
                          </div>
                        ) : (
                          <select
                            value={form.workspace}
                            onChange={(e) => {
                              const wsId = e.target.value;
                              setForm((state) => ({ ...state, workspace: wsId }));
                              if (cabinetNameError) setCabinetNameError('');
                            }}
                            className="w-full h-11 rounded-lg border border-slate-300 px-3 text-sm text-slate-700 bg-white focus:ring-2 focus:ring-primary-500 focus:border-transparent outline-none"
                          >
                            <option value="" disabled>Select workspace</option>
                            {workspaces.map((workspace) => (
                              <option key={workspace.name} value={workspace.name}>{workspace.workspace_name || workspace.name}</option>
                            ))}
                          </select>
                        )}
                      </div>

                      <div>
                        <label className="block text-sm font-semibold text-slate-800 mb-2">Cabinet Name*</label>
                        <input
                          type="text"
                          value={form.cabinet_name}
                          onChange={(e) => {
                            setForm((state) => ({ ...state, cabinet_name: e.target.value }));
                            if (cabinetNameError) setCabinetNameError('');
                          }}
                          className={`w-full h-11 rounded-lg border px-3 text-sm text-slate-700 bg-white focus:ring-2 focus:border-transparent outline-none ${cabinetNameError
                            ? 'border-rose-400 focus:ring-rose-500/20'
                            : 'border-slate-300 focus:ring-primary-500'
                            }`}
                          placeholder="Enter cabinet name"
                        />
                        {cabinetNameError && (
                          <p className="mt-1.5 text-sm font-medium text-rose-600" role="alert">
                            {cabinetNameError}
                          </p>
                        )}
                      </div>

                      <div>
                        <label className="block text-sm font-semibold text-slate-800 mb-2">Description</label>
                        <textarea
                          rows={4}
                          value={form.description}
                          onChange={(e) => setForm((state) => ({ ...state, description: e.target.value }))}
                          className="w-full rounded-lg border border-slate-300 px-3 py-2.5 text-sm text-slate-700 bg-white focus:ring-2 focus:ring-primary-500 focus:border-transparent outline-none"
                          placeholder="Enter description"
                        />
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
                                  }`}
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
                            onChange={() => {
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
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                    <div className="space-y-5">
                      <div className="flex items-center justify-between p-3.5 rounded-lg bg-slate-50 border border-slate-200">
                        <div>
                          <label className="text-sm font-semibold text-slate-800 block">Retention Policy*</label>
                          <p className="text-xs text-slate-500">Enable automatic document retention rules</p>
                        </div>
                        <Toggle
                          checked={Number(form.retention_policy_enabled) === 1}
                          onChange={() => setForm((state) => ({ ...state, retention_policy_enabled: Number(state.retention_policy_enabled) ? 0 : 1 }))}
                        />
                      </div>

                      <div>
                        <label className="block text-sm font-semibold text-slate-800 mb-2">Retention Time Unit*</label>
                        <select
                          value={form.retention_time_unit}
                          onChange={(e) => setForm((state) => ({ ...state, retention_time_unit: e.target.value }))}
                          disabled={Number(form.retention_policy_enabled) === 0}
                          className="w-full h-11 rounded-lg border border-slate-300 px-3 text-sm text-slate-700 bg-white disabled:bg-slate-100"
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
                          disabled={Number(form.retention_policy_enabled) === 0}
                          className="w-full h-11 rounded-lg border border-slate-300 px-3 text-sm text-slate-700 disabled:bg-slate-100"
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
                          disabled={Number(form.retention_policy_enabled) === 0}
                          className="w-full h-11 rounded-lg border border-slate-300 px-3 text-sm text-slate-700 disabled:bg-slate-100"
                          placeholder="Enter number of days"
                        />
                      </div>

                      <div>
                        <label className="block text-sm font-semibold text-slate-800 mb-2">Expiry Based on*</label>
                        <select
                          value={form.expiry_based_on}
                          onChange={(e) => setForm((state) => ({ ...state, expiry_based_on: e.target.value }))}
                          disabled={Number(form.retention_policy_enabled) === 0}
                          className="w-full h-11 rounded-lg border border-slate-300 px-3 text-sm text-slate-700 bg-white disabled:bg-slate-100"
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
                          onChange={(e) => {
                            const selectedAgent = e.target.value;
                            setForm((state) => {
                              // Find matching schema based on agent name or document type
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
                          onChange={(e) => {
                            const selectedId = e.target.value;
                            const match = schemas.find(s => String(s.id) === String(selectedId));
                            setForm((state) => ({
                              ...state,
                              schema_id: selectedId,
                              document_type: match ? match.document_type : state.document_type
                            }));
                          }}
                          className="w-full h-11 rounded-lg border border-indigo-200 px-3 text-sm text-slate-700 bg-indigo-50/40 focus:ring-2 focus:ring-indigo-500 focus:border-transparent outline-none font-medium"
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

                    {Boolean(form.assigned_mailbox) && (
                      <MailFetchConfigCard
                        mailFetchConfig={form.mail_fetch_config}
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
                            onChange={() => setForm((state) => ({ ...state, versioning_enabled: Number(state.versioning_enabled) ? 0 : 1 }))}
                          />
                        </div>

                        <div>
                          <label className="block text-sm font-semibold text-slate-800 mb-2">Version Numbering Strategy</label>
                          <select
                            value={form.version_control}
                            onChange={(e) => setForm((state) => ({ ...state, version_control: e.target.value }))}
                            disabled={Number(form.versioning_enabled) === 0}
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
                            disabled={Number(form.versioning_enabled) === 0}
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
                                 onChange={() => {
                                   if (Number(form.encryption_enabled) === 0 && !orgEncryptionKey) {
                                     showPopup('Encryption Unavailable', 'Cannot enable encryption: No organisation key has been generated. Please contact your administrator.');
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
                                 No encryption key has been generated for this organisation. Encryption will not work until a key is generated in the <strong>Admin App &gt; Security</strong> tab.
                               </p>
                             </div>
                           </div>
                         )}
                       </div>
                     </div>
                 )}

                 {activeTab === 'tax_compliance' && (
                   <TaxComplianceSection
                     Toggle={Toggle}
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
                       <div className="p-5 rounded-2xl bg-white border border-slate-200 shadow-sm">
                         <div className="mb-6">
                           <h4 className="text-sm font-bold text-slate-800 mb-1">ERP Integration</h4>
                           <p className="text-xs text-slate-500">Configure which ERP system this cabinet will integrate with for posting extracted data.</p>
                         </div>
                         
                         <div>
                           <label className="block text-xs font-black uppercase tracking-wider text-slate-700 mb-2">ERP System</label>
                           <CustomDropdown
                             options={CREATE_ERP_SYSTEM_OPTIONS}
                             value={form.erp_system || ''}
                             onChange={(nextErp) => setForm((state) => switchErpSystem(state, nextErp))}
                             placeholder="Select ERP System (None)"
                             className="w-full lg:w-1/2"
                           />
                         </div>

                          {!!form.erp_system && (
                            <ErpMatchingSection
                              form={form}
                              setForm={setForm}
                              Toggle={Toggle}
                              currency={erpCurrency}
                              className="animate-fadeIn"
                            />
                          )}
                    </div>
                  </div>
                )}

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
                        <Toggle
                          checked={Number(form.enable_fraud_detection) === 1}
                          onChange={() => setForm((state) => ({
                            ...state,
                            enable_fraud_detection: Number(state.enable_fraud_detection) ? 0 : 1
                          }))}
                        />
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
                                if (!isEngineOn) return;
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
                                      <label className={"flex items-start gap-3 select-none flex-1 " + (!isEngineOn ? "cursor-not-allowed" : "cursor-pointer")}>
                                        <input
                                          type="checkbox"
                                          disabled={!isEngineOn}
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
                                      <label className={"flex items-start gap-3 select-none flex-1 " + (!isEngineOn ? "cursor-not-allowed" : "cursor-pointer")}>
                                        <input
                                          type="checkbox"
                                          disabled={!isEngineOn}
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
                                            disabled={!isEngineOn}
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
                                            disabled={!isEngineOn}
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
                                      <label className={"flex items-start gap-3 select-none flex-1 " + (!isEngineOn ? "cursor-not-allowed" : "cursor-pointer")}>
                                        <input
                                          type="checkbox"
                                          disabled={!isEngineOn}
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
                                      <label className={"flex items-start gap-3 select-none flex-1 " + (!isEngineOn ? "cursor-not-allowed" : "cursor-pointer")}>
                                        <input
                                          type="checkbox"
                                          disabled={!isEngineOn}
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
              </>
            )}
          </div>

        </div>
      </form>
      <ConfirmDialog
        open={popupNotice.open}
        title={popupNotice.title}
        message={popupNotice.message}
        confirmLabel="OK"
        hideCancel={true}
        onConfirm={() => setPopupNotice({ open: false, title: '', message: '' })}
        onCancel={() => setPopupNotice({ open: false, title: '', message: '' })}
      />
    </>
  );
}
