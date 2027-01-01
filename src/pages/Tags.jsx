import { useEffect, useState, useRef } from 'react';
import { FileText, Hash, Plus, Search, Trash2, X, MoreVertical, Tag as TagIcon, ExternalLink, Edit3, Palette } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import APIbridge from '../services/APIbridge';
import ConfirmDialog from '../components/common/ConfirmDialog';

const Tags = () => {
  const navigate = useNavigate();
  const [tags, setTags] = useState([]);
  const [newTag, setNewTag] = useState('');
  const [newColour, setNewColour] = useState('#4f46e5');
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [deletingTag, setDeletingTag] = useState('');
  const [searchQuery, setSearchQuery] = useState('');
  const [activeTab, setActiveTab] = useState('all'); // 'all', 'with_docs', 'unused'
  const [deleteConfirmTag, setDeleteConfirmTag] = useState(null);
  const [showCreateModal, setShowCreateModal] = useState(false);
  const [editingTag, setEditingTag] = useState(null); // { name, tag_name, colour, description }
  const [editName, setEditName] = useState('');
  const [editColour, setEditColour] = useState('#4f46e5');
  const [openMenuTagName, setOpenMenuTagName] = useState(null);
  const menuRef = useRef(null);

  const loadTags = async () => {
    setLoading(true);
    try {
      const rows = await APIbridge.callMethod('tags.list');
      setTags(Array.isArray(rows) ? rows : []);
    } catch (error) {
      console.error('Failed to load tags', error);
      setTags([]);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadTags();
  }, []);

  // Close dropdown menu on click outside
  useEffect(() => {
    const handleClickOutside = (e) => {
      if (menuRef.current && !menuRef.current.contains(e.target)) {
        setOpenMenuTagName(null);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  const addTag = async () => {
    if (!newTag.trim()) return;
    setSubmitting(true);
    try {
      await APIbridge.callMethod('tags.create', {
        tag_name: newTag.trim(),
        colour: newColour,
        description: '',
      });
      await loadTags();
      setNewTag('');
      setShowCreateModal(false);
    } catch (error) {
      console.error('Failed to create tag', error);
      alert('Failed to create tag.');
    } finally {
      setSubmitting(false);
    }
  };

  const openEditModal = (tag) => {
    const tagName = tag.tag_name || tag.name;
    setEditingTag(tag);
    setEditName(tagName);
    setEditColour(tag.colour || '#4f46e5');
    setOpenMenuTagName(null);
  };

  const saveEditTag = async () => {
    if (!editName.trim()) return;
    setSubmitting(true);
    try {
      const oldName = editingTag.tag_name || editingTag.name;
      await APIbridge.callMethod('tags.create', {
        tag_name: editName.trim(),
        colour: editColour,
        description: editingTag.description || '',
      });
      if (oldName !== editName.trim()) {
        await APIbridge.callMethod('tags.delete', { name: oldName });
      }
      await loadTags();
      setEditingTag(null);
    } catch (error) {
      console.error('Failed to edit tag', error);
      alert('Failed to update tag.');
    } finally {
      setSubmitting(false);
    }
  };

  const removeTag = async () => {
    const name = deleteConfirmTag;
    if (!name) return;
    setDeletingTag(name);
    setDeleteConfirmTag(null);
    try {
      await APIbridge.callMethod('tags.delete', { name });
      await loadTags();
    } catch (error) {
      console.error('Failed to delete tag', error);
      alert('Failed to delete tag.');
    } finally {
      setDeletingTag('');
    }
  };

  const updateTagColour = async (tag, colour) => {
    try {
      await APIbridge.callMethod('tags.create', {
        tag_name: tag.tag_name || tag.name,
        colour: colour,
        description: tag.description || '',
      });
      await loadTags();
      setOpenMenuTagName(null);
    } catch (error) {
      console.error('Failed to update tag colour', error);
      alert('Failed to update tag colour.');
    }
  };

  const filteredTags = tags.filter(tag => {
    const tagName = (tag.tag_name || tag.name || '').toLowerCase();
    const matchesSearch = tagName.includes(searchQuery.toLowerCase());
    const docCount = Number(tag.doc_count || 0);

    if (!matchesSearch) return false;
    if (activeTab === 'with_docs') return docCount > 0;
    if (activeTab === 'unused') return docCount === 0;
    return true;
  });

  const withDocsCount = tags.filter(t => Number(t.doc_count || 0) > 0).length;
  const unusedCount = tags.filter(t => Number(t.doc_count || 0) === 0).length;

  return (
    <div className="space-y-6 w-full max-w-full mx-auto pb-12">
      {/* Header Bar */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-2xl bg-indigo-500/10 text-indigo-600 flex items-center justify-center font-bold shadow-xs">
              <TagIcon size={20} />
            </div>
            <div>
              <h1 className="text-2xl font-black text-slate-800 tracking-tight">Tag Library</h1>
              <p className="text-slate-500 text-xs font-semibold mt-0.5">Manage, filter, and organize your document tags.</p>
            </div>
          </div>
        </div>

        <div className="flex items-center gap-3">
          <div className="hidden sm:inline-flex items-center gap-2 px-3.5 py-2 bg-white rounded-xl border border-slate-200/80 shadow-xs text-xs font-bold text-slate-600">
            <Hash size={14} className="text-indigo-500" />
            <span>{tags.length} Total Tags</span>
          </div>
          <button
            onClick={() => setShowCreateModal(true)}
            className="px-5 py-2.5 bg-gradient-to-r from-indigo-600 to-violet-600 hover:from-indigo-700 hover:to-violet-700 text-white text-xs font-extrabold rounded-xl transition-all flex items-center gap-2 shadow-md shadow-indigo-500/25 active:scale-[0.98]"
          >
            <Plus size={16} strokeWidth={2.5} />
            <span>Create Tag</span>
          </button>
        </div>
      </div>

      {/* Delete Confirmation Modal */}
      <ConfirmDialog
        open={!!deleteConfirmTag}
        title="Delete Tag?"
        message={`Are you sure you want to delete the tag "${deleteConfirmTag}"? This will also remove it from tagged documents.`}
        confirmLabel="Delete Tag"
        cancelLabel="Cancel"
        tone="rose"
        onCancel={() => setDeleteConfirmTag(null)}
        onConfirm={removeTag}
      />

      {/* Create Tag Modal */}
      {showCreateModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 backdrop-blur-xs p-4 animate-in fade-in duration-150">
          <div className="bg-white rounded-2xl border border-slate-200 shadow-xl max-w-md w-full p-6 space-y-5">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2.5">
                <div className="w-8 h-8 rounded-lg bg-primary-50 text-primary-600 flex items-center justify-center">
                  <Hash size={16} />
                </div>
                <h2 className="text-base font-black text-slate-800">Create New Tag</h2>
              </div>
              <button
                onClick={() => setShowCreateModal(false)}
                className="p-1.5 rounded-lg text-slate-400 hover:text-slate-600 hover:bg-slate-100"
              >
                <X size={16} />
              </button>
            </div>

            <div className="space-y-4">
              <div>
                <label className="block text-xs font-bold text-slate-600 mb-1.5 uppercase tracking-wider">Tag Name</label>
                <input
                  type="text"
                  value={newTag}
                  onChange={e => setNewTag(e.target.value)}
                  onKeyDown={e => e.key === 'Enter' && !submitting && addTag()}
                  placeholder="e.g. Vendor-2026, Urgent, Verified"
                  autoFocus
                  className="w-full text-xs font-bold text-slate-800 outline-none placeholder:text-slate-400 bg-slate-50 border border-slate-200 rounded-xl px-3.5 py-2.5 transition-all focus:bg-white focus:border-primary-400 focus:ring-2 focus:ring-primary-400/20"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-600 mb-1.5 uppercase tracking-wider">Tag Color</label>
                <div className="flex items-center gap-3 bg-slate-50 border border-slate-200 rounded-xl p-2">
                  <input
                    type="color"
                    value={newColour}
                    onChange={e => setNewColour(e.target.value)}
                    className="w-8 h-8 rounded-lg border-0 cursor-pointer bg-transparent p-0 flex-shrink-0"
                  />
                  <span className="text-xs font-bold font-mono text-slate-700 uppercase">{newColour}</span>
                </div>
              </div>
            </div>

            <div className="flex items-center justify-end gap-2.5 pt-2">
              <button
                onClick={() => setShowCreateModal(false)}
                className="px-4 py-2.5 bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-bold rounded-xl transition-colors"
              >
                Cancel
              </button>
              <button
                onClick={addTag}
                disabled={submitting || !newTag.trim()}
                className="px-5 py-2.5 bg-gradient-to-r from-indigo-600 to-violet-600 hover:from-indigo-700 hover:to-violet-700 text-white text-xs font-extrabold rounded-xl transition-all flex items-center gap-1.5 shadow-md shadow-indigo-500/25 active:scale-[0.98] disabled:opacity-50 disabled:cursor-not-allowed"
              >
                <Plus size={15} strokeWidth={2.5} />
                <span>{submitting ? 'Creating...' : 'Create Tag'}</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Edit Tag Modal */}
      {editingTag && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 backdrop-blur-xs p-4 animate-in fade-in duration-150">
          <div className="bg-white rounded-2xl border border-slate-200 shadow-xl max-w-md w-full p-6 space-y-5">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2.5">
                <div className="w-8 h-8 rounded-lg bg-indigo-50 text-indigo-600 flex items-center justify-center">
                  <Edit3 size={16} />
                </div>
                <h2 className="text-base font-black text-slate-800">Edit Tag</h2>
              </div>
              <button
                onClick={() => setEditingTag(null)}
                className="p-1.5 rounded-lg text-slate-400 hover:text-slate-600 hover:bg-slate-100"
              >
                <X size={16} />
              </button>
            </div>

            <div className="space-y-4">
              <div>
                <label className="block text-xs font-bold text-slate-600 mb-1.5 uppercase tracking-wider">Tag Name</label>
                <input
                  type="text"
                  value={editName}
                  onChange={e => setEditName(e.target.value)}
                  onKeyDown={e => e.key === 'Enter' && !submitting && saveEditTag()}
                  placeholder="Tag Name"
                  autoFocus
                  className="w-full text-xs font-bold text-slate-800 outline-none placeholder:text-slate-400 bg-slate-50 border border-slate-200 rounded-xl px-3.5 py-2.5 transition-all focus:bg-white focus:border-indigo-400 focus:ring-2 focus:ring-indigo-400/20"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-600 mb-1.5 uppercase tracking-wider">Tag Color</label>
                <div className="flex items-center gap-3 bg-slate-50 border border-slate-200 rounded-xl p-2">
                  <input
                    type="color"
                    value={editColour}
                    onChange={e => setEditColour(e.target.value)}
                    className="w-8 h-8 rounded-lg border-0 cursor-pointer bg-transparent p-0 flex-shrink-0"
                  />
                  <span className="text-xs font-bold font-mono text-slate-700 uppercase">{editColour}</span>
                </div>
              </div>
            </div>

            <div className="flex items-center justify-end gap-2.5 pt-2">
              <button
                onClick={() => setEditingTag(null)}
                className="px-4 py-2.5 bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-bold rounded-xl transition-colors"
              >
                Cancel
              </button>
              <button
                onClick={saveEditTag}
                disabled={submitting || !editName.trim()}
                className="px-5 py-2.5 bg-gradient-to-r from-indigo-600 to-violet-600 hover:from-indigo-700 hover:to-violet-700 text-white text-xs font-extrabold rounded-xl transition-all flex items-center gap-1.5 shadow-md shadow-indigo-500/25 active:scale-[0.98] disabled:opacity-50 disabled:cursor-not-allowed"
              >
                <span>{submitting ? 'Saving...' : 'Save Changes'}</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Controls Bar: Search & Filter Tabs */}
      <div className="flex flex-col md:flex-row items-stretch md:items-center justify-between gap-4">
        {/* Filter Tabs */}
        <div className="flex items-center gap-1.5 bg-white p-1 rounded-2xl border border-slate-200/80 shadow-xs overflow-x-auto">
          <button
            onClick={() => setActiveTab('all')}
            className={`px-3.5 py-1.5 rounded-xl text-xs font-bold transition-all whitespace-nowrap flex items-center gap-1.5 ${
              activeTab === 'all'
                ? 'bg-slate-900 text-white shadow-xs'
                : 'text-slate-500 hover:text-slate-700 hover:bg-slate-50'
            }`}
          >
            <span>All Tags</span>
            <span className={`px-1.5 py-0.2 text-[10px] rounded-md font-extrabold ${activeTab === 'all' ? 'bg-slate-800 text-slate-200' : 'bg-slate-100 text-slate-600'}`}>{tags.length}</span>
          </button>

          <button
            onClick={() => setActiveTab('with_docs')}
            className={`px-3.5 py-1.5 rounded-xl text-xs font-bold transition-all whitespace-nowrap flex items-center gap-1.5 ${
              activeTab === 'with_docs'
                ? 'bg-slate-900 text-white shadow-xs'
                : 'text-slate-500 hover:text-slate-700 hover:bg-slate-50'
            }`}
          >
            <span>With Documents</span>
            <span className="px-1.5 py-0.2 bg-emerald-100/80 text-emerald-800 text-[10px] rounded-md font-extrabold">{withDocsCount}</span>
          </button>

          <button
            onClick={() => setActiveTab('unused')}
            className={`px-3.5 py-1.5 rounded-xl text-xs font-bold transition-all whitespace-nowrap flex items-center gap-1.5 ${
              activeTab === 'unused'
                ? 'bg-slate-900 text-white shadow-xs'
                : 'text-slate-500 hover:text-slate-700 hover:bg-slate-50'
            }`}
          >
            <span>Unused</span>
            <span className="px-1.5 py-0.2 bg-amber-100/80 text-amber-800 text-[10px] rounded-md font-extrabold">{unusedCount}</span>
          </button>
        </div>

        {/* Search Input */}
        <div className="relative flex-1 max-w-md">
          <Search size={16} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400" />
          <input
            type="text"
            value={searchQuery}
            onChange={e => setSearchQuery(e.target.value)}
            placeholder="Search tags by name..."
            className="w-full text-xs font-bold text-slate-800 outline-none placeholder:text-slate-400 bg-white border border-slate-200/80 shadow-xs rounded-2xl pl-9 pr-8 py-2.5 transition-all focus:border-indigo-400 focus:ring-2 focus:ring-indigo-400/20"
          />
          {searchQuery && (
            <button
              onClick={() => setSearchQuery('')}
              className="absolute right-3 top-1/2 -translate-y-1/2 p-0.5 text-slate-400 hover:text-slate-600 rounded-full"
            >
              <X size={14} />
            </button>
          )}
        </div>
      </div>

      {/* Tags Grid (4 columns) */}
      {loading ? (
        <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 xl:grid-cols-4 gap-4">
          {[1, 2, 3, 4, 5, 6, 7, 8].map(i => (
            <div key={i} className="bg-white rounded-2xl border border-slate-200/80 p-5 h-32 animate-pulse flex flex-col justify-between">
              <div className="h-4 bg-slate-100 rounded-lg w-2/3" />
              <div className="h-3 bg-slate-100 rounded-lg w-1/3" />
            </div>
          ))}
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 xl:grid-cols-4 gap-4 w-full">
          {filteredTags.map(tag => {
            const tagName = tag.tag_name || tag.name;
            const tagColour = tag.colour || '#4f46e5';
            const docCount = Number(tag.doc_count || 0);
            const isMenuOpen = openMenuTagName === tagName;

            return (
              <div
                key={tag.name}
                onClick={() => navigate(`/documents?tags=${encodeURIComponent(tagName)}`)}
                className="bg-white rounded-2xl border border-slate-200/80 hover:border-sky-400 hover:shadow-sky-500/10 p-4 shadow-xs hover:shadow-md transition-all flex flex-col justify-between group relative min-h-[110px] cursor-pointer"
              >
                {/* Header: Color dot + Tag Name + 3-Dot Action Menu */}
                <div className="flex items-start justify-between gap-2.5">
                  <div className="flex items-start gap-2 min-w-0 flex-1">
                    <span
                      className="w-3.5 h-3.5 rounded-full flex-shrink-0 ring-2 ring-white shadow-xs mt-0.5"
                      style={{ backgroundColor: tagColour }}
                    />
                    <span className="text-xs font-black text-slate-800 break-all line-clamp-2 leading-tight tracking-tight group-hover:text-sky-600 transition-colors" title={tagName}>
                      #{tagName}
                    </span>
                  </div>

                  {/* 3-Dot Dropdown Menu */}
                  <div
                    className="relative flex-shrink-0"
                    ref={isMenuOpen ? menuRef : null}
                    onClick={e => e.stopPropagation()}
                  >
                    <button
                      onClick={() => setOpenMenuTagName(isMenuOpen ? null : tagName)}
                      className="p-1 rounded-lg text-slate-400 hover:text-slate-600 hover:bg-slate-100 transition-colors"
                      title="More options"
                    >
                      <MoreVertical size={15} />
                    </button>

                    {isMenuOpen && (
                      <div className="absolute right-0 top-7 z-30 w-40 bg-white rounded-xl border border-slate-200/90 shadow-xl py-1 text-xs font-bold text-slate-700 animate-in fade-in duration-100 divide-y divide-slate-100">
                        <div className="py-1">
                          <button
                            onClick={() => openEditModal(tag)}
                            className="w-full px-3 py-2 text-left text-slate-700 hover:bg-slate-50 flex items-center gap-2.5 transition-colors"
                          >
                            <Edit3 size={14} className="text-slate-500" />
                            <span>Edit Tag</span>
                          </button>

                          <label className="w-full px-3 py-2 text-left text-slate-700 hover:bg-slate-50 flex items-center justify-between cursor-pointer transition-colors">
                            <div className="flex items-center gap-2.5">
                              <Palette size={14} className="text-slate-500" />
                              <span>Change Color</span>
                            </div>
                            <input
                              type="color"
                              value={tagColour}
                              onChange={e => updateTagColour(tag, e.target.value)}
                              className="w-4 h-4 rounded cursor-pointer border-0 p-0 bg-transparent flex-shrink-0"
                            />
                          </label>
                        </div>

                        <div className="py-1">
                          <button
                            onClick={() => {
                              setOpenMenuTagName(null);
                              setDeleteConfirmTag(tagName);
                            }}
                            className="w-full px-3 py-2 text-left text-rose-600 hover:bg-rose-50 flex items-center gap-2.5 transition-colors"
                          >
                            <Trash2 size={14} />
                            <span>Delete Tag</span>
                          </button>
                        </div>
                      </div>
                    )}
                  </div>
                </div>

                {/* Optional description */}
                {tag.description && (
                  <p className="text-[11px] text-slate-500 font-medium line-clamp-1 my-1">
                    {tag.description}
                  </p>
                )}

                {/* Footer: Doc Count + Direct External Link Icon */}
                <div className="pt-3 border-t border-slate-100 flex items-center justify-between mt-3 text-xs">
                  <div className="flex items-center gap-1.5 font-bold text-slate-600">
                    <FileText size={13} className="text-slate-400" />
                    <span>{docCount} {docCount === 1 ? 'doc' : 'docs'}</span>
                  </div>

                  <div className="p-1 rounded-lg text-slate-400 group-hover:text-sky-600 group-hover:bg-sky-50 transition-colors">
                    <ExternalLink size={13} />
                  </div>
                </div>
              </div>
            );
          })}

          {filteredTags.length === 0 && (
            <div className="col-span-full bg-white rounded-2xl border border-slate-200/80 p-12 text-center">
              <Hash size={36} className="mx-auto text-slate-300 mb-2" />
              <p className="text-sm font-bold text-slate-700">
                {tags.length === 0 ? "No tags in your Tag Library." : "No matching tags found."}
              </p>
              <p className="text-xs text-slate-400 mt-1 max-w-sm mx-auto">
                {tags.length === 0
                  ? "Click '+ Create Tag' to start organizing your document collection."
                  : "Try clearing your search or switching filter tabs."}
              </p>
              {tags.length === 0 && (
                <button
                  onClick={() => setShowCreateModal(true)}
                  className="mt-4 px-4 py-2 bg-primary-500 hover:bg-primary-600 text-white text-xs font-bold rounded-xl transition-all inline-flex items-center gap-1.5 shadow-sm"
                >
                  <Plus size={14} />
                  <span>Create First Tag</span>
                </button>
              )}
            </div>
          )}
        </div>
      )}
    </div>
  );
};

export default Tags;


