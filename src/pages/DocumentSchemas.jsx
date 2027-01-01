import { useState, useEffect } from 'react';
import { Plus, Save, CheckCircle2, Layers, Code, XCircle, AlertTriangle, X, Eye, List, Table, Key, Trash2 } from 'lucide-react';
import APIbridge from '../services/APIbridge';

export default function DocumentSchemas() {
  const [schemas, setSchemas] = useState([]);
  const [loading, setLoading] = useState(true);
  const [selectedSchema, setSelectedSchema] = useState(null);
  const [isEditing, setIsEditing] = useState(false);
  const [activeTab, setActiveTab] = useState('editor'); // 'editor' | 'preview'

  // Center Modal Alert State
  const [modalAlert, setModalAlert] = useState(null);
  const [deleteConfirmSchema, setDeleteConfirmSchema] = useState(null);
  const [deleting, setDeleting] = useState(false);

  // Form State
  const [documentType, setDocumentType] = useState('Invoice');
  const [schemaName, setSchemaName] = useState('Standard Invoice Schema');
  const [description, setDescription] = useState('Universal Schema for processing invoices');
  const [fieldDefinitionsJson, setFieldDefinitionsJson] = useState('{\n  "document_type": "Invoice",\n  "sections": []\n}');

  useEffect(() => {
    fetchSchemas();
  }, []);

  const showAlert = (title, message, type = 'success') => {
    setModalAlert({ title, message, type });
  };

  const closeAlert = () => {
    setModalAlert(null);
  };

  const fetchSchemas = async (preferredId = null) => {
    setLoading(true);
    try {
      const res = await APIbridge.client.get('/schemas');
      if (res.status === 200) {
        const data = res.data;
        setSchemas(data);
        if (data.length > 0) {
          const match = preferredId ? data.find(s => String(s.id) === String(preferredId)) : null;
          selectSchema(match || data[0]);
        } else {
          setSelectedSchema(null);
        }
      }
    } catch (err) {
      console.error('Failed to fetch schemas:', err);
    } finally {
      setLoading(false);
    }
  };

  const selectSchema = (schema) => {
    if (!schema) return;
    setSelectedSchema(schema);
    setDocumentType(schema.document_type || 'Invoice');
    setSchemaName(schema.schema_name || '');
    setDescription(schema.description || '');
    setFieldDefinitionsJson(JSON.stringify(schema.field_definitions, null, 2));
    setIsEditing(false);
  };

  const handleSave = async () => {
    try {
      let parsedDef;
      try {
        parsedDef = JSON.parse(fieldDefinitionsJson);
      } catch (jsonErr) {
        showAlert('Invalid JSON Format', 'The Field Definitions JSON contains syntax errors. Please correct the syntax before saving.', 'error');
        return;
      }

      const payload = {
        document_type: documentType,
        schema_name: schemaName,
        description: description,
        field_definitions: parsedDef,
        created_by_user: 'OrgAdmin'
      };

      const res = await APIbridge.client.post('/schemas', payload);

      if (res.status === 201 || res.status === 200) {
        const savedSchema = res.data;
        showAlert('Schema Saved Successfully', `Document Schema '${schemaName}' for type '${documentType}' has been updated and registered.`, 'success');
        fetchSchemas(savedSchema.id);
      } else {
        const errorText = typeof res.data === 'string' ? res.data : JSON.stringify(res.data);
        console.error('Server error saving schema:', errorText);
        showAlert('Failed to Save Schema', `Server responded with status ${res.status}: ${errorText || 'Unknown error'}`, 'error');
      }
    } catch (err) {
      console.error('Error saving schema:', err);
      const serverMsg = err?.response?.data?.message || err?.response?.data?.error || err.message;
      showAlert('Failed to Save Schema', `Server error: ${serverMsg}`, 'error');
    }
  };

  const handleConfirmDelete = async () => {
    if (!deleteConfirmSchema) return;
    setDeleting(true);
    try {
      await APIbridge.client.delete(`/schemas/${deleteConfirmSchema.id}`);
      const deletedName = deleteConfirmSchema.schema_name;
      setDeleteConfirmSchema(null);
      showAlert('Schema Deleted', `Document Schema '${deletedName}' has been deleted successfully.`, 'success');
      await fetchSchemas();
    } catch (err) {
      console.error('Error deleting schema:', err);
      const serverMsg = err?.response?.data?.message || err?.response?.data?.error || err.message;
      setDeleteConfirmSchema(null);
      showAlert('Failed to Delete Schema', `Server error: ${serverMsg}`, 'error');
    } finally {
      setDeleting(false);
    }
  };

  // Safe JSON parser for visual preview
  const getParsedSchema = () => {
    try {
      return JSON.parse(fieldDefinitionsJson);
    } catch {
      return null;
    }
  };

  const parsedSchema = getParsedSchema();

  return (
    <div className="p-6 max-w-7xl mx-auto space-y-6 relative">
      {/* Center of Page Modal Alert */}
      {modalAlert && (
        <div className="fixed inset-0 z-[200] flex items-center justify-center p-4">
          <div className="absolute inset-0 bg-slate-900/50 backdrop-blur-sm" onClick={closeAlert} />
          <div className="relative z-10 w-full max-w-md bg-white rounded-3xl p-6 shadow-2xl border border-slate-100 space-y-4 animate-scaleUp">
            <div className="flex items-start justify-between">
              <div className="flex items-center space-x-3">
                {modalAlert.type === 'success' && (
                  <div className="p-3 bg-emerald-50 text-emerald-600 rounded-2xl">
                    <CheckCircle2 className="w-6 h-6" />
                  </div>
                )}
                {modalAlert.type === 'error' && (
                  <div className="p-3 bg-rose-50 text-rose-600 rounded-2xl">
                    <XCircle className="w-6 h-6" />
                  </div>
                )}
                {modalAlert.type === 'warning' && (
                  <div className="p-3 bg-amber-50 text-amber-600 rounded-2xl">
                    <AlertTriangle className="w-6 h-6" />
                  </div>
                )}
                <div>
                  <h3 className="text-lg font-bold text-slate-900">{modalAlert.title}</h3>
                  <span className={`text-[10px] font-black uppercase tracking-wider px-2 py-0.5 rounded-full ${
                    modalAlert.type === 'success' ? 'bg-emerald-100 text-emerald-800' : 'bg-rose-100 text-rose-800'
                  }`}>
                    {modalAlert.type}
                  </span>
                </div>
              </div>
              <button onClick={closeAlert} className="p-1 text-slate-400 hover:text-slate-600 rounded-lg">
                <X className="w-5 h-5" />
              </button>
            </div>

            <p className="text-sm text-slate-600 leading-relaxed whitespace-pre-wrap">
              {modalAlert.message}
            </p>

            <div className="pt-2 flex justify-end">
              <button
                onClick={closeAlert}
                className={`px-5 py-2.5 rounded-xl font-semibold text-sm text-white shadow-sm transition ${
                  modalAlert.type === 'success' ? 'bg-emerald-600 hover:bg-emerald-700' : 'bg-slate-900 hover:bg-slate-800'
                }`}
              >
                Okay, Understood
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Delete Confirmation Popup Modal */}
      {deleteConfirmSchema && (
        <div className="fixed inset-0 z-[210] flex items-center justify-center p-4">
          <div className="absolute inset-0 bg-slate-900/50 backdrop-blur-sm" onClick={() => !deleting && setDeleteConfirmSchema(null)} />
          <div className="relative z-10 w-full max-w-md bg-white rounded-3xl p-6 shadow-2xl border border-slate-100 space-y-4">
            <div className="flex items-start justify-between">
              <div className="flex items-center space-x-3">
                <div className="p-3 bg-rose-50 text-rose-600 rounded-2xl">
                  <Trash2 className="w-6 h-6" />
                </div>
                <div>
                  <h3 className="text-lg font-bold text-slate-900">Delete Document Schema?</h3>
                  <span className="text-[10px] font-black uppercase tracking-wider px-2 py-0.5 rounded-full bg-rose-100 text-rose-800">
                    Confirm Delete
                  </span>
                </div>
              </div>
              <button
                onClick={() => !deleting && setDeleteConfirmSchema(null)}
                className="p-1 text-slate-400 hover:text-slate-600 rounded-lg"
                disabled={deleting}
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <p className="text-sm text-slate-600 leading-relaxed">
              Are you sure you want to delete <span className="font-semibold text-slate-900">{deleteConfirmSchema.schema_name}</span> ({deleteConfirmSchema.document_type})? Any cabinets currently linked to this schema will be unlinked.
            </p>

            <div className="pt-2 flex justify-end space-x-3">
              <button
                onClick={() => setDeleteConfirmSchema(null)}
                disabled={deleting}
                className="px-4 py-2.5 rounded-xl font-semibold text-sm text-slate-700 bg-slate-100 hover:bg-slate-200 transition"
              >
                Cancel
              </button>
              <button
                onClick={handleConfirmDelete}
                disabled={deleting}
                className="px-5 py-2.5 rounded-xl font-semibold text-sm text-white bg-rose-600 hover:bg-rose-700 shadow-sm transition disabled:opacity-50"
              >
                {deleting ? 'Deleting...' : 'Yes, Delete'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Header */}
      <div className="flex justify-between items-center bg-white p-6 rounded-2xl shadow-sm border border-slate-200">
        <div>
          <div className="flex items-center space-x-3">
            <div className="p-3 bg-indigo-50 text-indigo-600 rounded-xl">
              <Layers className="w-6 h-6" />
            </div>
            <div>
              <h1 className="text-2xl font-bold text-slate-900">Document Schema Builder</h1>
              <p className="text-sm text-slate-500">Configure global metadata structures, field aliases, and dot-notation paths for all document types</p>
            </div>
          </div>
        </div>

        <button
          onClick={() => {
            setSelectedSchema(null);
            setDocumentType('CustomDocument');
            setSchemaName('New Custom Schema');
            setDescription('New document extraction schema definition');
            setFieldDefinitionsJson('{\n  "document_type": "CustomDocument",\n  "sections": []\n}');
            setIsEditing(true);
          }}
          className="flex items-center space-x-2 px-4 py-2.5 bg-indigo-600 hover:bg-indigo-700 text-white rounded-xl font-medium transition shadow-sm"
        >
          <Plus className="w-4 h-4" />
          <span>Create New Schema</span>
        </button>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Left List of Schemas */}
        <div className="bg-white p-4 rounded-2xl shadow-sm border border-slate-200 space-y-3">
          <h2 className="text-sm font-semibold text-slate-400 uppercase tracking-wider px-2">Configured Schemas</h2>

          {loading ? (
            <div className="p-4 text-center text-slate-400">Loading schemas...</div>
          ) : (
            <div className="space-y-2">
              {schemas.map((s) => (
                <div
                  key={s.id}
                  onClick={() => selectSchema(s)}
                  className={`p-3.5 rounded-xl cursor-pointer transition border ${
                    selectedSchema?.id === s.id
                      ? 'bg-indigo-50 border-indigo-200 text-indigo-900 shadow-sm'
                      : 'hover:bg-slate-50 border-slate-100 text-slate-700'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <div className="font-semibold truncate">{s.document_type}</div>
                    <div className="flex items-center space-x-1.5 shrink-0">
                      <span className="text-xs px-2 py-0.5 rounded-full bg-slate-100 text-slate-600 border border-slate-200 font-mono">
                        {s.org_id ? 'Org Custom' : 'Global Default'}
                      </span>
                      <button
                        type="button"
                        title="Delete Schema"
                        onClick={(e) => {
                          e.stopPropagation();
                          setDeleteConfirmSchema(s);
                        }}
                        className="p-1 text-slate-400 hover:text-rose-600 hover:bg-rose-50 rounded-lg transition"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                  <div className="text-xs text-slate-500 mt-1 truncate">{s.schema_name}</div>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Right Editor Form & Visual Preview */}
        <div className="lg:col-span-2 bg-white p-6 rounded-2xl shadow-sm border border-slate-200 space-y-6">
          <div className="flex justify-between items-center pb-4 border-b border-slate-100">
            <div>
              <h2 className="text-lg font-bold text-slate-900">
                {isEditing ? 'Creating / Editing Schema' : `Schema: ${documentType}`}
              </h2>
              <p className="text-xs text-slate-500">{description}</p>
            </div>

            <div className="flex items-center space-x-3">
              {/* Tab Switcher */}
              <div className="flex bg-slate-100 p-1 rounded-xl">
                <button
                  onClick={() => setActiveTab('editor')}
                  className={`flex items-center space-x-1.5 px-3 py-1.5 rounded-lg text-xs font-bold transition ${
                    activeTab === 'editor' ? 'bg-white text-indigo-600 shadow-sm' : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  <Code className="w-3.5 h-3.5" />
                  <span>JSON Editor</span>
                </button>
                <button
                  onClick={() => setActiveTab('preview')}
                  className={`flex items-center space-x-1.5 px-3 py-1.5 rounded-lg text-xs font-bold transition ${
                    activeTab === 'preview' ? 'bg-white text-indigo-600 shadow-sm' : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  <Eye className="w-3.5 h-3.5" />
                  <span>Visual Preview</span>
                </button>
              </div>

              <button
                onClick={handleSave}
                className="flex items-center space-x-2 px-5 py-2.5 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl font-medium transition shadow-sm"
              >
                <Save className="w-4 h-4" />
                <span>Save Schema</span>
              </button>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1">Document Type</label>
              <input
                type="text"
                value={documentType}
                onChange={(e) => setDocumentType(e.target.value)}
                className="w-full px-3 py-2 border border-slate-200 rounded-xl focus:ring-2 focus:ring-indigo-500 focus:outline-none text-sm"
                placeholder="e.g. Invoice, PurchaseOrder, Contract"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1">Schema Name</label>
              <input
                type="text"
                value={schemaName}
                onChange={(e) => setSchemaName(e.target.value)}
                className="w-full px-3 py-2 border border-slate-200 rounded-xl focus:ring-2 focus:ring-indigo-500 focus:outline-none text-sm"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-600 mb-1">Description</label>
            <input
              type="text"
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              className="w-full px-3 py-2 border border-slate-200 rounded-xl focus:ring-2 focus:ring-indigo-500 focus:outline-none text-sm"
            />
          </div>

          {activeTab === 'editor' ? (
            <div>
              <div className="flex justify-between items-center mb-1">
                <label className="block text-xs font-semibold text-slate-600">Field Definitions & Dot-Notation Paths (JSON)</label>
                <span className="text-xs text-indigo-600 font-mono">schema_definition.json</span>
              </div>
              <textarea
                rows={16}
                value={fieldDefinitionsJson}
                onChange={(e) => setFieldDefinitionsJson(e.target.value)}
                className="w-full font-mono text-xs p-4 bg-slate-900 text-slate-100 rounded-xl focus:ring-2 focus:ring-indigo-500 focus:outline-none border border-slate-800"
              />
            </div>
          ) : (
            <div className="space-y-6 pt-2">
              {!parsedSchema || !parsedSchema.sections ? (
                <div className="p-8 text-center bg-slate-50 border border-slate-200 rounded-2xl text-slate-400 text-sm">
                  Invalid JSON structure. Please correct the JSON in the editor tab to view live preview.
                </div>
              ) : (
                <div className="space-y-6">
                  {parsedSchema.sections.map((sec, idx) => (
                    <div key={idx} className="border border-slate-200 rounded-2xl p-5 bg-slate-50/50 space-y-4">
                      <div className="flex items-center justify-between border-b border-slate-200 pb-3">
                        <div className="flex items-center space-x-2">
                          {sec.section_type === 'scalar' && <List className="w-4 h-4 text-indigo-600" />}
                          {sec.section_type === 'object' && <Layers className="w-4 h-4 text-indigo-600" />}
                          {sec.section_type === 'table' && <Table className="w-4 h-4 text-indigo-600" />}
                          <h4 className="font-bold text-slate-900 text-sm">{sec.section_name}</h4>
                        </div>
                        <span className="text-[10px] font-black uppercase tracking-wider px-2.5 py-1 rounded-full bg-indigo-50 text-indigo-700 border border-indigo-100">
                          {sec.section_type}
                        </span>
                      </div>

                      <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                        {sec.fields?.map((f, fIdx) => (
                          <div key={fIdx} className="bg-white p-3 rounded-xl border border-slate-200 text-xs space-y-1 shadow-2xs">
                            <div className="flex justify-between items-center font-bold text-slate-800">
                              <span className="flex items-center space-x-1">
                                {f.is_identifier && <Key className="w-3 h-3 text-amber-500 inline" />}
                                <span>{f.field_key}</span>
                              </span>
                              <span className="text-[10px] font-mono text-slate-400 bg-slate-100 px-1.5 py-0.5 rounded">
                                {f.data_type}
                              </span>
                            </div>
                            <div className="text-[11px] font-mono text-indigo-600 truncate">
                              Path: {f.field_path}
                            </div>
                            {f.aliases && f.aliases.length > 0 && (
                              <div className="flex flex-wrap gap-1 pt-1">
                                {f.aliases.map((al, aIdx) => (
                                  <span key={aIdx} className="text-[9px] bg-slate-100 text-slate-500 px-1.5 py-0.5 rounded border border-slate-200">
                                    alias: {al}
                                  </span>
                                ))}
                              </div>
                            )}
                          </div>
                        ))}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
