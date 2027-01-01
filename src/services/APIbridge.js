import { validateGstinChecksum, parseTcsGspResponse, normalizeRegistrationStatus, GST_STATE_MAP } from './gstValidationEngine';
import axios from 'axios';
import { setServerZatcaEnabled } from '../config/featureFlags';

const client = axios.create({
    baseURL: '/api',
    headers: { 'Content-Type': 'application/json' },
    withCredentials: true,
});

client.interceptors.request.use((config) => {
    try {
        const token = localStorage.getItem('client_token') || localStorage.getItem('admin_token');
        if (token && !config.headers.Authorization) {
            config.headers.Authorization = `Bearer ${token}`;
        }
    } catch {
        // ignore
    }
    return config;
});

const normalizeWorkspace = (w, clientEnvironment = '') => ({
    name: w.id,
    workspace_name: w.name,
    description: w.description || '',
    status: w.is_archived ? 'Archived' : 'Active',
    creation: w.created_at,
    owner: w.owner || w.created_by || '',
    storage_used: 0,
    client_environment: clientEnvironment
});

const DEFAULT_MAIL_FETCH_CONFIG = { only_after_connect: true, fetch_mode: 'last_1_month', from_date: null };

const parseMailFetchConfig = (raw) => {
    if (!raw) return { ...DEFAULT_MAIL_FETCH_CONFIG };
    if (typeof raw === 'string') {
        try {
            return JSON.parse(raw);
        } catch {
            return { ...DEFAULT_MAIL_FETCH_CONFIG };
        }
    }
    return raw;
};

const normalizeCabinet = (c) => ({
    id: c.id,
    name: c.id,
    cabinet_name: c.name || c.cabinet_name,
    description: c.description || '',
    workspace: c.workspace_id || c.workspace,
    workspace_id: c.workspace_id || c.workspace,
    workspace_name: c.workspace_name || '',
    file_count: c.document_count || c.file_count || 0,
    storage_used: Number(c.storage_used || 0),
    status: c.status === 'active' ? 'Active' : (c.status || 'Active'),
    versioning_enabled: c.versioning_enabled ? 1 : 0,
    encryption_enabled: c.encryption_enabled ? 1 : 0,
    retention_policy_enabled: c.retention_policy_enabled ? 1 : 0,
    retention_time_unit: c.retention_time_unit || 'Days',
    retention_time_period: Number(c.retention_time_period || 0),
    expiry_notification_period: Number(c.expiry_notification_period || 0),
    expiry_based_on: c.expiry_based_on || 'Modified Date',
    version_control: c.version_control || 'Based on numbering',
    max_versions: Number(c.max_versions ?? 10),
    ai_agent_id: c.ai_agent_id || c.ai_agent_service || '',
    ai_agent_service: c.ai_agent_id || c.ai_agent_service || '',
    assigned_mailbox: c.assigned_mailbox || '',
    allowed_document_types: c.allowed_document_types || null,
    creation: c.creation || c.created_at,
    owner: c.owner || c.created_by,
    page_count: Number(c.page_count || 0),
    erp_system: c.erp_system || '',
    erp_match_profiles: (() => {
        try {
            const parsed = typeof c.erp_match_profiles === 'string'
                ? JSON.parse(c.erp_match_profiles || '{}')
                : c.erp_match_profiles;
            return parsed && typeof parsed === 'object' && !Array.isArray(parsed) ? parsed : {};
        } catch {
            return {};
        }
    })(),
    enable_three_way_matching: c.enable_three_way_matching ? 1 : 0,
    three_way_match_config: typeof c.three_way_match_config === 'string' ? JSON.parse(c.three_way_match_config) : (c.three_way_match_config || { price_tolerance_pct: 0, amount_tolerance_pct: 0, quantity_tolerance_pct: 0 }),
    enable_two_way_matching: c.enable_two_way_matching ? 1 : 0,
    two_way_match_config: typeof c.two_way_match_config === 'string' ? JSON.parse(c.two_way_match_config) : (c.two_way_match_config || { price_tolerance_pct: 0, amount_tolerance_pct: 0, quantity_tolerance_pct: 0 }),
    enable_fraud_detection: c.enable_fraud_detection ? 1 : 0,
    fraud_detection_config: typeof c.fraud_detection_config === 'string' ? JSON.parse(c.fraud_detection_config) : (c.fraud_detection_config || { enabled_stages: [], duplicate_scope: 'cabinet', duplicate_threshold: 80, auto_run_on_extract: false }),
    mail_fetch_config: parseMailFetchConfig(c.mail_fetch_config),
    enable_gst_validation: (c.enable_gst_validation === true || c.enable_gst_validation === 1 || c.enable_gst_validation === '1') ? 1 : 0,
    enable_workflow: (c.enable_workflow === true || c.enable_workflow === 1 || c.enable_workflow === '1' || c.three_way_match_config?.enable_workflow === 1 || c.three_way_match_config?.enable_workflow === true || c.three_way_match_config?.enable_workflow === 'true') ? 1 : 0,
});

