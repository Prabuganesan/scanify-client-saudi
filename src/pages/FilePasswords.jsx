import React, { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { Plus, Upload, Search, Filter, Edit2, X, Trash2, Eye, EyeOff, ChevronLeft, Mail } from 'lucide-react';
import APIbridge from '../services/APIbridge';

const { client } = APIbridge;

const FilePasswords = () => {
  const navigate = useNavigate();
  const [passwords, setPasswords] = useState([]);
  const [loading, setLoading] = useState(false);
  const [search, setSearch] = useState('');
  const [currentPage, setCurrentPage] = useState(1);
  const itemsPerPage = 20;
  
  const [showAddModal, setShowAddModal] = useState(false);
  const [showUploadModal, setShowUploadModal] = useState(false);
  const [showEditModal, setShowEditModal] = useState(false);
  const [showDeleteModal, setShowDeleteModal] = useState(false);
  const [editingItem, setEditingItem] = useState(null);
  const [deletingItemId, setDeletingItemId] = useState(null);
  
  const [showTablePasswords, setShowTablePasswords] = useState({});
  const [showModalPasswords, setShowModalPasswords] = useState({});

  const totalPages = Math.ceil(passwords.length / itemsPerPage) || 1;
  const currentPasswords = passwords.slice((currentPage - 1) * itemsPerPage, currentPage * itemsPerPage);

  // Form states
  const [vendorName, setVendorName] = useState('');
  const [vendorPassword, setVendorPassword] = useState('');
  const [vendorPasswords, setVendorPasswords] = useState([{ id: null, value: '' }]);
  const [file, setFile] = useState(null);

  const fetchPasswords = async () => {
    setLoading(true);
    try {
      const res = await client.get(`/file-passwords?search=${search}`);
      const rawData = res.data.data || [];
      const grouped = rawData.reduce((acc, curr) => {
        const key = curr.vendor_id;
        if (!acc[key]) {
          acc[key] = {
            id: curr.vendor_id, // Use vendor_id as unique key for the group
            vendor_id: curr.vendor_id,
            vendor_name: curr.vendor_name,
            passwords: [], // Array to store multiple passwords
            created_at: curr.created_at,
            created_by: curr.created_by,
          };
        }
        acc[key].passwords.push({ id: curr.id, password: curr.password });
        return acc;
      }, {});
      setPasswords(Object.values(grouped));
    } catch (e) {
      console.error(e);
    }
    setLoading(false);
  };

  useEffect(() => {
    fetchPasswords();
  }, [search]);

  const handleAdd = async () => {
    if (!vendorName) return;
    const validPasswords = vendorPasswords.filter(p => p.value.trim() !== '');
    if (validPasswords.length === 0) return;
    
    try {
      for (const pw of validPasswords) {
        await client.post('/file-passwords', { vendor_name: vendorName, password: pw.value.trim() });
      }
      setShowAddModal(false);
      setVendorName('');
      setVendorPasswords([{ id: null, value: '' }]);
      fetchPasswords();
    } catch (e) {
      alert(e.response?.data?.message || 'Failed to add password');
    }
  };

  const handleEdit = async () => {
    if (!editingItem || !vendorName) return;
    try {
      const existingIds = editingItem.passwords.map(p => p.id);
      const currentIds = vendorPasswords.filter(p => p.id !== null).map(p => p.id);
      
      // Find deleted
      const deletedIds = existingIds.filter(id => !currentIds.includes(id));
      for (const id of deletedIds) {
        await client.post(`/file-passwords/${id}/deactivate`);
      }

      for (const pw of vendorPasswords) {
        const val = pw.value.trim();
        if (!val) continue;

        if (pw.id) {
          // Update if changed
          const existing = editingItem.passwords.find(p => p.id === pw.id);
          if (existing && existing.password !== val) {
            await client.put(`/file-passwords/${pw.id}`, { vendor_name: vendorName, password: val });
          }
        } else {
          // Create new
          await client.post('/file-passwords', { vendor_name: vendorName, password: val });
        }
      }

      setShowEditModal(false);
      setEditingItem(null);
      setVendorName('');
      setVendorPasswords([{ id: null, value: '' }]);
      fetchPasswords();
    } catch (e) {
      alert(e.response?.data?.message || 'Failed to update password');
    }
  };

  const openEdit = (pwGroup) => {
    setEditingItem(pwGroup);
    setVendorName(pwGroup.vendor_name || '');
    const pws = [];
    if (pwGroup.passwords && pwGroup.passwords.length > 0) {
      pwGroup.passwords.forEach((p) => {
        pws.push({ id: p.id, value: p.password });
      });
    } else {
      pws.push({ id: null, value: '' });
    }
    setVendorPasswords(pws);
    setShowEditModal(true);
    setShowModalPasswords({});
  };

  const handleUpload = async () => {
    if (!file) return;
    const formData = new FormData();
    formData.append('file', file);
    try {
      await client.post('/file-passwords/upload', formData, {
        headers: { 'Content-Type': 'multipart/form-data' }
      });
      setShowUploadModal(false);
      setFile(null);
      fetchPasswords();
    } catch (e) {
      alert(e.response?.data?.message || 'Upload failed');
    }
  };

  const confirmDelete = (pwGroup) => {
    setDeletingItemId(pwGroup);
    setShowDeleteModal(true);
  };

  const handleDelete = async () => {
    if (!deletingItemId || !deletingItemId.passwords) return;
    try {
      for (const p of deletingItemId.passwords) {
        await client.post(`/file-passwords/${p.id}/deactivate`);
      }
      setShowDeleteModal(false);
      setDeletingItemId(null);
      fetchPasswords();
    } catch (e) {
      alert(e.response?.data?.message || 'Error deleting password');
    }
  };

  const toggleTablePassword = (id) => {
    setShowTablePasswords(prev => ({ ...prev, [id]: !prev[id] }));
  };

  const toggleModalPassword = (index) => {
    setShowModalPasswords(prev => ({ ...prev, [index]: !prev[index] }));
  };

  // Remove padding from main.scanify-content to make it full screen
  useEffect(() => {
    const main = document.querySelector('.scanify-content');
    if (main) {
      const originalPadding = main.style.padding;
      main.style.padding = '0';
      return () => {
        main.style.padding = originalPadding;
      };
    }
  }, []);

  return (
    <div className="absolute inset-0 flex flex-col bg-white overflow-hidden">
      {/* Header */}
      <div className="px-6 py-5 border-b border-slate-200 bg-white flex items-center justify-between gap-4 flex-shrink-0 relative z-30 shadow-sm">
        <div className="flex items-center gap-2 text-sm font-bold text-slate-500">
          <button 
            onClick={() => navigate('/email-processor')}
            className="hover:text-slate-800 transition-colors flex items-center gap-1.5 focus:outline-none"
          >
            <Mail size={16} /> Email Processor
          </button>
          <span className="text-slate-300 mx-1">/</span>
          <span className="text-lg font-black text-slate-900">File Passwords</span>
        </div>
        
        <div className="flex flex-wrap items-center gap-2 flex-shrink-0">
          <div className="flex items-center gap-3">
            <button 
              onClick={() => {
                setVendorName('');
                setVendorPasswords([{ id: null, value: '' }]);
                setShowModalPasswords({});
                setShowAddModal(true);
              }}
              className="flex items-center justify-center gap-2 px-4 h-10 bg-primary-800 text-white rounded-xl text-sm font-bold shadow-sm hover:bg-primary-900 transition-colors flex-shrink-0"
            >
              <Plus size={16} /> Add Password
            </button>
            <button 
              onClick={() => {
                setFile(null);
                setShowUploadModal(true);
              }}
              className="flex items-center justify-center gap-2 px-4 h-10 bg-white border border-slate-200 rounded-xl text-sm font-bold text-slate-700 hover:bg-slate-50 hover:text-slate-900 transition-colors shadow-sm flex-shrink-0"
            >
              <Upload size={16} /> Upload Excel
            </button>
          </div>
          
          <div className="w-px h-8 bg-slate-200 hidden md:block"></div>
          
          <div className="relative group flex-shrink-0">
            <Search size={16} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400 group-focus-within:text-primary-500 transition-colors" />
            <input 
              type="text" 
              placeholder="Search..." 
              value={search}
              onChange={e => { setSearch(e.target.value); setCurrentPage(1); }}
              className="w-[200px] xl:w-64 h-10 pl-10 pr-4 bg-slate-50 hover:bg-slate-100 focus:bg-white border border-slate-200 rounded-xl text-sm outline-none focus:ring-2 focus:ring-primary-500/20 focus:border-primary-500 transition-all font-semibold placeholder:font-medium placeholder:text-slate-400"
            />
          </div>
        </div>
      </div>

      {/* Table Area */}
      <div className="flex-1 min-h-0 flex flex-col overflow-hidden bg-white border-t border-slate-200">
        <div className="flex-1 overflow-auto">
          <table className="w-full text-left border-collapse min-w-[800px]">
            <thead className="bg-slate-50 sticky top-0 z-10 border-b border-slate-200">
              <tr>
                <th className="px-4 py-1.5 text-[11px] font-bold text-slate-500 uppercase tracking-wider">Vendor Name</th>
                <th className="px-4 py-1.5 text-[11px] font-bold text-slate-500 uppercase tracking-wider">Passwords</th>
                <th className="px-4 py-1.5 text-[11px] font-bold text-slate-500 uppercase tracking-wider">Created By</th>
                <th className="px-4 py-1.5 text-[11px] font-bold text-slate-500 uppercase tracking-wider">Created On</th>
                <th className="px-4 py-1.5 text-[11px] font-bold text-slate-500 uppercase tracking-wider w-24">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {loading ? (
                <tr>
                  <td colSpan="5" className="px-6 py-8 text-center text-slate-500">Loading...</td>
                </tr>
              ) : currentPasswords.length === 0 ? (
                <tr>
                  <td colSpan="5" className="px-6 py-8 text-center text-slate-500">No passwords found</td>
                </tr>
              ) : (
                currentPasswords.map((pw, i) => (
                  <tr key={pw.id || i} className="hover:bg-slate-50/70 cursor-pointer transition-colors group">
                    <td className="px-4 py-1.5 text-sm font-medium text-slate-700">{pw.vendor_name?.toUpperCase() || ''}</td>
                    <td className="px-4 py-1.5 text-sm font-medium text-slate-700">
                      <div className="flex flex-wrap items-center gap-2">
                        {pw.passwords.map((p, idx) => (
                          <div key={p.id} className="flex items-center gap-1.5 bg-slate-50 border border-slate-100 px-2 py-0.5 rounded">
                            <span className="font-mono text-xs">{showTablePasswords[p.id] ? p.password : '••••••••'}</span>
                            <button onClick={() => toggleTablePassword(p.id)} className="text-slate-400 hover:text-slate-600 focus:outline-none ml-0.5">
                              {showTablePasswords[p.id] ? <EyeOff size={12} /> : <Eye size={12} />}
                            </button>
                          </div>
                        ))}
                      </div>
                    </td>
                    <td className="px-4 py-1.5 text-sm font-medium text-slate-600">{pw.created_by || 'Admin'}</td>
                    <td className="px-4 py-1.5 text-sm font-medium text-slate-600">{pw.created_at ? new Date(pw.created_at).toLocaleString() : ''}</td>
                    <td className="px-4 py-1.5 text-center">
                      <div className="flex items-center gap-2 opacity-0 group-hover:opacity-100 transition-opacity">
                        <button onClick={() => openEdit(pw)} className="p-1.5 text-slate-400 hover:text-slate-800 hover:bg-slate-100 rounded transition-colors" title="Edit">
                          <Edit2 size={16} />
                        </button>
                        <button onClick={() => confirmDelete(pw)} className="p-1.5 text-rose-400 hover:text-rose-600 hover:bg-rose-50 rounded transition-colors" title="Delete">
                          <Trash2 size={16} />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
          </div>
          
          {/* Pagination */}
          <div className="p-3 border-t border-slate-200 flex items-center justify-between bg-slate-50 text-xs font-bold text-slate-500 flex-shrink-0">
            <div className="pl-2">Showing {passwords.length} records</div>
            {totalPages > 1 && (
              <div className="flex items-center gap-1 pr-2">
                <button 
                  disabled={currentPage <= 1} 
                  onClick={() => setCurrentPage(p => Math.max(1, p - 1))} 
                  className="px-3 py-1.5 border border-slate-200 bg-white rounded-md hover:bg-slate-50 disabled:opacity-50 transition-colors"
                >
                  Prev
                </button>
                <span className="px-3 text-slate-600">Page {currentPage} of {totalPages}</span>
                <button 
                  disabled={currentPage >= totalPages} 
                  onClick={() => setCurrentPage(p => Math.min(totalPages, p + 1))} 
                  className="px-3 py-1.5 border border-slate-200 bg-white rounded-md hover:bg-slate-50 disabled:opacity-50 transition-colors"
                >
                  Next
                </button>
              </div>
            )}
          </div>
        </div>

      {/* Add Modal */}
      {showAddModal && (
        <div className="fixed inset-0 z-[200] flex items-center justify-center bg-slate-900/40 backdrop-blur-sm p-4">
          <div className="relative z-10 w-full max-w-[420px] rounded-2xl border border-slate-200 bg-white shadow-2xl shadow-black/40 overflow-hidden animate-in fade-in zoom-in-95 duration-200">
            <div className="bg-primary-800 px-6 py-4 flex items-center justify-between text-white">
              <h3 className="text-base font-bold tracking-wide">Add Password</h3>
              <button onClick={() => setShowAddModal(false)} className="text-white/80 hover:text-white transition-colors">
                <X size={18} />
              </button>
            </div>
            <div className="px-6 py-6 space-y-4 max-h-[70vh] overflow-y-auto">
              <div className="flex flex-col gap-1.5">
                <label className="text-[11px] font-bold text-slate-500 uppercase tracking-wider">Vendor Name</label>
                <input 
                  type="text"
                  placeholder="Enter vendor name..."
                  value={vendorName}
                  onChange={e => setVendorName(e.target.value)}
                  className="w-full h-10 px-3 border border-slate-200 bg-slate-50 focus:bg-white focus:ring-2 focus:ring-primary-800/20 focus:border-primary-800 rounded-lg text-sm font-medium transition-all outline-none"
                />
              </div>
              
              <div className="space-y-3">
                {vendorPasswords.map((pw, index) => (
                  <div key={index} className="flex flex-col gap-1.5 animate-in fade-in slide-in-from-top-2 duration-200">
                    <label className="text-[11px] font-bold text-slate-500 uppercase tracking-wider">Password {index + 1}</label>
                    <div className="flex items-center gap-2">
                      <div className="relative flex-1">
                        <input 
                          type={showModalPasswords[index] ? 'text' : 'password'}
                          placeholder={`Enter password ${index + 1}...`}
                          value={pw.value}
                          onChange={e => {
                            const newPws = [...vendorPasswords];
                            newPws[index].value = e.target.value;
                            setVendorPasswords(newPws);
                          }}
                          className="w-full h-10 pl-3 pr-10 border border-slate-200 bg-slate-50 focus:bg-white focus:ring-2 focus:ring-primary-800/20 focus:border-primary-800 rounded-lg text-sm font-medium transition-all outline-none"
                        />
                        <button type="button" onClick={() => toggleModalPassword(index)} className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 focus:outline-none">
                          {showModalPasswords[index] ? <EyeOff size={14} /> : <Eye size={14} />}
                        </button>
                      </div>
                      {vendorPasswords.length > 1 && (
                        <button type="button" onClick={() => {
                          const newPws = [...vendorPasswords];
                          newPws.splice(index, 1);
                          setVendorPasswords(newPws);
                        }} className="h-10 w-10 flex-shrink-0 flex items-center justify-center rounded-lg bg-slate-50 hover:bg-rose-50 text-slate-400 hover:text-rose-500 transition-colors border border-slate-200 focus:outline-none" title="Remove Password">
                          <Trash2 size={14} />
                        </button>
                      )}
                    </div>
                  </div>
                ))}
                
                <button type="button" onClick={() => setVendorPasswords([...vendorPasswords, { id: null, value: '' }])} className="w-full h-10 mt-1 border border-dashed border-slate-300 rounded-lg flex items-center justify-center gap-2 text-[13px] font-bold text-slate-500 hover:text-primary-800 hover:bg-primary-800/5 hover:border-primary-800/30 transition-all outline-none">
                  <Plus size={14} /> Add Another Password
                </button>
              </div>
            </div>
            <div className="px-6 pb-6 pt-2">
              <div className="flex justify-end gap-3">
                <button onClick={() => setShowAddModal(false)} className="h-10 rounded-lg px-4 text-[13px] font-bold text-slate-700 bg-slate-100 hover:bg-slate-200 transition-colors">
                  Cancel
                </button>
                <button onClick={handleAdd} className="h-10 rounded-lg px-4 text-[13px] font-bold text-white bg-primary-800 hover:bg-primary-900 transition-colors shadow-sm">
                  Save Password
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Edit Modal */}
      {showEditModal && (
        <div className="fixed inset-0 z-[200] flex items-center justify-center bg-slate-900/40 backdrop-blur-sm p-4">
          <div className="relative z-10 w-full max-w-[420px] rounded-2xl border border-slate-200 bg-white shadow-2xl shadow-black/40 overflow-hidden animate-in fade-in zoom-in-95 duration-200">
            <div className="bg-primary-800 px-6 py-4 flex items-center justify-between text-white">
              <h3 className="text-base font-bold tracking-wide">Edit Vendor</h3>
              <button onClick={() => setShowEditModal(false)} className="text-white/80 hover:text-white transition-colors">
                <X size={18} />
              </button>
            </div>
            <div className="px-6 py-6 space-y-4 max-h-[70vh] overflow-y-auto">
              <div className="flex flex-col gap-1.5">
                <label className="text-[11px] font-bold text-slate-500 uppercase tracking-wider">Vendor Name</label>
                <input 
                  type="text"
                  value={vendorName}
                  onChange={e => setVendorName(e.target.value)}
                  className="w-full h-10 px-3 border border-slate-200 bg-slate-50 focus:bg-white focus:ring-2 focus:ring-primary-800/20 focus:border-primary-800 rounded-lg text-sm font-medium transition-all outline-none uppercase"
                />
              </div>
              <div className="space-y-3">
                {vendorPasswords.map((pw, index) => (
                  <div key={index} className="flex flex-col gap-1.5 animate-in fade-in slide-in-from-top-2 duration-200">
                    <label className="text-[11px] font-bold text-slate-500 uppercase tracking-wider">Password {index + 1}</label>
                    <div className="flex items-center gap-2">
                      <div className="relative flex-1">
                        <input 
                          type={showModalPasswords[index] ? 'text' : 'password'}
                          value={pw.value}
                          placeholder={`Enter password ${index + 1}...`}
                          onChange={e => {
                            const newPws = [...vendorPasswords];
                            newPws[index].value = e.target.value;
                            setVendorPasswords(newPws);
                          }}
                          className="w-full h-10 pl-3 pr-10 border border-slate-200 bg-slate-50 focus:bg-white focus:ring-2 focus:ring-primary-800/20 focus:border-primary-800 rounded-lg text-sm font-medium transition-all outline-none"
                        />
                        <button type="button" onClick={() => toggleModalPassword(index)} className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 focus:outline-none">
                          {showModalPasswords[index] ? <EyeOff size={14} /> : <Eye size={14} />}
                        </button>
                      </div>
                      {vendorPasswords.length > 1 && (
                        <button type="button" onClick={() => {
                          const newPws = [...vendorPasswords];
                          newPws.splice(index, 1);
                          setVendorPasswords(newPws);
                        }} className="h-10 w-10 flex-shrink-0 flex items-center justify-center rounded-lg bg-slate-50 hover:bg-rose-50 text-slate-400 hover:text-rose-500 transition-colors border border-slate-200 focus:outline-none" title="Remove Password">
                          <Trash2 size={14} />
                        </button>
                      )}
                    </div>
                  </div>
                ))}
                
                <button type="button" onClick={() => setVendorPasswords([...vendorPasswords, { id: null, value: '' }])} className="w-full h-10 mt-1 border border-dashed border-slate-300 rounded-lg flex items-center justify-center gap-2 text-[13px] font-bold text-slate-500 hover:text-primary-800 hover:bg-primary-800/5 hover:border-primary-800/30 transition-all outline-none">
                  <Plus size={14} /> Add Another Password
                </button>
              </div>
            </div>
            <div className="px-6 pb-6 pt-2">
              <div className="flex justify-end gap-3">
                <button onClick={() => setShowEditModal(false)} className="h-10 rounded-lg px-4 text-[13px] font-bold text-slate-700 bg-slate-100 hover:bg-slate-200 transition-colors">
                  Cancel
                </button>
                <button onClick={handleEdit} className="h-10 rounded-lg px-4 text-[13px] font-bold text-white bg-primary-800 hover:bg-primary-900 transition-colors shadow-sm">
                  Update Vendor
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Upload Modal */}
      {showUploadModal && (
        <div className="fixed inset-0 z-[200] flex items-center justify-center bg-slate-900/40 backdrop-blur-sm p-4">
          <div className="relative z-10 w-full max-w-[420px] rounded-2xl border border-slate-200 bg-white shadow-2xl shadow-black/40 overflow-hidden animate-in fade-in zoom-in-95 duration-200">
            <div className="bg-primary-800 px-6 py-4 flex items-center justify-between text-white">
              <h3 className="text-base font-bold tracking-wide">Upload Excel File</h3>
              <button onClick={() => setShowUploadModal(false)} className="text-white/80 hover:text-white transition-colors">
                <X size={18} />
              </button>
            </div>
            <div className="px-6 py-6">
              <div className="flex flex-col gap-1.5 mb-5">
                <label className="text-[11px] font-bold text-slate-500 uppercase tracking-wider">Select File</label>
                <div className="flex items-center w-full">
                  <label className="bg-[#f8fafc] border border-slate-300 border-r-0 rounded-l-lg px-4 h-10 flex items-center text-[13px] font-medium text-slate-600 cursor-pointer hover:bg-slate-100 transition-colors">
                    Choose File
                    <input 
                      type="file" 
                      accept=".xlsx,.xls" 
                      onChange={e => setFile(e.target.files[0])} 
                      className="hidden" 
                    />
                  </label>
                  <div className="border border-slate-300 rounded-r-lg px-4 h-10 flex items-center text-[13px] text-slate-400 bg-white flex-1 truncate">
                    {file ? file.name : 'No file chosen'}
                  </div>
                </div>
              </div>
              <p className="text-[13px] text-slate-500 leading-relaxed mb-2">
                The first column should contain Password and the second column Vendor Name.
              </p>
            </div>
            <div className="px-6 pb-6 pt-2">
              <div className="flex justify-end gap-3">
                <button onClick={() => setShowUploadModal(false)} className="h-10 rounded-lg px-4 text-[13px] font-bold text-slate-700 bg-slate-100 hover:bg-slate-200 transition-colors">
                  Cancel
                </button>
                <button onClick={handleUpload} disabled={!file} className="h-10 rounded-lg px-4 text-[13px] font-bold text-white bg-primary-800 hover:bg-primary-900 disabled:opacity-50 transition-colors shadow-sm">
                  Upload File
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
      {/* Delete Modal */}
      {showDeleteModal && (
        <div className="fixed inset-0 z-[200] flex items-center justify-center bg-slate-900/40 backdrop-blur-sm p-4">
          <div className="relative z-10 w-full max-w-[420px] rounded-2xl border border-slate-200 bg-white shadow-2xl shadow-black/40 overflow-hidden animate-in fade-in zoom-in-95 duration-200">
            <div className="px-6 pt-6 pb-4">
              <div className="flex items-center justify-between mb-3">
                <span className="text-xs font-bold text-rose-500 tracking-[0.15em] uppercase">Confirmation</span>
                <button 
                  onClick={() => setShowDeleteModal(false)} 
                  className="w-8 h-8 flex items-center justify-center rounded-full border border-slate-200 text-slate-500 hover:bg-slate-50 transition-colors"
                >
                  <X size={16} />
                </button>
              </div>
              <h3 className="text-xl font-bold text-slate-800 mb-3">Delete vendor password?</h3>
              <p className="text-[14px] text-slate-500 leading-relaxed">
                Are you sure you want to delete this vendor password? This action cannot be undone.
              </p>
            </div>
            <div className="px-6 py-4 border-t border-slate-100 bg-white">
              <div className="flex justify-end gap-3">
                <button 
                  onClick={() => setShowDeleteModal(false)} 
                  className="h-10 rounded-lg px-5 text-[14px] font-semibold text-slate-700 bg-white border border-slate-200 hover:bg-slate-50 transition-colors"
                >
                  Cancel
                </button>
                <button 
                  onClick={handleDelete} 
                  className="h-10 rounded-lg px-5 text-[14px] font-semibold text-white bg-[#f43f5e] hover:bg-[#e11d48] transition-colors shadow-sm"
                >
                  Delete
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default FilePasswords;