const normalizeDocument = (d) => {
    // Parse extraction_data to build ai_response_log (what the AI returned)
    let ai_response_log = d.ai_response_log || '';
    if (!ai_response_log && d.extraction_data) {
        try {
            const ed = typeof d.extraction_data === 'string' ? JSON.parse(d.extraction_data) : d.extraction_data;
            if (ed && typeof ed === 'object' && ed.text) {
                try {
                    let rawText = ed.text;
                    if (rawText.includes('```json')) {
                        rawText = rawText.replace(/```json/g, '').replace(/```/g, '').trim();
                    } else if (rawText.includes('```')) {
                        rawText = rawText.replace(/```/g, '').trim();
                    }
                    const parsedText = normalizePoExtraction(JSON.parse(rawText));
                    ai_response_log = JSON.stringify(parsedText, null, 2);
                } catch (innerErr) {
                    ai_response_log = ed.text;
                }
            } else {
                ai_response_log = JSON.stringify(normalizePoExtraction(ed), null, 2);
            }
        } catch (e) {
            ai_response_log = String(d.extraction_data || '');
        }
    }
    return {
        name: d.id,
        document_name: d.document_name,
        cabinet: d.cabinet_id,
        workspace: d.workspace_id || '',
        file_path: d.file_path,
        file: d.file_path || '',
        ai_status: d.ai_status ? (d.ai_status.charAt(0).toUpperCase() + d.ai_status.slice(1)) : 'Pending',
        workflow_status: d.workflow_status || 'New',
        confidence: d.confidence || 0,
        creation: d.created_at,
        status: d.is_trashed ? 'Archived' : 'Active',
        extraction_data: d.extraction_data || '{}',
        tags: Array.isArray(d.tags) ? d.tags.join(', ') : (d.tags || ''),
        file_size_mb: d.file_size_mb || 0,
        page_count: Number(d.page_count || 0),
        owner: d.owner || '',
        modified_by: d.modified_by || '',
        current_version: d.current_version || 1,
        ai_response_log,
        email_subject: d.email_subject || '',
        email_body: d.email_body || '',
        updated_at: d.updated_at || null,
        trashed_at: d.trashed_at || null,
        document_source: d.document_source || 'Manual Upload',
        matching_status: d.matching_status || 'Not Initiated',
        matching_data: typeof d.matching_data === 'string' ? JSON.parse(d.matching_data) : (d.matching_data || null),
        two_way_matching_status: d.two_way_matching_status || (typeof d.two_way_matching_data === 'object' ? d.two_way_matching_data?.matching_status : null) || 'Not Initiated',
        two_way_matching_data: typeof d.two_way_matching_data === 'string' ? JSON.parse(d.two_way_matching_data) : (d.two_way_matching_data || null),
        two_way_posted_at: d.two_way_posted_at || null,
        two_way_erp_doc_entry: d.two_way_erp_doc_entry || null,
        fraud_status: d.fraud_status || 'Not Run',
        fraud_data: typeof d.fraud_data === 'string' ? JSON.parse(d.fraud_data) : (d.fraud_data || null),
        enable_two_way_matching: d.enable_two_way_matching ? 1 : 0,
        enable_three_way_matching: d.enable_three_way_matching ? 1 : 0,
    };
};

const toNumber = (value) => {
    if (value === null || value === undefined || value === '') return null;
    const num = Number(String(value).replace(/,/g, ''));
    return Number.isFinite(num) ? num : null;
};

const normalizePoLineItem = (item) => {
    return item;
};

const normalizeInvoiceExtraction = (value) => {
    if (!value || typeof value !== 'object' || Array.isArray(value)) return value;

    const next = { ...value };

    // Standardize top-level AP Invoice fields
    const resolvedInvoiceNo = next.invoice_number || next.invoiceNo || next.invoiceNumber || next.invoice_no || next.invoiceno || next.invoice_id || next.header?.invoice_number || next.header?.invoice_no;
    if (resolvedInvoiceNo && !next.invoice_number) next.invoice_number = resolvedInvoiceNo;
    if (next.invoiceDate && !next.invoice_date) next.invoice_date = next.invoiceDate;
    if (next.purchaseOrder && !next.po_number) next.po_number = next.purchaseOrder;
    if (next.grnNumber && !next.grn_number) next.grn_number = next.grnNumber;
    if (next.dueDate && !next.due_date) next.due_date = next.dueDate;
    if (next.totalAmount && !next.total_amount) next.total_amount = next.totalAmount;
    if (next.subTotal && !next.subtotal) next.subtotal = next.subTotal;
    if (next.totalTax && !next.tax_amount) next.tax_amount = next.totalTax;
    if (next.taxType && !next.tax_type) next.tax_type = next.taxType;

    // Vendor details standardization
    if (next.vendorDetails && typeof next.vendorDetails === 'object') {
        if (next.vendorDetails.name && !next.vendor_name) next.vendor_name = next.vendorDetails.name;
        if (next.vendorDetails.taxId && !next.vendor_gstin) next.vendor_gstin = next.vendorDetails.taxId;
        if (next.vendorDetails.address && !next.vendor_address) next.vendor_address = next.vendorDetails.address;
    }

    // Customer details standardization
    if (next.customerDetails && typeof next.customerDetails === 'object') {
        if (next.customerDetails.name && !next.customer_name) next.customer_name = next.customerDetails.name;
        if (next.customerDetails.taxId && !next.customer_gstin) next.customer_gstin = next.customerDetails.taxId;
        if (next.customerDetails.address && !next.billing_address) next.billing_address = next.customerDetails.address;
    }

    // Bank details standardization
    if (next.bankDetails && typeof next.bankDetails === 'object') {
        if (next.bankDetails.name && !next.bank_name) next.bank_name = next.bankDetails.name;
        if (next.bankDetails.accountNumber && !next.bank_account_number) next.bank_account_number = next.bankDetails.accountNumber;
        if (next.bankDetails.ifsc && !next.ifsc_code) next.ifsc_code = next.bankDetails.ifsc;
    }

    // Line items standardization (support lineItems alongside line_items and items)
    const rawItems = Array.isArray(next.lineItems) ? next.lineItems : (Array.isArray(next.line_items) ? next.line_items : (Array.isArray(next.items) ? next.items : null));
    if (rawItems) {
        const pickFirstNonZero = (...vals) => {
            for (const v of vals) {
                if (v !== undefined && v !== null && v !== '' && Number(v) !== 0 && !isNaN(Number(v))) return v;
            }
            for (const v of vals) {
                if (v !== undefined && v !== null && v !== '') return v;
            }
            return '';
        };

        const normalized = rawItems.map(item => {
            if (!item || typeof item !== 'object') return item;
            const q = pickFirstNonZero(item.invoiceQuantity, item.quantity, item.qty, item.grnQuantity);
            const p = pickFirstNonZero(item.unitPrice, item.unit_price, item.price, item.rate);
            const a = pickFirstNonZero(item.amount, item.line_total, item.lineTotal, item.total);
            const ic = item.itemCode || item.item_code || item.item_number || item.hsn || item.sac || item.productCode || '';
            const pc = item.productCode || item.product_code || item.itemCode || item.item_code || '';
            const u = item.uom || item.unit || '';
            const desc = item.description || item.desc || item.item_description || '';

            return {
                ...item,
                description: desc,
                itemCode: ic,
                item_code: ic,
                item_number: ic,
                productCode: pc,
                invoiceQuantity: q,
                quantity: q,
                qty: q,
                uom: u,
                unit: u,
                unitPrice: p,
                unit_price: p,
                price: p,
                rate: p,
                amount: a,
                line_total: a,
                tax_percentage: item.tax_percentage ?? item.sgstRate ?? item.cgstRate ?? '',
            };
        });
        next.line_items = normalized;
        next.lineItems = normalized;
    }

    return next;
};

const normalizePoExtraction = (value) => {
    if (!value || typeof value !== 'object') return value;
    if (Array.isArray(value)) return value.map(normalizePoExtraction);

    const next = normalizeInvoiceExtraction(value);
    if (Array.isArray(next.line_items)) {
        next.line_items = next.line_items.map(normalizePoLineItem);
    }
    if (Array.isArray(next.items)) {
        next.items = next.items.map(normalizePoLineItem);
    }
    if (Array.isArray(next.lineItems)) {
        next.lineItems = next.lineItems.map(normalizePoLineItem);
    }
    return next;
};

const buildOrganisationProfile = (user = {}) => {
    const name = user.org_display_name || user.org_name || 'Client Portal';
    return {
        name,
        display_name: name,
        client_environment: name,
        org_id: user.orgId || user.org_id || '',
        db_name: user.org_db || '',
        branding_logo: user.org_logo || '',
        logo: user.org_logo || '',
        timezone: user.org_timezone || 'UTC',
    };
};

const METHOD_ALIASES = {
    'kodivian_scanify.services.documents.save_extraction_fields': 'documents.saveExtractionFields',
    'kodivian_scanify.services.dashboard.bulk_download_cabinet': 'dashboard.bulkDownloadCabinet',
    'kodivian_scanify.services.org_service.get_enabled_integrations': 'org.getEnabledIntegrations',
    'kodivian_scanify.services.agentic_ai.get_chatbot_services': 'agent.getChatbotServices',
    'kodivian_scanify.services.agentic_ai.get_chat_history': 'agent.getChatHistory',
    'kodivian_scanify.services.agentic_ai.delete_chat_history': 'agent.deleteChatHistory',
    'kodivian_scanify.services.agentic_ai.chat_with_agent': 'agent.chatWithAgent',
    'kodivian_scanify.services.dashboard.get_dashboard_stats': 'dashboard.getDashboardStats',
    'kodivian_scanify.services.dashboard.global_search': 'dashboard.globalSearch',
    'kodivian_scanify.services.dashboard.get_hierarchy_metrics': 'dashboard.getHierarchyMetrics',
    'kodivian_scanify.services.dashboard.get_document_type_metrics': 'dashboard.getDocumentTypeMetrics',
    'kodivian_scanify.services.dashboard.delete_doc_cascade': 'dashboard.deleteCascade',
    'kodivian_scanify.services.documents.get_document_versions': 'documents.getDocumentVersions',
    'kodivian_scanify.services.documents.get_extraction_data': 'documents.getExtractionData',
    'kodivian_scanify.services.agentic_ai.create_document_safe': 'agent.createDocumentSafe',
    'kodivian_scanify.services.dashboard.move_document_to_trash': 'dashboard.moveDocumentToTrash',
    'kodivian_scanify.services.dashboard.get_trashed_documents': 'dashboard.getTrashedDocuments',
    'kodivian_scanify.services.dashboard.restore_document_from_trash': 'dashboard.restoreDocumentFromTrash',
    'kodivian_scanify.services.dashboard.delete_document_permanently': 'dashboard.deleteDocumentPermanently',
    'kodivian_scanify.services.dashboard.delete_all_trash': 'dashboard.deleteAllTrash',
    'kodivian_scanify.services.dashboard.restore_all_trash': 'dashboard.restoreAllTrash',
    'kodivian_scanify.services.dashboard.bulk_restore_trash': 'dashboard.bulkRestoreTrash',
    'kodivian_scanify.services.dashboard.bulk_delete_trash': 'dashboard.bulkDeleteTrash',
    'kodivian_scanify.services.agentic_ai.trigger_manual_extraction': 'agent.triggerManualExtraction',
    'kodivian_scanify.services.documents.update_tags': 'documents.updateTags',
    'kodivian_scanify.services.tags.list_tags': 'tags.list',
    'kodivian_scanify.services.tags.create_tag': 'tags.create',
    'kodivian_scanify.services.tags.delete_tag': 'tags.delete',
};

const APIbridge = {
    client,
    async getLoggedUser() {
        try {
            const res = await this.client.get('/auth/me');
            if (res.data) {
                const u = res.data;
                const enableZatca = Boolean(u.enable_zatca);
                setServerZatcaEnabled(enableZatca);
                return {
                    id: u.id,
                    name: u.email,
                    email: u.email,
                    first_name: u.first_name || '',
                    last_name: u.last_name || '',
                    full_name: (u.first_name || u.last_name) ? `${u.first_name || ''} ${u.last_name || ''}`.trim() : u.username,
                    username: u.username,
                    emp_id: u.emp_id || '',
                    employee_id: u.emp_id || '',
                    department: u.department || '',
                    phone: u.phone || '',
                    address: u.address || '',
                    user_image: u.user_image || null,
                    banner_image: u.banner_image || null,
                    signature: u.signature || null,
                    timezone: u.user_timezone || u.timezone || u.org_timezone || 'Asia/Kolkata',
                    orgId: u.org_id,
                    role: u.role,
                    org_name: u.org_name,
                    org_display_name: u.org_display_name,
                    org_context_path: u.org_context_path,
                    org_db: u.org_db,
                    org_logo: u.org_logo,
                    org_timezone: u.org_timezone,
                    last_login_at: u.last_login_at,
                    enable_zatca: enableZatca,
                    admin_console_enabled: u.admin_console_enabled !== false
                };
            }
            setServerZatcaEnabled(false);
        } catch (e) {
            setServerZatcaEnabled(false);
            console.error('Failed to get logged user', e);
        }
        return null;
    },
    async updateProfile(data) {
        try {
            const res = await this.client.put('/auth/profile', data);
            return res.data;
        } catch (e) {
            console.error('Failed to update profile', e);
            throw e;
        }
    },
    async getUserDetails(username) {
        return { name: username, full_name: "Admin User" };
    },
    async login(email, password) {
        try {
            const res = await this.client.post('/auth/login', { email, password });
            return { message: 'Logged In', ...res.data };
        } catch (e) {
            console.error('Login failed', e);
            throw e;
        }
    },
    async getCurrentOrganisation() {
        try {
            const user = await this.getLoggedUser();
            return buildOrganisationProfile(user || {});
        } catch (e) {
            console.warn('Failed to resolve current organisation', e);
            return buildOrganisationProfile({});
        }
    },
    async logout() {
        setServerZatcaEnabled(false);
        this._gstVisibilityCache = null;
        try {
            await this.client.post('/auth/logout');
            return true;
        } catch (e) {
            console.error('Logout failed', e);
            return false;
        }
    },
    async changePassword(currentPassword, newPassword) {
        try {
            const res = await this.client.post('/auth/change-password', {
                current_password: currentPassword,
                new_password: newPassword
            });
            return res.data;
        } catch (e) {
            const msg = e.response?.data?.message || e.message || 'Failed to change password';
            throw new Error(msg);
        }
    },

    async getList(doctype, params = {}) {
        try {
            if (doctype === 'Scanify Workspace') {
                const res = await this.client.get('/workspaces');
                const org = await this.getCurrentOrganisation();
                return (res.data || []).map((workspace) => normalizeWorkspace(workspace, org.name));
            }
            if (doctype === 'Scanify Cabinet') {
                const res = await this.client.get('/cabinets', {
                    params: params?.includeAll ? { include_all: 'true' } : undefined,
                });
                let list = (res.data || []).map(normalizeCabinet);
                if (params?.filters?.status) {
                    list = list.filter(c => String(c.status || '').toLowerCase() === String(params.filters.status).toLowerCase());
                }
                if (params?.filters?.workspace) {
                    list = list.filter(c => String(c.workspace) === String(params.filters.workspace));
                }
                if (params?.filters?.assigned_mailbox) {
                    list = list.filter(c => String(c.assigned_mailbox || '').toLowerCase() === String(params.filters.assigned_mailbox).toLowerCase());
                }
                return list;
            }
            if (doctype === 'Scanify Document') {
                if (params?.filters?.cabinet) {
                    const res = await this.client.get(`/cabinets/${params.filters.cabinet}/documents`);
                    return (res.data || []).map(normalizeDocument);
                }
                return []; 
            }
            if (doctype === 'AI Agent Service') {
                const res = await this.client.get('/org/ai-services');
                return (res.data?.services || []).map(s => ({
                    name: String(s.id),
                    service_name: s.service_name || s.service_type
                }));
            }
            if (doctype === 'Org User Access') {
                const org = await this.getCurrentOrganisation();
                return [{ name: org.name, client_environment: org.name, org_display_name: org.display_name }];
            }
            return [];
        } catch (err) {
            console.error(`Adapter getList Error [${doctype}]:`, err);
            return [];
        }
    },

    async getDoc(doctype, name) {
        try {
            if (doctype === 'Client Environment') {
                const [user, res] = await Promise.all([
                    this.getLoggedUser(),
                    this.client.get('/org/encryption-status')
                ]);
                const org = buildOrganisationProfile(user || {});
                return {
                    name: org.name,
                    display_name: org.display_name,
                    branding_logo: org.branding_logo,
                    logo: org.logo,
                    timezone: org.timezone,
                    encryption_key: res.data?.has_key ? 'configured' : ''
                };
            }
            if (doctype === 'Scanify Workspace') {
                const res = await this.client.get(`/workspaces/${name}`);
                return normalizeWorkspace(res.data);
            }
            if (doctype === 'Scanify Cabinet') {
                const res = await this.client.get(`/cabinets/${name}`);
                return normalizeCabinet(res.data);
            }
            if (doctype === 'Scanify Document') {
                const res = await this.client.get(`/documents/${name}`);
                const doc = normalizeDocument(res.data);
                return doc;
            }
        } catch(err) {
            console.error(`Adapter getDoc Error [${doctype}]:`, err);
        }
        return { name };
    },

    async createDoc(doctype, data) {
        if (doctype === 'Scanify Workspace') {
            const res = await this.client.post('/workspaces', { name: data.workspace_name, description: data.description });
            return normalizeWorkspace(res.data);
        }
        if (doctype === 'Scanify Cabinet') {
            const res = await this.client.post('/cabinets', { 
                name: data.cabinet_name, 
                description: data.description, 
                workspace_id: data.workspace,
                ai_agent_id: data.ai_agent_service,
                assigned_mailbox: data.assigned_mailbox || '',
                retention_policy_enabled: !!(data.retention_policy_enabled || data.retention_policy),
                retention_time_unit: data.retention_time_unit || 'Days',
                retention_time_period: Number(data.retention_time_period || 0),
                expiry_notification_period: Number(data.expiry_notification_period || 0),
                expiry_based_on: data.expiry_based_on || 'Modified Date',
                version_control: data.version_control || 'Based on numbering',
                versioning_enabled: !!data.versioning_enabled,
                encryption_enabled: !!data.encryption_enabled,
                allowed_document_types: data.allowed_document_types || null,
                erp_system: data.erp_system || '',
                erp_match_profiles: data.erp_match_profiles || {},
                enable_three_way_matching: !!(data.enable_three_way_matching),
                three_way_match_config: data.three_way_match_config || { price_tolerance_pct: 0, amount_tolerance_pct: 0, quantity_tolerance_pct: 0 },
                enable_two_way_matching: !!(data.enable_two_way_matching),
                two_way_match_config: data.two_way_match_config || { price_tolerance_pct: 0, amount_tolerance_pct: 0, quantity_tolerance_pct: 0 },
                enable_fraud_detection: !!(data.enable_fraud_detection),
                fraud_detection_config: data.fraud_detection_config || { enabled_stages: [], duplicate_scope: 'cabinet', duplicate_threshold: 80, auto_run_on_extract: false },
                mail_fetch_config: data.mail_fetch_config || { only_after_connect: true, fetch_mode: 'last_1_month', from_date: null },
                ...(data.enable_workflow !== undefined ? { enable_workflow: !!(Number(data.enable_workflow) || data.enable_workflow === true) } : {}),
            });
            return normalizeCabinet(res.data);
        }
        return data;
    },

    async updateDoc(doctype, name, data) {
        if (doctype === 'Scanify Workspace') {
            const res = await this.client.put(`/workspaces/${name}`, { name: data.workspace_name, description: data.description });
            return normalizeWorkspace(res.data);
        }
        if (doctype === 'Scanify Cabinet') {
            const payload = {};
            if (data.cabinet_name !== undefined) payload.name = data.cabinet_name;
            if (data.name !== undefined && payload.name === undefined) payload.name = data.name;
            if (data.description !== undefined) payload.description = data.description;
            if (data.ai_agent_service !== undefined) payload.ai_agent_id = data.ai_agent_service;
            else if (data.ai_agent_id !== undefined) payload.ai_agent_id = data.ai_agent_id;
            if (data.assigned_mailbox !== undefined) payload.assigned_mailbox = data.assigned_mailbox || '';
            if (data.retention_policy_enabled !== undefined) payload.retention_policy_enabled = !!data.retention_policy_enabled;
            if (data.retention_time_unit !== undefined) payload.retention_time_unit = data.retention_time_unit || 'Days';
            if (data.retention_time_period !== undefined) payload.retention_time_period = Number(data.retention_time_period || 0);
            if (data.expiry_notification_period !== undefined) payload.expiry_notification_period = Number(data.expiry_notification_period || 0);
            if (data.expiry_based_on !== undefined) payload.expiry_based_on = data.expiry_based_on || 'Modified Date';
            if (data.version_control !== undefined) payload.version_control = data.version_control || 'Based on numbering';
            if (data.max_versions !== undefined) payload.max_versions = Number(data.max_versions ?? 10);
            if (data.versioning_enabled !== undefined) payload.versioning_enabled = !!data.versioning_enabled;
            if (data.encryption_enabled !== undefined) payload.encryption_enabled = !!data.encryption_enabled;
            if (data.allowed_document_types !== undefined) payload.allowed_document_types = data.allowed_document_types || null;
            if (data.erp_system !== undefined) payload.erp_system = data.erp_system || '';
            if (data.erp_match_profiles !== undefined) payload.erp_match_profiles = data.erp_match_profiles || {};
            if (data.enable_three_way_matching !== undefined) payload.enable_three_way_matching = !!(data.enable_three_way_matching);
            if (data.three_way_match_config !== undefined) payload.three_way_match_config = data.three_way_match_config || { price_tolerance_pct: 0, amount_tolerance_pct: 0, quantity_tolerance_pct: 0 };
            if (data.enable_two_way_matching !== undefined) payload.enable_two_way_matching = !!(data.enable_two_way_matching);
            if (data.two_way_match_config !== undefined) payload.two_way_match_config = data.two_way_match_config || { price_tolerance_pct: 0, amount_tolerance_pct: 0, quantity_tolerance_pct: 0 };
            if (data.enable_fraud_detection !== undefined) payload.enable_fraud_detection = !!(data.enable_fraud_detection);
            if (data.fraud_detection_config !== undefined) payload.fraud_detection_config = data.fraud_detection_config || { enabled_stages: [], duplicate_scope: 'cabinet', duplicate_threshold: 80, auto_run_on_extract: false };
            if (data.mail_fetch_config !== undefined) payload.mail_fetch_config = data.mail_fetch_config || { only_after_connect: true, fetch_mode: 'last_1_month', from_date: null };
            if (data.enable_gst_validation !== undefined) payload.enable_gst_validation = !!(Number(data.enable_gst_validation) || data.enable_gst_validation === true);
            if (data.enable_workflow !== undefined) payload.enable_workflow = !!(Number(data.enable_workflow) || data.enable_workflow === true);

            const res = await this.client.put(`/cabinets/${name}`, payload);
            return normalizeCabinet(res.data);
        }
        if (doctype === 'Scanify Document') {
            // For workflow updates, tags, etc. Ignore for now in dummy adapter if endpoint doesn't exist
            return { name };
        }
        return data;
    },

    async deleteDoc(doctype, name) {
        if (doctype === 'Scanify Workspace') {
            await this.client.delete(`/workspaces/${name}`);
        }
        if (doctype === 'Scanify Cabinet') {
            await this.client.delete(`/cabinets/${name}`);
        }
        if (doctype === 'Scanify Document') {
            await this.client.delete(`/documents/${name}`);
        }
        return { name };
    },

    async logDocumentAnnotation(documentId, data) {
        try {
            const res = await this.client.post(`/documents/${documentId}/log-annotation`, data);
            return res.data;
        } catch (e) {
            console.error('Failed to log document annotation', e);
            return null;
        }
    },

    async updateDocumentComment(documentId, commentId, data) {
        try {
            const res = await this.client.put(`/documents/${documentId}/comments/${commentId}`, data);
            return res.data;
        } catch (e) {
            console.error('Failed to update document comment', e);
            return null;
        }
    },

    async deleteDocumentComment(documentId, commentId) {
        try {
            const res = await this.client.delete(`/documents/${documentId}/comments/${commentId}`);
            return res.data;
        } catch (e) {
            console.error('Failed to delete document comment', e);
            return null;
        }
    },

    async getDocumentEditHistory(documentId) {
        try {
            const res = await this.client.get(`/documents/${documentId}/history`);
            return res.data || [];
        } catch (e) {
            console.error('Failed to get document history', e);
            return [];
        }
    },

    async getDocumentAiLog(documentId, refresh = false) {
        try {
            const query = refresh ? '?refresh=true' : '';
            const res = await this.client.get(`/documents/${documentId}/ai-log${query}`);
            return res.data || null;
        } catch (e) {
            console.error('Failed to get document AI log', e);
            return null;
        }
    },

    async getAuditRecord(auditId) {
        try {
            const res = await this.client.get(`/documents/history/single/${auditId}`);
            return res.data || [];
        } catch (e) {
            console.error('Failed to get audit record', e);
            return [];
        }
    },

    async callMethod(method, args = {}) {
        const normalizedMethod = METHOD_ALIASES[method] || method;
        console.log('Intercepted RPC Call:', normalizedMethod, args);
        if (normalizedMethod === 'documents.saveExtractionFields') {
            try {
                await this.client.post(`/documents/${args.result_name}/fields`, args.fields_json ? JSON.parse(args.fields_json) : args);
                return { status: 'success' };
            } catch (e) {
                console.error('Failed to save extraction fields', e);
                throw e;
            }
        }
        if (normalizedMethod === 'dashboard.bulkDownloadCabinet') {
            return { file_url: `/api/cabinets/${args.cabinet}/download` };
        }
        if (normalizedMethod === 'org.getEnabledIntegrations') {
            try {
                const res = await this.client.get('/org/integrations');
                const list = res.data || [];
                const active = list.filter(i => i.is_enabled).map(i => i.integration_key.toUpperCase());
                // Merge database enabled integrations with defaults to ensure config screens are accessible
                return Array.from(new Set([...active, 'OUTLOOK', 'ORACLE', 'SAP']));
            } catch (err) {
                console.error("Failed to get integrations", err);
                return ['OUTLOOK', 'ORACLE', 'SAP'];
            }
        }
        if (normalizedMethod === 'agent.getChatbotServices') {
            try {
                // Try to fetch real chatbot-enabled services from the agentic AI admin config
                const res = await this.client.get('/org/chatbot-services').catch(() => null);
                const services = res?.data;
                if (Array.isArray(services) && services.length > 0) {
                    return { data: services };
                }
            } catch (e) {
                console.warn('Chatbot services endpoint not available', e);
            }
            return { data: [] };
        }
        if (normalizedMethod === 'agent.getChatHistory') {
            try {
                const res = await this.client.get(`/org/chat/history/${args.agent_id}`);
                return res.data || { data: [] };
            } catch (e) {
                console.error('Failed to get chat history', e);
                return { data: [] };
            }
        }
        if (normalizedMethod === 'agent.deleteChatHistory') {
            try {
                const url = args.session_id 
                    ? `/org/chat/history/${args.agent_id}?session_id=${encodeURIComponent(args.session_id)}`
                    : `/org/chat/history/${args.agent_id}`;
                const res = await this.client.delete(url);
                return { ok: true, success: true, ...res.data };
            } catch (e) {
                console.error('Failed to delete chat history', e);
                throw e;
            }
        }
        if (normalizedMethod === 'agent.chatWithAgent') {
            try {
                const res = await this.client.post('/org/chat/prediction', {
                    agent_id: args.agent_id,
                    message: args.message,
                    session_id: args.session_id
                });
                return res.data;
            } catch (e) {
                console.error('Failed to chat with agent', e);
                throw e;
            }
        }
        if (normalizedMethod === 'agent.translateText' || normalizedMethod === 'chat.translate') {
            try {
                const res = await this.client.post('/org/chat/translate', {
                    text: args.text,
                    sourceLang: args.sourceLang || 'auto',
                    targetLang: args.targetLang || 'en'
                });
                return res.data;
            } catch (e) {
                console.error('Failed to translate text via backend API:', e);
                return { translatedText: args.text, originalText: args.text, success: false };
            }
        }
        if (normalizedMethod === 'dashboard.getDashboardStats') {
            try {
                const workspaces = await this.getList('Scanify Workspace');
                const cabinets = await this.getList('Scanify Cabinet');
                return {
                    total_workspaces: workspaces.length,
                    total_cabinets: cabinets.length,
                    total_docs: 0,
                    total_trashed_docs: 0,
                    total_emails: 0,
                    total_attachments: 0,
                    attachments_today: 0,
                    pending_sync: 0,
                    status_breakdown: [],
                    latest_docs: []
                };
            } catch {
                return { total_workspaces: 0, total_cabinets: 0, total_docs: 0 };
            }
        }
        if (normalizedMethod === 'dashboard.globalSearch') {
            const queryLower = (args.query || '').toLowerCase();
            const results = [];
            const workspaceMap = {};
            
            // 1. Search workspaces
            try {
                const workspaces = await this.getList('Scanify Workspace');
                workspaces.forEach(ws => {
                    if (ws.name !== undefined && ws.name !== null) {
                        workspaceMap[String(ws.name)] = ws.workspace_name || ws.name;
                    }
                    if (ws.workspace_name.toLowerCase().includes(queryLower) || ws.description.toLowerCase().includes(queryLower)) {
                        results.push({
                            title: ws.workspace_name,
                            type: 'Workspace',
                            subtitle: ws.description || 'Workspace',
                            link: `#/workspaces/${ws.name}`
                        });
                    }
                });
            } catch (e) {
                console.warn('Search workspaces failed', e);
            }

            // 2. Search cabinets
            try {
                const cabinets = await this.getList('Scanify Cabinet');
                cabinets.forEach(cab => {
                    if (cab.cabinet_name.toLowerCase().includes(queryLower) || cab.description.toLowerCase().includes(queryLower)) {
                        results.push({
                            title: cab.cabinet_name,
                            type: 'Cabinet',
                            subtitle: `Cabinet in Workspace: ${cab.workspace_name || workspaceMap[String(cab.workspace)] || workspaceMap[String(cab.workspace_id)] || cab.workspace}`,
                            link: `#/documents?cabinet=${cab.name}`
                        });
                    }
                });
            } catch (e) {
                console.warn('Search cabinets failed', e);
            }

            // 3. Search real documents by querying all cabinets
            try {
                const cabinets = await this.getList('Scanify Cabinet');
                for (const cab of cabinets) {
                    const docs = await this.getList('Scanify Document', { filters: { cabinet: cab.name } });
                    docs.forEach(d => {
                        if ((d.document_name || '').toLowerCase().includes(queryLower)) {
                            results.push({
                                title: d.document_name,
                                type: 'Document',
                                subtitle: `Cabinet: ${cab.cabinet_name}`,
                                link: `#/documents/${d.name}`
                            });
                        }
                    });
                }
            } catch (e) {
                console.warn('Search documents failed', e);
            }

            return results;
        }
        if (normalizedMethod === 'dashboard.getHierarchyMetrics') {
            try {
                const res = await this.client.get('/org/hierarchy-metrics');
                return res.data || { workspaces: [], cabinets: [] };
            } catch (err) {
                console.error('Failed to get hierarchy metrics', err);
                return { workspaces: [], cabinets: [] };
            }
        }
        if (normalizedMethod === 'dashboard.getDocumentTypeMetrics') return { distribution: [] };
        if (normalizedMethod === 'dashboard.getCabinetDeleteSummary') {
            const res = await this.client.get(`/cabinets/${args.name}/delete-summary`);
            return res.data;
        }
        if (normalizedMethod === 'dashboard.deleteCascade') {
            if (args.doctype === 'Scanify Cabinet') {
                const res = await this.client.delete(`/cabinets/${args.name}`);
                return res.data;
            }
            if (args.doctype === 'Scanify Workspace') await this.client.delete(`/workspaces/${args.name}`);
            return true;
        }
        if (normalizedMethod === 'documents.getDocumentVersions') {
            try {
                const res = await this.client.get(`/documents/${args.document_id}/versions`);
                return res.data || [];
            } catch (err) {
                console.error('Failed to get versions', err);
                return [];
            }
        }
        if (normalizedMethod === 'documents.getExtractionData') {
            try {
                const res = await this.client.get(`/documents/${args.document_id}`);
                const doc = res.data || {};
                const rawData = doc.extraction_data;
                if (!rawData) return { source: 'none', fields: [], confidence: null };
                
                let parsed = typeof rawData === 'string' ? JSON.parse(rawData) : rawData;
                
                // If the data comes from the new agent API, it's wrapped in a 'text' property containing stringified JSON
                if (parsed && typeof parsed === 'object' && typeof parsed.text === 'string') {
                    try {
                        let rawText = parsed.text;
                        if (rawText.includes('```json')) {
                            rawText = rawText.replace(/```json/g, '').replace(/```/g, '').trim();
                        } else if (rawText.includes('```')) {
                            rawText = rawText.replace(/```/g, '').trim();
                        }
                        const textObj = JSON.parse(rawText);
                        // Merge the parsed text object, but we only really care about scanify_document
                        parsed = textObj;
                    } catch (e) {
                        console.warn('Could not parse text field in extraction_data');
                    }
                }
                
                // Handle nested agent wrapper: {scanify_document: {extracted_json: '...'}, status: '...'}
                if (parsed && typeof parsed === 'object' && 'scanify_document' in parsed) {
                    const inner = parsed.scanify_document;
                    if (inner && inner.extracted_json) {
                        try { parsed = typeof inner.extracted_json === 'string' ? JSON.parse(inner.extracted_json) : inner.extracted_json; } catch(e) {}
                    }
                }
                
                // Handle {documents: [...]} wrapper
                let docObj = {};
                if (parsed && typeof parsed === 'object') {
                    if (Array.isArray(parsed.documents) && parsed.documents.length > 0) {
                        docObj = parsed.documents[0];
                    } else if (Array.isArray(parsed) && parsed.length > 0) {
                        docObj = parsed[0];
                    } else {
                        docObj = parsed;
                    }
                }

                docObj = normalizePoExtraction(docObj);
                
                // Flatten and build fields list
                const SKIP_KEYS = new Set(['document_type', 'confidence_score', 'confidence_reason']);
                const flatten = (obj, prefix = '') => {
                    const result = [];
                    for (const [k, v] of Object.entries(obj)) {
                        const key = prefix ? `${prefix}.${k}` : k;
                        if (v !== null && typeof v === 'object' && !Array.isArray(v)) {
                            // Keep object wrapper keys to prevent collisions between different sections
                            result.push(...flatten(v, key));
                        } else if (Array.isArray(v)) {
                            if (v.length > 0 && typeof v[0] === 'object') {
                                v.forEach((item, idx) => result.push(...flatten(item, `${key}.${idx}`)));
                            } else {
                                result.push({ key: key, value: v.filter(Boolean).join(', ') });
                            }
                        } else {
                            result.push({ key: key, value: v === null || v === undefined ? '' : String(v) });
                        }
                    }
                    return result;
                };
                
                const flatFields = typeof docObj === 'object' && docObj !== null ? flatten(docObj) : [];
                
                const fields = flatFields
                    .filter(f => !SKIP_KEYS.has(f.key))
                    .map(f => ({
                        key: f.key,
                        label: f.key.split('.').pop().replace(/_/g, ' ').replace(/\b\w/g, c => c.toUpperCase()),
                        value: f.value,
                        meta_name: null,
                        is_verified: 0
                    }));
                
                const confidence = docObj.confidence_score || doc.confidence || null;
                const confidenceReason = docObj.confidence_reason || parsed?.confidence_reason || parsed?.scanify_document?.confidence_reason || null;
                const docType = docObj.document_type || '';
                
                return {
                    source: 'extraction_result',
                    result_name: doc.id,
                    fields,
                    confidence,
                    confidence_reason: confidenceReason,
                    document_type: docType,
                    document: docObj,
                    raw: parsed,
                };
            } catch (e) {
                console.error('get_extraction_data error:', e);
                return { source: 'none', fields: [], confidence: null };
            }
        }

        // --- Document lifecycle / trash operations ---
        if (normalizedMethod === 'agent.createDocumentSafe') {
            // After uploadFile gives us a real document ID, create the doc record.
            // The document is already created by the upload endpoint; this is a no-op.
            return { status: 'ok', name: args.doc_data?.file || 'unknown' };
        }
        if (normalizedMethod === 'dashboard.moveDocumentToTrash') {
            // Soft-delete: PUT /api/documents/:id  → DELETE /api/documents/:id (soft)
            const res = await this.client.delete(`/documents/${args.name}`);
            return res?.data || { success: true };
        }
        if (normalizedMethod === 'dashboard.getTrashedDocuments') {
            const res = await this.client.get('/documents/trash');
            return (res.data || []).map(d => ({
                name: d.id,
                document_name: d.document_name,
                cabinet: d.cabinet_id,
                cabinet_name: d.cabinet_name || null,
                is_cabinet_deleted: Boolean(d.is_cabinet_deleted),
                trashed_by: d.trashed_by || null,
                file_size: d.file_size || 0,
                trashed_at: d.trashed_at,
                created_at: d.created_at,
                updated_at: d.updated_at,
            }));
        }
        if (normalizedMethod === 'dashboard.restoreDocumentFromTrash') {
            await this.client.put(`/documents/${args.name}/restore`);
            return { success: true };
        }
        if (normalizedMethod === 'dashboard.deleteDocumentPermanently') {
            await this.client.delete(`/documents/${args.name}/permanent`);
            return { success: true };
        }

        if (normalizedMethod === 'dashboard.deleteAllTrash') {
            const res = await this.client.delete('/documents/trash/delete-all');
            return res.data;
        }

        if (normalizedMethod === 'dashboard.restoreAllTrash') {
            const res = await this.client.put('/documents/trash/restore-all');
            return res.data;
        }

        if (normalizedMethod === 'dashboard.bulkRestoreTrash') {
            const res = await this.client.post('/documents/trash/bulk-restore', { ids: args.ids });
            return res.data;
        }

        if (normalizedMethod === 'dashboard.bulkDeleteTrash') {
            const res = await this.client.post('/documents/trash/bulk-delete', { ids: args.ids });
            return res.data;
        }
        if (normalizedMethod === 'agent.triggerManualExtraction') {
            try {
                await this.client.post(`/documents/${args.document_id}/extract`);
            } catch (e) {
                console.warn('Trigger extraction not available yet', e);
            }
            return { success: true };
        }

        if (normalizedMethod === 'documents.updateTags') {
            try {
                const res = await this.client.put(`/documents/${args.document_id}/tags`, { tags: args.tags });
                return res.data;
            } catch (e) {
                console.error('Failed to update tags', e);
                throw e;
            }
        }

        // --- Tags management ---
        if (normalizedMethod === 'tags.list') {
            const res = await this.client.get('/tags');
            return (res.data || []).map(t => ({
                name: String(t.id),
                tag_name: t.name,
                colour: t.colour || '#4f46e5',
                description: t.description || '',
                doc_count: t.doc_count || 0,
            }));
        }
        if (normalizedMethod === 'tags.create') {
            await this.client.post('/tags', { name: args.tag_name, colour: args.colour, description: args.description });
            return { success: true };
        }
        if (normalizedMethod === 'tags.delete') {
            // args.name is either the numeric id or the tag_name string
            await this.client.delete(`/tags/${args.name}`);
            return { success: true };
        }

        return { message: 'success' };
    },

    /**
     * Upload a file to the cabinet identified by opts.cabinetId.
     * Returns { file_url, document_id } on success.
     * Throws a user-friendly error on 409 Conflict (duplicate file).
     */
    async uploadFile(file, opts = {}) {
        let cabinetId = opts.cabinetId || opts.cabinet_id;
        if (!cabinetId) {
            console.warn('uploadFile called without cabinetId — returning stub');
            return { file_url: 'no-cabinet' };
        }
        if (isNaN(cabinetId)) {
            try {
                const cabRes = await this.client.get('/cabinets');
                const found = (cabRes.data || []).find(c => 
                    String(c.name).toLowerCase() === String(cabinetId).toLowerCase() ||
                    String(c.id) === String(cabinetId)
                );
                if (found) cabinetId = found.id;
            } catch (e) {}
        }
        const formData = new FormData();
        formData.append('file', file);
        try {
            const res = await this.client.post(`/documents/upload/${cabinetId}`, formData, {
                headers: { 'Content-Type': 'multipart/form-data' },
                onUploadProgress: opts.onUploadProgress,
            });
            const data = res.data || {};
            return {
                file_url: data.file_path || data.id || cabinetId,
                document_id: data.id,
                document_name: data.document_name,
            };
        } catch (err) {
            if (err?.response?.status === 409) {
                // Duplicate detected by SHA-256 hash check on backend
                const msg = err.response.data?.message || 'Duplicate file detected. Upload skipped.';
                const customErr = new Error(msg);
                customErr.isDuplicate = true;
                customErr.duplicateData = err.response.data; // { existing_document_id, upload_date, cabinet_name, etc }
                throw customErr;
            }
            throw err;
        }
    },

    async uploadNewVersion(documentId, file) {
        const formData = new FormData();
        formData.append('file', file);
        try {
            const res = await this.client.post(`/documents/${documentId}/versions`, formData, {
                headers: { 'Content-Type': 'multipart/form-data' },
            });
            return res.data;
        } catch (err) {
            console.error('Failed to upload new version', err);
            throw err;
        }
    },

    async getSapConfig() {
        const res = await this.client.get('/org/integrations/sap/config');
        return res.data;
    },
    async saveSapConfig(config) {
        const res = await this.client.post('/org/integrations/sap/config', config);
        return res.data;
    },
    async testSapConnection(config) {
        const res = await this.client.post('/org/integrations/sap/test', config);
        return res.data;
    },
    async matchSapCustomer(customerName, gstin) {
        const res = await this.client.post('/org/integrations/sap/customer/match', { customerName, gstin });
        return res.data;
    },
    async matchSapItems(itemsJson) {
        const res = await this.client.post('/org/integrations/sap/items/match', { itemsJson });
        return res.data;
    },
    async resolveSapTaxDecision(cardCode, vendorAddress, taxPercentage, isSez = false) {
        const res = await this.client.post('/org/integrations/sap/tax-decision', { cardCode, vendorAddress, taxPercentage, isSez });
        return res.data;
    },
    async getSapTaxCodes() {
        const res = await this.client.get('/org/integrations/sap/tax-codes');
        return res.data;
    },
    async createSapSalesOrder(payloadJson) {
        const res = await this.client.post('/org/integrations/sap/sales-order', { payloadJson });
        return res.data;
    },
    async getSapSalesOrder(docNum) {
        const res = await this.client.get(`/org/integrations/sap/sales-order/${docNum}`);
        return res.data;
    },
    async linkSapOrderToDocument(documentId, docNum, docEntry) {
        const res = await this.client.post('/org/integrations/sap/link-order', { documentId, docNum, docEntry });
        return res.data;
    },

    // --- Gmail Integration ---
    async getGmailCredentials() {
        const res = await this.client.get('/org/integrations/gmail/credentials');
        return res.data;
    },
    async saveGmailCredentials(client_id, client_secret) {
        const res = await this.client.post('/org/integrations/gmail/credentials', { client_id, client_secret });
        return res.data;
    },
    async startGmailAuthFlow(redirect_uri, config = {}) {
        const res = await this.client.post('/org/integrations/gmail/authorize/start', { redirect_uri, ...config });
        return res.data;
    },
    async getGmailAccounts() {
        const res = await this.client.get('/org/integrations/gmail/accounts');
        return res.data;
    },
    async updateGmailAccount(id, data) {
        const res = await this.client.post(`/org/integrations/gmail/accounts/${id}/update`, data);
        return res.data;
    },
    async deleteGmailAccount(id) {
        const res = await this.client.delete(`/org/integrations/gmail/accounts/${id}`);
        return res.data;
    },
    async refreshGmailToken(id) {
        const res = await this.client.post(`/org/integrations/gmail/accounts/${id}/refresh`);
        return res.data;
    },
    async triggerGmailSync(account_id = null) {
        const res = await this.client.post('/org/integrations/gmail/sync', { account_id });
        return res.data;
    },
    async getGmailSyncHistory(account_id, limit = 15) {
        const res = await this.client.get(`/org/integrations/gmail/accounts/${account_id}/sync-history?limit=${limit}`);
        return res.data;
    },
    async getGmailAttachments(page = 1, pageSize = 20, search = '', accountId = '') {
        const params = new URLSearchParams({ page, page_size: pageSize, search });
        if (accountId) params.append('account_id', accountId);
        const res = await this.client.get(`/org/integrations/gmail/attachments?${params.toString()}`);
        return res.data;
    },
    async pushGmailAttachment(id, cabinet_id) {
        const res = await this.client.post(`/org/integrations/gmail/attachments/${id}/push`, { cabinet_id });
        return res.data;
    },

    // --- Gmail Email-centric (new) ---
    async getGmailMessages(page = 1, pageSize = 20, search = '', accountId = '', pushStatus = '', startDate = '', endDate = '') {
        const params = new URLSearchParams({ page, page_size: pageSize, search });
        if (accountId) params.append('account_id', accountId);
        if (pushStatus) params.append('push_status', pushStatus);
        if (startDate) params.append('start_date', startDate);
        if (endDate) params.append('end_date', endDate);
        const res = await this.client.get(`/org/integrations/gmail/messages?${params.toString()}`);
        return res.data;
    },
    async getGmailMessageDetail(messageId) {
        const res = await this.client.get(`/org/integrations/gmail/messages/${messageId}`);
        return res.data;
    },
    async getEmailMessagePushHistory(provider, messageId, itemId = null) {
        const suffix = itemId ? `?item_id=${encodeURIComponent(itemId)}` : '';
        const res = await this.client.get(`/org/integrations/${provider}/messages/${messageId}/push-history${suffix}`);
        return Array.isArray(res.data) ? res.data : (res.data?.history || []);
    },
    async getGmailMessagePushHistory(messageId, itemId = null) {
        return this.getEmailMessagePushHistory('gmail', messageId, itemId);
    },
    async pushGmailItem(itemId, cabinet_id) {
        const res = await this.client.post(`/org/integrations/gmail/items/${itemId}/push`, { cabinet_id });
        return res.data;
    },
    async pushGmailItemsBulk(itemIds, cabinet_id, force = false) {
        const res = await this.client.post(`/org/integrations/gmail/items/bulk-push`, { item_ids: itemIds, cabinet_id, force });
        return res.data;
    },

    // --- Zoho Mail Integration ---
    async getZohoMailCredentials() {
        const res = await this.client.get('/org/integrations/zohomail/credentials');
        return res.data;
    },
    async saveZohoMailCredentials(client_id, client_secret, redirect_uri) {
        const res = await this.client.post('/org/integrations/zohomail/credentials', { client_id, client_secret, redirect_uri });
        return res.data;
    },
    async startZohoMailAuthFlow(redirect_uri, config = {}) {
        const res = await this.client.post('/org/integrations/zohomail/auth/url', { redirect_uri, config });
        return res.data;
    },
    async getZohoMailAccounts() {
        const res = await this.client.get(`/org/integrations/zohomail/accounts?_t=${Date.now()}`);
        return res.data;
    },
    async updateZohoMailAccount(id, data) {
        // Backend uses PUT /accounts/:id
        const res = await this.client.put(`/org/integrations/zohomail/accounts/${id}`, data);
        return res.data;
    },
    async deleteZohoMailAccount(id) {
        const res = await this.client.delete(`/org/integrations/zohomail/accounts/${id}`);
        return res.data;
    },
    async refreshZohoMailToken(id) {
        const res = await this.client.post(`/org/integrations/zohomail/accounts/${id}/refresh`);
        return res.data;
    },
    async triggerZohoMailSync(account_id = null) {
        if (!account_id) return { ok: false, error: 'account_id required' };
        // Backend uses POST /accounts/:id/sync
        const res = await this.client.post(`/org/integrations/zohomail/accounts/${account_id}/sync`);
        return res.data;
    },
    async getZohoMailSyncHistory(account_id, limit = 15) {
        const res = await this.client.get(`/org/integrations/zohomail/accounts/${account_id}/history?limit=${limit}`);
        return res.data;
    },
    async getZohoMailMessages(page = 1, pageSize = 20, search = '', accountId = '', pushStatus = '', startDate = '', endDate = '') {
        const params = new URLSearchParams({ page, page_size: pageSize, search });
        if (accountId) params.append('account_id', accountId);
        if (pushStatus) params.append('push_status', pushStatus);
        if (startDate) params.append('start_date', startDate);
        if (endDate) params.append('end_date', endDate);
        const res = await this.client.get(`/org/integrations/zohomail/messages?${params.toString()}`);
        return res.data;
    },
    async getZohoMailMessageDetail(messageId) {
        const res = await this.client.get(`/org/integrations/zohomail/messages/${messageId}`);
        return res.data;
    },
    async getZohoMailMessagePushHistory(messageId, itemId = null) {
        return this.getEmailMessagePushHistory('zohomail', messageId, itemId);
    },
    async pushZohoMailItem(itemId, cabinet_id) {
        const res = await this.client.post(`/org/integrations/zohomail/items/${itemId}/push`, { cabinet_id });
        return res.data;
    },
    async pushZohoMailItemsBulk(itemIds, cabinet_id, force = false) {
        const res = await this.client.post(`/org/integrations/zohomail/items/bulk-push`, { item_ids: itemIds, cabinet_id, force });
        return res.data;
    },

    // --- Email Cabinet Configurer (Unified Read-Only) ---
    async getEmailTrackingAccounts() {
        const res = await this.client.get('/org/integrations/email-tracking/accounts');
        return res.data;
    },

    // --- Client Logs ---
    async getLogs(params = {}) {
        const res = await this.client.get('/org/logs', { params });
        return res.data;
    },
    async getInvoiceLogs(params = {}) {
        const res = await this.client.get('/org/invoice-logs', { params });
        return res.data;
    },
    async getSharedDocumentsReport(params = {}) {
        const res = await this.client.get('/reports/shared-documents', { params });
        return res.data;
    },
    async getWorkflowSummaryReport(params = {}) {
        const res = await this.client.get('/reports/workflows/summary', { params });
        return res.data;
    },
    async getWorkflowDetailedReport(workflowId, params = {}) {
        const res = await this.client.get(`/reports/workflows/details/${workflowId}`, { params });
        return res.data;
    },
    async getAllWorkflowDetails(params = {}) {
        const res = await this.client.get('/reports/workflows/details', { params });
        return res.data;
    },
    async getWorkflowCabinets() {
        const res = await this.client.get('/reports/workflows/cabinets');
        return res.data;
    },
    async getStatusReport(params = {}) {
        const res = await this.client.get('/reports/status-report', { params });
        return res.data;
    },
    async getStatusReportCabinets() {
        const res = await this.client.get('/reports/status-report/cabinets');
        return res.data;
    },
    // --- SA-I153: PO Availability Report ---
    async getPoAvailabilityReport(params = {}) {
        const res = await this.client.get('/reports/sap/po-availability', { params });
        return res.data;
    },

    // --- SA-I154: GRN Availability Report ---
    async getGrnAvailabilityReport(params = {}) {
        const res = await this.client.get('/reports/sap/grn-availability', { params });
        return res.data;
    },

    // --- SA-I155: Three-Way Matching Report ---
    async getThreeWayMatchingReport(params = {}) {
        const res = await this.client.get('/reports/sap/three-way-matching', { params });
        return res.data;
    },

    // --- SA-I156: ERP API Logs Report ---
    async getErpApiLogsReport(params = {}) {
        const res = await this.client.get('/reports/sap/erp-api-logs', { params });
        return res.data;
    },

    // --- SAP PO & GRN Difference Reports ---
    async getPoDifferenceReport(params = {}) {
        const res = await this.client.get('/reports/sap/po-difference', { params });
        return res.data;
    },
    async getGrnDifferenceReport(params = {}) {
        const res = await this.client.get('/reports/sap/grn-difference', { params });
        return res.data;
    },

    // --- SAP Push & Pull Reports ---
    async getOutgoingPushReport(params = {}) {
        const res = await this.client.get('/reports/sap/outgoing-push', { params });
        return res.data;
    },
    async getIncomingPullReport(params = {}) {
        const res = await this.client.get('/reports/sap/incoming-pull', { params });
        return res.data;
    },

    // --- SAP Vendor Scorecard, Blocked Aging & Tolerance Reports ---
    async getVendorScorecardReport(params = {}) {
        const res = await this.client.get('/reports/sap/vendor-scorecard', { params });
        return res.data;
    },
    async getBlockedAgingReport(params = {}) {
        const res = await this.client.get('/reports/sap/blocked-aging', { params });
        return res.data;
    },
    async getToleranceVarianceReport(params = {}) {
        const res = await this.client.get('/reports/sap/tolerance-variance', { params });
        return res.data;
    },


    // --- Retention Policy Reports ---
    async getRetentionCabinets() {
        const res = await this.client.get('/reports/retention/cabinets');
        return res.data;
    },
    async getAllRetentionDetails(params = {}) {
        const res = await this.client.get('/reports/retention/details', { params });
        return res.data;
    },
    async getRetentionSummaryReport(params = {}) {
        const res = await this.client.get('/reports/retention/summary', { params });
        return res.data;
    },

    // --- Outlook Integration ---
    async getOutlookCredentials() {
        const res = await this.client.get('/org/integrations/outlook/credentials');
        return res.data;
    },
    async saveOutlookCredentials(client_id, client_secret, tenant_id) {
        const res = await this.client.post('/org/integrations/outlook/credentials', { client_id, client_secret, tenant_id });
        return res.data;
    },
    async startOutlookAuthFlow(redirect_uri, config = {}) {
        const res = await this.client.post('/org/integrations/outlook/authorize/start', { redirect_uri, ...config });
        return res.data;
    },
    async getOutlookAccounts() {
        const res = await this.client.get('/org/integrations/outlook/accounts');
        return res.data;
    },
    async updateOutlookAccount(id, data) {
        const res = await this.client.post(`/org/integrations/outlook/accounts/${id}/update`, data);
        return res.data;
    },
    async deleteOutlookAccount(id) {
        const res = await this.client.delete(`/org/integrations/outlook/accounts/${id}`);
        return res.data;
    },
    async refreshOutlookToken(id) {
        const res = await this.client.post(`/org/integrations/outlook/accounts/${id}/refresh`);
        return res.data;
    },
    async triggerOutlookSync(account_id = null) {
        const res = await this.client.post('/org/integrations/outlook/sync', { account_id });
        return res.data;
    },
    async getOutlookSyncHistory(account_id, limit = 15) {
        const res = await this.client.get(`/org/integrations/outlook/accounts/${account_id}/sync-history?limit=${limit}`);
        return res.data;
    },

    // --- Outlook Email-centric ---
    async getOutlookMessages(page = 1, pageSize = 20, search = '', accountId = '', pushStatus = '', startDate = '', endDate = '') {
        const params = new URLSearchParams({ page, page_size: pageSize, search });
        if (accountId) params.append('account_id', accountId);
        if (pushStatus) params.append('push_status', pushStatus);
        if (startDate) params.append('start_date', startDate);
        if (endDate) params.append('end_date', endDate);
        const res = await this.client.get(`/org/integrations/outlook/messages?${params.toString()}`);
        return res.data;
    },
    async getOutlookMessageDetail(messageId) {
        const res = await this.client.get(`/org/integrations/outlook/messages/${messageId}`);
        return res.data;
    },
    async getOutlookMessagePushHistory(messageId, itemId = null) {
        return this.getEmailMessagePushHistory('outlook', messageId, itemId);
    },
    async pushOutlookItem(itemId, cabinet_id) {
        const res = await this.client.post(`/org/integrations/outlook/items/${itemId}/push`, { cabinet_id });
        return res.data;
    },
    async pushOutlookItemsBulk(itemIds, cabinet_id, force = false) {
        const res = await this.client.post(`/org/integrations/outlook/items/bulk-push`, { item_ids: itemIds, cabinet_id, force });
        return res.data;
    },

    getError(error) {
        const msg = error?.response?.data?.message || error?.message || 'Unknown error';
        if (Array.isArray(msg)) return msg.join('\n');
        if (typeof msg === 'object') return JSON.stringify(msg);
        return String(msg);
    },

    // --- Exports ---
    async exportPaymentAdvice(fromDate, toDate) {
        const token = localStorage.getItem('client_token');
        const url = `${this.client.defaults.baseURL}/reports/export/payment-advice?fromDate=${fromDate}&toDate=${toDate}`;
        const response = await fetch(url, { headers: { 'Authorization': `Bearer ${token}` } });
        if (!response.ok) throw new Error('Failed to export Payment Advice Log');
        const blob = await response.blob();
        const downloadUrl = window.URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = downloadUrl;
        a.download = `Payment_Advice_Log_${new Date().getTime()}.xlsx`;
        document.body.appendChild(a);
        a.click();
        window.URL.revokeObjectURL(downloadUrl);
        document.body.removeChild(a);
    },
    
    async exportPurchaseOrder(fromDate, toDate) {
        const token = localStorage.getItem('client_token');
        const url = `${this.client.defaults.baseURL}/reports/export/purchase-order?fromDate=${fromDate}&toDate=${toDate}`;
        const response = await fetch(url, { headers: { 'Authorization': `Bearer ${token}` } });
        if (!response.ok) throw new Error('Failed to export Purchase Order Log');
        const blob = await response.blob();
        const downloadUrl = window.URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = downloadUrl;
        a.download = `Purchase_Order_Log_${new Date().getTime()}.xlsx`;
        document.body.appendChild(a);
        a.click();
        window.URL.revokeObjectURL(downloadUrl);
        document.body.removeChild(a);
    },

    async getOrgUsers() {
        const res = await this.client.get('/org/users', {
            params: { _t: Date.now() },
        });
        return res.data;
    },

    async getCabinetPermissions(cabinetId) {
        const res = await this.client.get(`/cabinets/${cabinetId}/permissions`);
        return res.data;
    },

    async saveCabinetPermissions(cabinetId, permissions) {
        const res = await this.client.post(`/cabinets/${cabinetId}/permissions`, permissions);
        return res.data;
    },

    async downloadCabinetZip(cabinetId, cabinetName) {
        const res = await this.client.get(`/cabinets/${cabinetId}/download`, {
            responseType: 'blob',
        });
        const blob = new Blob([res.data], { type: 'application/zip' });
        const downloadUrl = window.URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = downloadUrl;
        const sanitizedName = (cabinetName || cabinetId).replace(/[^a-zA-Z0-9_-]/g, '_');
        a.download = `${sanitizedName}_documents.zip`;
        document.body.appendChild(a);
        a.click();
        window.URL.revokeObjectURL(downloadUrl);
        document.body.removeChild(a);
    },

    async getNotifications(params = {}) {
        const { page = 1, limit = 10, is_read = null, category = null, search = '', from_tray = null, type = null, startDate = null, endDate = null, resolution_status = null } = params;
        let url = `/notifications?page=${page}&limit=${limit}`;
        if (category) {
            url += `&category=${encodeURIComponent(category)}`;
        }
        if (is_read !== null && is_read !== undefined && !category) {
            url += `&is_read=${is_read}`;
        }
        if (search && search.trim()) {
            url += `&search=${encodeURIComponent(search.trim())}`;
        }
        if (from_tray) {
            url += `&from_tray=true`;
        }
        if (type && type.trim()) {
            url += `&type=${encodeURIComponent(type.trim())}`;
        }
        if (startDate && startDate.trim()) {
            url += `&startDate=${encodeURIComponent(startDate.trim())}`;
        }
        if (endDate && endDate.trim()) {
            url += `&endDate=${encodeURIComponent(endDate.trim())}`;
        }
        if (resolution_status && resolution_status.trim()) {
            url += `&resolution_status=${encodeURIComponent(resolution_status.trim())}`;
        }
        const res = await this.client.get(url);
        return res.data || { notifications: [], total: 0, unread_count: 0, page: 1, limit: 10 };
    },

    async getNotificationCounts() {
        try {
            const res = await this.client.get('/notifications/counts');
            return res.data || { all: 0, read: 0, unread: 0, archive: 0, starred: 0, important: 0, mismatches: 0 };
        } catch {
            return { all: 0, read: 0, unread: 0, archive: 0, starred: 0, important: 0, mismatches: 0 };
        }
    },

    async getUnreadNotificationCount() {
        try {
            const res = await this.client.get('/notifications/unread-count');
            return res.data?.unread_count || 0;
        } catch {
            return 0;
        }
    },

    async markNotificationRead(id) {
        const res = await this.client.put(`/notifications/${id}/read`);
        return res.data;
    },

    async markNotificationUnread(id) {
        const res = await this.client.put(`/notifications/${id}/unread`);
        return res.data;
    },

    async toggleStarNotification(id) {
        const res = await this.client.put(`/notifications/${id}/star`);
        return res.data;
    },

    async toggleImportantNotification(id) {
        const res = await this.client.put(`/notifications/${id}/important`);
        return res.data;
    },

    async toggleArchiveNotification(id) {
        const res = await this.client.put(`/notifications/${id}/archive`);
        return res.data;
    },

    async markAllNotificationsRead() {
        const res = await this.client.put('/notifications/read-all');
        return res.data;
    },

    async deleteNotification(id) {
        const res = await this.client.delete(`/notifications/${id}`);
        return res.data;
    },

    async bulkDeleteNotifications(ids) {
        if (!ids || ids.length === 0) return { success: true, count: 0 };
        const res = await this.client.post('/notifications/bulk-delete', { ids });
        return res.data;
    },

    async clearAllNotifications(category = 'all') {
        const res = await this.client.delete(`/notifications/clear-all?category=${encodeURIComponent(category)}`);
        return res.data;
    },

    async clearReadNotifications() {
        const res = await this.client.delete('/notifications/clear-read');
        return res.data;
    },

    async updateNotificationResolution(id, payload) {
        const res = await this.client.put(`/notifications/${id}/resolution`, payload);
        return res.data;
    },

    async downloadVersion(documentId, versionNumber, fileName) {
        const res = await this.client.get(`/documents/${documentId}/download?version=${versionNumber}`, {
            responseType: 'blob',
        });
        let finalFileName = fileName || `document_${documentId}_v${versionNumber}`;
        const disposition = res.headers?.['content-disposition'];
        if (disposition && disposition.includes('filename=')) {
            const matches = disposition.match(/filename[^;=\n]*=((['"]).*?\2|[^;\n]*)/);
            if (matches && matches[1]) {
                finalFileName = matches[1].replace(/['"]/g, '');
            }
        }
        const blob = new Blob([res.data]);
        const downloadUrl = window.URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = downloadUrl;
        a.download = finalFileName;
        document.body.appendChild(a);
        a.click();
        window.URL.revokeObjectURL(downloadUrl);
        document.body.removeChild(a);
    },

    async deleteVersion(documentId, versionNumber) {
        const res = await this.client.delete(`/documents/${documentId}/versions/${versionNumber}`);
        return res.data;
    },

    async exportDocument(documentId, format, fileName) {
        const res = await this.client.get(`/documents/${documentId}/export?format=${format}`, {
            responseType: 'blob',
        });
        const blob = new Blob([res.data]);
        const downloadUrl = window.URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = downloadUrl;
        const ext = format === 'excel' ? 'csv' : 'json';
        a.download = fileName ? `${fileName}.${ext}` : `document_export_${documentId}.${ext}`;
        document.body.appendChild(a);
        a.click();
        window.URL.revokeObjectURL(downloadUrl);
        document.body.removeChild(a);
    },


    async getBlobError(e) {
        if (e?.response?.data instanceof Blob) {
            try {
                const text = await e.response.data.text();
                const json = JSON.parse(text);
                if (json?.message) return json.message;
            } catch (err) {
                // ignore
            }
        }
        return this.getError(e);
    },

    async performThreeWayMatch(documentId) {
        try {
            const doc = await this.getDoc('Scanify Document', documentId);
            const cabId = doc?.cabinet_id || doc?.cabinet;
            if (cabId) {
                const cab = await this.getDoc('Scanify Cabinet', cabId);
                if (cab && (cab.erp_system === 'Tally' || cab.erp_system === 'Tally ERP / Prime' || cab.erp_system?.toLowerCase().includes('tally'))) {
                    const res = await this.client.get(`/org/integrations/tally/3way-match/${documentId}`);
                    try { window.dispatchEvent(new CustomEvent('scanify_notifications_updated')); } catch (e) {}
                    return res.data;
                }
            }
        } catch (e) {
            console.warn('Failed to resolve cabinet ERP system, falling back to SAP', e);
        }
        
        // Default to SAP for backward compatibility
        const res = await this.client.get(`/org/integrations/sap/3way-match/${documentId}`);
        try { window.dispatchEvent(new CustomEvent('scanify_notifications_updated')); } catch (e) {}
        return res.data;
    },

    async performTwoWayMatch(documentId) {
        const res = await this.client.get(`/two-way-match/${documentId}`);
        try { window.dispatchEvent(new CustomEvent('scanify_notifications_updated')); } catch (e) {}
        return res.data;
    },

    async reRunTwoWayMatch(documentId) {
        const res = await this.client.post(`/two-way-match/${documentId}/re-run`);
        try { window.dispatchEvent(new CustomEvent('scanify_notifications_updated')); } catch (e) {}
        return res.data;
    },

    async postTwoWayApInvoice(documentId, data = {}) {
        const res = await this.client.post(`/two-way-match/${documentId}/post-erp`, data);
        return res.data;
    },

    // ── Fraud Detection Engine ────────────────────────────────────────────────

    /**
     * POST /api/org/fraud/run/:documentId
     * Trigger the full fraud detection pipeline and get back a report.
     */
    async runFraudDetection(documentId) {
        const res = await this.client.post(`/org/fraud/run/${documentId}`);
        return res.data;
    },

    /**
     * GET /api/org/fraud/report/:documentId
     * Retrieve the cached fraud detection report without re-running.
     */
    async getFraudReport(documentId) {
        const res = await this.client.get(`/org/fraud/report/${documentId}`);
        return res.data;
    },

    /**
     * GET /api/org/fraud/dashboard
     * Aggregated dashboard: KPIs + duplicate review queue + recent runs.
     */
    async getFraudDashboard(page = 1, pageSize = 20, cabinetId = '') {
        let url = `/org/fraud/dashboard?page=${page}&page_size=${pageSize}`;
        if (cabinetId) {
            url += `&cabinet_id=${encodeURIComponent(cabinetId)}`;
        }
        const res = await this.client.get(url);
        return res.data;
    },

    /**
     * GET /api/org/fraud/duplicates/:documentId
     * Get stored duplicate match records for a specific document.
     */
    async getDocumentDuplicates(documentId) {
        const res = await this.client.get(`/org/fraud/duplicates/${documentId}`);
        return res.data || [];
    },

    /**
     * PUT /api/org/fraud/duplicates/:matchId/resolve
     * Resolve a duplicate match: 'confirmed_duplicate' or 'dismissed'.
     */
    async resolveDuplicateMatch(matchId, resolution) {
        const res = await this.client.put(`/org/fraud/duplicates/${matchId}/resolve`, { resolution });
        return res.data;
    },

    /**
     * POST /api/org/fraud/scan-duplicates
     * Run duplicate detection scan across documents in a cabinet.
     */
    async runCabinetDuplicateScan(cabinetId = '') {
        let url = `/org/fraud/scan-duplicates`;
        if (cabinetId) {
            url += `?cabinet_id=${encodeURIComponent(cabinetId)}`;
        }
        const res = await this.client.post(url);
        return res.data;
    },

    /**
     * Get cabinets list for dropdown filters
     */
    async getCabinets(workspaceName = '') {
        try {
            const url = workspaceName ? `/cabinets?workspace_id=${encodeURIComponent(workspaceName)}` : '/cabinets';
            const res = await this.client.get(url);
            const list = Array.isArray(res?.data) ? res.data : (Array.isArray(res) ? res : []);
            return list.map(c => ({
                ...c,
                cabinet_name: c.cabinet_name || c.name,
                name: c.name || c.cabinet_name
            }));
        } catch (err) {
            console.error('Failed to get cabinets:', err);
            return [];
        }
    },

    /**
     * Share document
     */
    async shareDocument(documentId, payload) {
        const res = await this.client.post(`/documents/${documentId}/share`, payload);
        return res.data;
    },

    /**
     * Tally Integration
     */
    async getTallyConfig() {
        const res = await this.client.get('/org/integrations/tally/config');
        return res.data;
    },

    async saveTallyConfig(config) {
        const res = await this.client.post('/org/integrations/tally/config', config);
        return res.data;
    },

    /**
     * SAP B1 A/P Invoice Posting
     */
    async postToSapApInvoice(documentId) {
        const res = await this.client.post(`/org/integrations/sap/ap-invoice/${documentId}`);
        return res.data;
    },

    /**
     * TCS GST-GSP Verification Integration
     */
    _gstVisibilityCache: null,

    async getGstVisibility() {
        try {
            const res = await this.client.get('/org/integrations/gst/visibility');
            const data = res?.data || {};
            const normalized = {
                globalVisibilityEnabled: data.globalVisibilityEnabled === true,
                allowedRoles: Array.isArray(data.allowedRoles) ? data.allowedRoles : ['super_admin', 'org_admin', 'user'],
                canAccessValidator: data.canAccessValidator === true,
                isGatewayConfigured: data.isGatewayConfigured === true,
            };
            this._gstVisibilityCache = normalized;
            return normalized;
        } catch (err) {
            console.warn('Failed to load GST global visibility:', err);
            return {
                globalVisibilityEnabled: false,
                allowedRoles: ['super_admin', 'org_admin', 'user'],
                canAccessValidator: false,
                isGatewayConfigured: false,
            };
        }
    },

    async updateGstVisibility(payload) {
        const res = await this.client.put('/org/integrations/gst/visibility', payload);
        const data = res?.data || {};
        const normalized = {
            globalVisibilityEnabled: data.globalVisibilityEnabled === true,
            allowedRoles: Array.isArray(data.allowedRoles) ? data.allowedRoles : ['super_admin', 'org_admin', 'user'],
            canAccessValidator: data.canAccessValidator === true,
            isGatewayConfigured: data.isGatewayConfigured === true,
        };
        this._gstVisibilityCache = normalized;
        if (typeof window !== 'undefined') {
            window.dispatchEvent(new CustomEvent('scanify_gst_visibility_updated', { detail: normalized }));
        }
        return normalized;
    },

    async getGstConfig() {
        try {
            const res = await this.client.get('/org/integrations/gst/config');
            if (res.data && typeof res.data === 'object' && !Array.isArray(res.data)) {
                return res.data;
            }
        } catch (err) {
            console.warn('Failed to fetch GST config from backend:', err?.message || err);
        }

        return {
            endpointUrl: '',
            clientCode: '',
            authToken: '',
            requestingGstin: '',
            autoVerifyOnInvoice: true,
            cacheTtlDays: 30,
            isActive: false,
            globalVisibilityEnabled: false,
            allowedRoles: ['super_admin', 'org_admin', 'user'],
            isGatewayConfigured: false,
        };
    },

    async saveGstConfig(config) {
        const payload = { ...(config || {}) };
        if (payload.endpointUrl) {
            payload.endpointUrl = payload.endpointUrl.trim();
            if (payload.endpointUrl.includes('staging.tcsgsp.in')) {
                payload.endpointUrl = payload.endpointUrl.replace('staging.tcsgsp.in', 'g11.tcsgsp.in');
            }
            if (payload.endpointUrl.includes('generateToken') || payload.endpointUrl.includes('accessMgmt')) {
                payload.endpointUrl = payload.endpointUrl.replace(/\/services\/.*$/, '/services/auth/gspGSTNAPIActivity/searchGSTINDetails');
            }
        }
        const res = await this.client.post('/org/integrations/gst/config', payload);
        this._gstVisibilityCache = null;
        if (typeof window !== 'undefined') {
            window.dispatchEvent(new CustomEvent('scanify_gst_visibility_updated'));
        }
        return res.data;
    },

    async testGstConnection(config) {
        let endpoint = (config?.endpointUrl || '').trim();
        if (endpoint && endpoint.includes('staging.tcsgsp.in')) {
            endpoint = endpoint.replace('staging.tcsgsp.in', 'g11.tcsgsp.in');
            config.endpointUrl = endpoint;
        }
        if (endpoint && (endpoint.includes('generateToken') || endpoint.includes('accessMgmt'))) {
            endpoint = endpoint.replace(/\/services\/.*$/, '/services/auth/gspGSTNAPIActivity/searchGSTINDetails');
            config.endpointUrl = endpoint;
        }
        const clientCode = (config?.clientCode || '').trim();
        const authToken = (config?.authToken || '').trim();
        const requestingGstin = (config?.requestingGstin || '').trim();
        const testGstin = (config?.testGstin || '').trim().toUpperCase();

        if (!endpoint) {
            throw new Error('API Endpoint URL is required. Please enter a valid URL.');
        }
        if (!endpoint.startsWith('http://') && !endpoint.startsWith('https://')) {
            throw new Error('Invalid Endpoint URL. URL must start with http:// or https://');
        }
        if (!clientCode) {
            throw new Error('Client Code is required.');
        }
        if (!authToken) {
            throw new Error('Authorization Bearer Token is required.');
        }
        if (!requestingGstin) {
            throw new Error('Requesting GSTIN is required.');
        }
        if (!testGstin || testGstin.length !== 15) {
            throw new Error('Test Target GSTIN must be a 15-character GSTIN.');
        }

        const res = await this.client.post('/org/integrations/gst/test', config);
        return res.data;
    },

    async triggerGstValidation(cabinetId = null) {
        const isConfigured = await this.isGstConfigured();
        if (!isConfigured) {
            throw new Error('GST Gateway credentials are not configured. Please enter and save your API credentials first.');
        }
        const res = await this.client.post('/org/integrations/gst/trigger', { cabinetId });
        return res.data;
    },

    isGstConfiguredSync() {
        return Boolean(this._gstVisibilityCache?.isGatewayConfigured);
    },

    async isGstConfigured() {
        try {
            const vis = await this.getGstVisibility();
            return Boolean(vis?.isGatewayConfigured);
        } catch {
            return false;
        }
    },

    async verifyGstin(gstin, forceRefresh = false, options = {}) {
        const cleanGstin = (gstin || '33ABYFA0585D1ZD').trim().toUpperCase();

        // ── Gated check: Must have configured credentials ──
        const isConfigured = await this.isGstConfigured();
        if (!isConfigured) {
            console.warn('[GST Engine] Verification skipped: GST Gateway credentials not configured.');
            return {
                STATUS_MESSAGE: 'UNCONFIGURED',
                error: 'GST Gateway credentials not configured.',
                data: []
            };
        }

        // ── GATE 1 PRE-VALIDATION: Check GSTIN structure & checksum BEFORE calling gateway ──
        const formatCheck = validateGstinChecksum(cleanGstin);
        if (!formatCheck.valid) {
            console.warn('[GST Engine] Gate 1 Checksum Failure for:', cleanGstin, formatCheck.error);
            return {
                STATUS_MESSAGE: 'VALIDATION_ERROR',
                error: formatCheck.error,
                data: [{
                    gspGstinSearchId: null,
                    callCount: 0,
                    gstin: cleanGstin,
                    legalName: null,
                    tradeName: null,
                    activeStatus: 'INVALID',
                    constitution: null,
                    taxpayerType: null,
                    stateJuri: null,
                    centreJuri: null,
                    registrationDate: null,
                    cancellationDate: null,
                    einvoiceStatus: 'No',
                    nba: null,
                    state: 'Unknown',
                    filedData: null,
                    gstr1Status: null,
                    gstr3bStatus: null,
                    principalAddressText: `Validation Gate 1 Failed: ${formatCheck.error}`,
                    rawAuditResponse: { error: formatCheck.error, status: 'INVALID_FORMAT' }
                }],
                rawResponse: { error: formatCheck.error, status: 'INVALID_FORMAT' }
            };
        }

        // ── Primary Live Backend Integration Route (Enterprise Backend Gateway) ──
        try {
            const beRes = await this.client.post('/org/integrations/gst/verify', {
                gstin: cleanGstin,
                force_refresh: forceRefresh,
                ...(options?.cabinetId ? { cabinetId: options.cabinetId } : {}),
                ...(options?.source ? { source: options.source } : {}),
            });
            if (beRes.data && beRes.data.data && Array.isArray(beRes.data.data) && beRes.data.data.length > 0) {
                try {
                    localStorage.setItem('scanify_gst_cache_' + cleanGstin, JSON.stringify(beRes.data.data[0]));
                } catch { }
                return beRes.data;
            }
            if (beRes.data) return beRes.data;
        } catch (backendErr) {
            console.warn('[GST Engine] Backend integration route failed:', backendErr?.response?.data?.message || backendErr?.message);
            return {
                STATUS_MESSAGE: 'GATEWAY_ERROR',
                error: backendErr?.response?.data?.message || backendErr?.message || 'GST Gateway verification request failed.',
                data: [],
                rawResponse: backendErr?.response?.data || { error: backendErr?.message }
            };
        }

        return {
            STATUS_MESSAGE: 'GATEWAY_ERROR',
            error: 'No response received from GST Gateway.',
            data: []
        };
    }
};

export default APIbridge;
