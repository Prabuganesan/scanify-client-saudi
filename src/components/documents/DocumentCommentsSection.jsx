import React, { useState, useEffect, useCallback, useMemo } from 'react';
import { X, MessageSquare, Lock, Loader2, Pencil, Trash2 } from 'lucide-react';
import APIbridge from '../../services/APIbridge';
import { useApp } from '../../context/AppContext';
import { formatDateTime as defaultFormatDateTime } from '../../utils/dateUtils';

export default function DocumentCommentsSection({ doc, formatDateTime = defaultFormatDateTime }) {
  const { user } = useApp();
  const [comments, setComments] = useState([]);
  const [loading, setLoading] = useState(false);
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [commentText, setCommentText] = useState('');
  const [isPrivate, setIsPrivate] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  // Realtime Profile Avatar and Custom Profile
  const [customAvatar, setCustomAvatar] = useState(null);
  const [customProfile, setCustomProfile] = useState(null);

  // Edit Comment State
  const [editingComment, setEditingComment] = useState(null);
  const [editText, setEditText] = useState('');
  const [editPrivate, setEditPrivate] = useState(false);
  const [showDeleteConfirm, setShowDeleteConfirm] = useState(false);
  const [hoveredEditId, setHoveredEditId] = useState(null);

  // Expanded Comment IDs for long text truncation
  const [expandedIds, setExpandedIds] = useState(new Set());

  const docId = doc?.id || doc?.name;

  // Realtime Profile sync (listening to profile update events)
  const syncProfile = useCallback(() => {
    try {
      const keys = [
        user?.id,
        user?.user_id,
        user?.username,
        user?.email,
        'default'
      ].filter(Boolean);

      let foundAvatar = user?.user_image || null;
      let foundProfile = null;

      for (const k of keys) {
        if (!foundAvatar) {
          const av = localStorage.getItem(`scanify_custom_avatar_${k}`);
          if (av) foundAvatar = av;
        }
        if (!foundProfile) {
          const raw = localStorage.getItem(`scanify_user_custom_profile_${k}`);
          if (raw) {
            try { foundProfile = JSON.parse(raw); } catch {}
          }
        }
      }

      setCustomAvatar(foundAvatar);
      setCustomProfile(foundProfile);
    } catch (e) {
      console.warn('Error syncing profile in comments:', e);
    }
  }, [user]);

  useEffect(() => {
    syncProfile();
    window.addEventListener('scanify_avatar_updated', syncProfile);
    window.addEventListener('storage', syncProfile);
    return () => {
      window.removeEventListener('scanify_avatar_updated', syncProfile);
      window.removeEventListener('storage', syncProfile);
    };
  }, [syncProfile]);

  // Realtime Profile Display Name (matching Header.jsx exactly)
  const realDisplayName = useMemo(() => {
    if (user?.first_name || user?.last_name) {
      return `${user?.first_name || ''} ${user?.last_name || ''}`.trim();
    }
    if (customProfile?.fullName) {
      return customProfile.fullName;
    }
    if (customProfile?.firstName) {
      return `${customProfile.firstName} ${customProfile.lastName || ''}`.trim();
    }
    if (user?.full_name && user.full_name !== 'kodivian organisation') {
      return user.full_name;
    }
    return user?.username || user?.email || user?.name || 'User';
  }, [user, customProfile]);

  // Normalized identifiers for currently logged-in user
  const userIdentifiers = useMemo(() => {
    return [
      user?.email,
      user?.username,
      user?.name,
      user?.full_name,
      user?.id ? String(user.id) : null,
      realDisplayName
    ].filter(Boolean).map(s => String(s).toLowerCase().trim());
  }, [user, realDisplayName]);

  // Check if current user is author of a comment
  const isAuthorOf = useCallback((c) => {
    const cAuthor = String(c?.author || '').toLowerCase().trim();
    const cEmail = String(c?.userEmail || '').toLowerCase().trim();
    const cUsername = String(c?.username || '').toLowerCase().trim();
    return userIdentifiers.some(ident =>
      ident && (ident === cAuthor || ident === cEmail || ident === cUsername)
    );
  }, [userIdentifiers]);

  // Check if current user can edit/delete comment (author or admin)
  const canEditComment = useCallback((c) => {
    const isAdmin = user?.role === 'org_admin' || user?.role === 'super_admin';
    return isAdmin || isAuthorOf(c);
  }, [user, isAuthorOf]);

  // Storage key isolated per document AND per user session
  const userKey = user?.email || user?.username || user?.name || (user?.id ? String(user.id) : 'guest');
  const storageKey = `scanify_doc_comments_${userKey}_${docId}`;

  // Filter visible comments: public visible to all; private visible only to creator
  const visibleComments = useMemo(() => {
    return comments.filter(c => {
      if (!c.isPrivate) return true; // Public: visible to everyone
      return isAuthorOf(c);
    });
  }, [comments, isAuthorOf]);

  // Resolve realtime display name and avatar for any comment
  const resolveUserDisplay = useCallback((c) => {
    if (isAuthorOf(c)) {
      const name = realDisplayName;
      const avatar = customAvatar;
      const initial = (name || 'U').charAt(0).toUpperCase();
      return { name, avatar, initial };
    }

    let avatar = c?.avatar || null;
    const keysToTry = [
      c?.userId,
      c?.userEmail,
      c?.username,
      c?.author
    ].filter(Boolean);

    for (const k of keysToTry) {
      try {
        const stored = localStorage.getItem(`scanify_custom_avatar_${k}`);
        if (stored) {
          avatar = stored;
          break;
        }
      } catch {}
    }

    let name = c?.author || 'User';
    for (const k of keysToTry) {
      try {
        const raw = localStorage.getItem(`scanify_user_custom_profile_${k}`);
        if (raw) {
          const parsed = JSON.parse(raw);
          if (parsed?.fullName) {
            name = parsed.fullName;
            break;
          }
        }
      } catch {}
    }

    const initial = (name || 'U').charAt(0).toUpperCase();
    return { name, avatar, initial };
  }, [isAuthorOf, realDisplayName, customAvatar]);

  // Load comments from backend audit history (source of truth, prevents duplicates)
  const loadComments = useCallback(async () => {
    if (!docId) return;

    try {
      setLoading(true);
      const history = await APIbridge.getDocumentEditHistory(docId);
      if (Array.isArray(history)) {
        const commentLogs = history.filter(row => {
          const typeStr = String(row?.type || row?.action_type || '').toLowerCase();
          const fieldStr = String(row?.field || row?.field_name || row?.target_label || '').toLowerCase();
          const oldValStr = String(row?.old_value || '').toLowerCase();
          const isAnnotation = typeStr === 'annotation';
          const isCommentField = fieldStr.includes('comment') || oldValStr === 'comment' || oldValStr === 'private_comment';
          const isAuditAction = fieldStr.includes('deleted') || fieldStr.includes('edited') || String(row?.new_value || '').includes('"action":"deleted"') || String(row?.new_value || '').includes('"action":"edited"');
          return isAnnotation && isCommentField && !isAuditAction;
        });

        const parsedComments = commentLogs.map(row => {
          let details = {};
          try {
            details = typeof row.new_value === 'string' ? JSON.parse(row.new_value) : (row.new_value || {});
          } catch {
            details = { text: row.new_value };
          }

          return {
            id: row.id,
            text: details.text || row.new_value || '',
            isPrivate: details.isPrivate ?? (String(row.old_value).toLowerCase() === 'private_comment'),
            author: details.author || row.user || 'User',
            avatar: details.avatar || null,
            userEmail: details.userEmail || '',
            username: details.username || '',
            userId: details.userId || '',
            timestamp: row.timestamp || row.created_at,
            editedAt: details.editedAt || null,
            editedBy: details.editedBy || null
          };
        });

        // Strict deduplication by database ID
        const uniqueComments = [];
        const seenIds = new Set();
        parsedComments.forEach(c => {
          if (!seenIds.has(c.id)) {
            seenIds.add(c.id);
            uniqueComments.push(c);
          }
        });

        uniqueComments.sort(
          (a, b) => new Date(b.timestamp || 0) - new Date(a.timestamp || 0)
        );

        setComments(uniqueComments);
        try {
          localStorage.setItem(storageKey, JSON.stringify(uniqueComments));
        } catch {}
      }
    } catch (err) {
      console.error('Failed to fetch document comments history:', err);
    } finally {
      setLoading(false);
    }
  }, [docId, storageKey]);

  useEffect(() => {
    loadComments();
  }, [loadComments]);

  // Open / Close Add Comment Modal with fresh clean state
  const handleOpenAddModal = () => {
    setCommentText('');
    setIsPrivate(false);
    setIsModalOpen(true);
  };

  const handleCloseAddModal = () => {
    setCommentText('');
    setIsPrivate(false);
    setIsModalOpen(false);
  };

  // Handle adding a new comment
  const handleAddComment = async (e) => {
    e.preventDefault();
    const trimmed = commentText.trim();
    if (!trimmed || !docId) return;

    setSubmitting(true);
    const authorName = realDisplayName;
    const authorEmail = user?.email || '';
    const authorUsername = user?.username || '';
    const userId = user?.id || user?.user_id || '';

    try {
      await APIbridge.logDocumentAnnotation(docId, {
        actionDescription: 'Document Comment',
        annotationType: isPrivate ? 'private_comment' : 'comment',
        details: JSON.stringify({
          text: trimmed,
          isPrivate: Boolean(isPrivate),
          author: authorName,
          avatar: customAvatar,
          userEmail: authorEmail,
          username: authorUsername,
          userId: userId
        })
      });
      setCommentText('');
      setIsPrivate(false);
      setIsModalOpen(false);
      await loadComments();
    } catch (err) {
      console.error('Error logging document comment:', err);
    } finally {
      setSubmitting(false);
    }
  };

  // Open edit modal for a comment
  const handleOpenEdit = (comment) => {
    setEditingComment(comment);
    setEditText(comment.text || '');
    setEditPrivate(Boolean(comment.isPrivate));
  };

  // Handle updating an existing comment
  const handleUpdateComment = async (e) => {
    e.preventDefault();
    if (!editingComment || !editText.trim()) return;

    setSubmitting(true);
    try {
      await APIbridge.updateDocumentComment(docId, editingComment.id, {
        text: editText.trim(),
        isPrivate: editPrivate,
        author: realDisplayName,
        avatar: customAvatar
      });
      setEditingComment(null);
      await loadComments();
    } catch (err) {
      console.error('Failed to update comment:', err);
    } finally {
      setSubmitting(false);
    }
  };

  // Prompt custom confirmation modal for deleting a comment
  const handleDeleteComment = () => {
    if (!editingComment) return;
    setShowDeleteConfirm(true);
  };

  // Execute confirmed comment deletion
  const confirmDeleteAction = async () => {
    if (!editingComment) return;
    setSubmitting(true);
    try {
      await APIbridge.deleteDocumentComment(docId, editingComment.id);
      setShowDeleteConfirm(false);
      setEditingComment(null);
      await loadComments();
    } catch (err) {
      console.error('Failed to delete comment:', err);
    } finally {
      setSubmitting(false);
    }
  };

  // Toggle long comment expansion
  const toggleExpand = (id) => {
    setExpandedIds(prev => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  return (
    <>
      {/* ── COMMENTS CARD ── */}
      <div className="bg-white rounded-xl shadow-sm border border-slate-200 overflow-hidden">
        {/* Header: title only, no top Add button */}
        <div
          className="px-4 py-2.5 text-white text-[10px] font-black uppercase tracking-widest flex items-center justify-between"
          style={{ background: '#1c2d43' }}
        >
          <div className="flex items-center gap-1.5">
            <span>Comments</span>
            {visibleComments.length > 0 && (
              <span className="bg-white/20 text-white text-[9px] px-1.5 py-0.5 rounded-full font-bold">
                {visibleComments.length}
              </span>
            )}
          </div>
        </div>

        {/* Body */}
        <div className="p-4">
          {loading && visibleComments.length === 0 ? (
            <div className="py-6 flex flex-col items-center justify-center text-slate-400 gap-1.5">
              <Loader2 size={16} className="animate-spin text-slate-400" />
              <span className="text-[10px] font-medium">Loading comments...</span>
            </div>
          ) : visibleComments.length === 0 ? (
            <div className="py-6 text-center text-slate-400">
              <MessageSquare size={22} className="mx-auto mb-1.5 text-slate-300" />
              <p className="text-xs font-bold text-slate-600">No comments yet</p>
              <div className="mt-3 flex justify-center">
                <button
                  type="button"
                  onClick={handleOpenAddModal}
                  className="inline-flex items-center justify-center px-3.5 py-1.5 rounded-lg text-xs font-bold text-blue-600 bg-blue-50 hover:bg-blue-100 transition-colors cursor-pointer border border-blue-100 shadow-2xs"
                >
                  <span>Add a comment</span>
                </button>
              </div>
            </div>
          ) : (
            <div className="space-y-3">
              <div className="space-y-3 max-h-72 overflow-y-auto pr-1">
                {visibleComments.map((c, idx) => {
                  const isLong = c.text && c.text.length > 110;
                  const isExpanded = expandedIds.has(c.id);
                  const display = resolveUserDisplay(c);

                  return (
                    <div
                      key={c.id || idx}
                      className="p-3 rounded-lg border border-slate-100 bg-slate-50/70 hover:bg-slate-50 transition-colors"
                    >
                      <div className="flex items-center justify-between gap-2 mb-1.5">
                        <div className="flex items-center gap-2 min-w-0">
                          {/* Realtime User Profile Avatar or Initial */}
                          {display.avatar ? (
                            <img
                              src={display.avatar}
                              alt={display.name}
                              className="w-5 h-5 rounded-full object-cover shrink-0 shadow-2xs border border-slate-200"
                            />
                          ) : (
                            <div className="w-5 h-5 rounded-full bg-teal-600 text-white font-black text-[9px] flex items-center justify-center shrink-0 uppercase shadow-2xs">
                              {display.initial}
                            </div>
                          )}

                          {/* Realtime User Display Name */}
                          <span className="text-xs font-bold text-slate-800 truncate" title={display.name}>
                            {display.name}
                          </span>

                          {c.isPrivate && (
                            <span className="inline-flex items-center gap-0.5 px-1.5 py-0.2 rounded text-[9px] font-black bg-amber-50 text-amber-700 border border-amber-200 shrink-0">
                              <Lock size={9} /> Private
                            </span>
                          )}
                        </div>

                        <div className="flex items-center gap-1 shrink-0">
                          <span className="text-[9px] font-medium text-slate-400">
                            {formatDateTime(c.timestamp)}
                          </span>
                          {canEditComment(c) && (
                            <div className="relative flex items-center ml-1">
                              <button
                                type="button"
                                onClick={() => handleOpenEdit(c)}
                                onMouseEnter={() => setHoveredEditId(c.id)}
                                onMouseLeave={() => setHoveredEditId(null)}
                                className="text-slate-400 hover:text-blue-600 p-1 rounded-md hover:bg-blue-50 cursor-pointer transition-colors"
                                aria-label="Edit comment"
                              >
                                <Pencil size={11} />
                              </button>

                              {/* Sleek Custom Tooltip (rendered to the left of the button to avoid overflow clipping) */}
                              {hoveredEditId === c.id && (
                                <div className="absolute right-full top-1/2 -translate-y-1/2 mr-1.5 flex items-center pointer-events-none z-50 animate-in fade-in zoom-in-95 duration-100">
                                  <span className="px-2 py-0.5 text-[10px] font-semibold text-white bg-slate-900 rounded shadow-md whitespace-nowrap">
                                    Edit comment
                                  </span>
                                  <span className="w-1.5 h-1.5 bg-slate-900 rotate-45 -ml-1 shrink-0" />
                                </div>
                              )}
                            </div>
                          )}
                        </div>
                      </div>

                      {/* Comment text with character truncation */}
                      <div>
                        <p className="text-xs font-medium text-slate-700 whitespace-pre-wrap leading-relaxed break-words">
                          {isLong && !isExpanded ? `${c.text.slice(0, 100)}...` : c.text}
                        </p>
                        {isLong && (
                          <button
                            type="button"
                            onClick={() => toggleExpand(c.id)}
                            className="text-[10px] font-bold text-blue-600 hover:underline mt-1 block cursor-pointer"
                          >
                            {isExpanded ? 'Show less' : 'Read more...'}
                          </button>
                        )}
                        {c.editedAt && (
                          <p className="text-[9px] text-slate-400 italic mt-1">
                            Edited {formatDateTime(c.editedAt)}
                          </p>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>

              {/* Center Add Button below comments list */}
              <div className="pt-3 border-t border-slate-100 flex justify-center">
                <button
                  type="button"
                  onClick={handleOpenAddModal}
                  className="inline-flex items-center justify-center px-3.5 py-1.5 rounded-lg text-xs font-bold text-blue-600 bg-blue-50 hover:bg-blue-100 transition-colors cursor-pointer border border-blue-100 shadow-2xs"
                >
                  <span>Add a comment</span>
                </button>
              </div>
            </div>
          )}
        </div>
      </div>

      {/* ── ADD COMMENT MODAL POPUP ── */}
      {isModalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/40 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-lg shadow-2xl border border-slate-200 w-full max-w-md overflow-hidden animate-in zoom-in-95 duration-150">
            {/* Header */}
            <div
              className="px-5 py-3 text-white flex items-center justify-between"
              style={{ background: '#1c2d43' }}
            >
              <h3 className="text-sm font-bold tracking-wide">Add Comment</h3>
              <button
                type="button"
                onClick={handleCloseAddModal}
                className="text-white/80 hover:text-white transition-colors cursor-pointer"
              >
                <X size={16} />
              </button>
            </div>

            {/* Content */}
            <form onSubmit={handleAddComment}>
              <div className="p-5 space-y-4">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                    Comment
                  </label>
                  <textarea
                    rows={3}
                    value={commentText}
                    onChange={(e) => setCommentText(e.target.value)}
                    placeholder=""
                    autoFocus
                    className="w-full text-xs text-slate-800 bg-white border border-slate-300 rounded-md p-2.5 outline-none focus:border-blue-500 focus:ring-1 focus:ring-blue-500 transition-all resize-y min-h-[75px]"
                  />
                </div>

                <div className="flex items-center gap-4">
                  <span className="text-xs font-semibold text-slate-700">Private</span>
                  <button
                    type="button"
                    role="switch"
                    aria-checked={isPrivate}
                    onClick={() => setIsPrivate(prev => !prev)}
                    className={`w-9 h-5 flex items-center rounded-full p-0.5 transition-colors cursor-pointer ${
                      isPrivate ? 'bg-blue-600' : 'bg-slate-300'
                    }`}
                  >
                    <div
                      className={`bg-white w-4 h-4 rounded-full shadow-sm transform transition-transform ${
                        isPrivate ? 'translate-x-4' : 'translate-x-0'
                      }`}
                    />
                  </button>
                </div>
              </div>

              {/* Footer */}
              <div className="px-5 py-3.5 bg-white border-t border-slate-100 flex items-center justify-end gap-2.5">
                <button
                  type="submit"
                  disabled={submitting || !commentText.trim()}
                  className="px-4 py-1.5 rounded bg-[#1c2d43] hover:bg-slate-800 active:scale-95 text-white text-xs font-bold transition-all flex items-center gap-1 cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed shadow-sm"
                >
                  {submitting ? <Loader2 size={12} className="animate-spin" /> : 'Save'}
                </button>
                <button
                  type="button"
                  onClick={handleCloseAddModal}
                  className="px-4 py-1.5 rounded bg-[#2563eb] hover:bg-blue-700 active:scale-95 text-white text-xs font-bold transition-all flex items-center gap-1 cursor-pointer shadow-sm"
                >
                  Cancel
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ── EDIT COMMENT MODAL POPUP ── */}
      {editingComment && (
        <div className="fixed inset-0 z-50 bg-slate-900/40 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-lg shadow-2xl border border-slate-200 w-full max-w-md overflow-hidden animate-in zoom-in-95 duration-150">
            {/* Header */}
            <div
              className="px-5 py-3 text-white flex items-center justify-between"
              style={{ background: '#1c2d43' }}
            >
              <h3 className="text-sm font-bold tracking-wide">Edit Comment</h3>
              <button
                type="button"
                onClick={() => setEditingComment(null)}
                className="text-white/80 hover:text-white transition-colors cursor-pointer"
              >
                <X size={16} />
              </button>
            </div>

            {/* Content */}
            <form onSubmit={handleUpdateComment}>
              <div className="p-5 space-y-4">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                    Comment
                  </label>
                  <textarea
                    rows={3}
                    value={editText}
                    onChange={(e) => setEditText(e.target.value)}
                    autoFocus
                    className="w-full text-xs text-slate-800 bg-white border border-slate-300 rounded-md p-2.5 outline-none focus:border-blue-500 focus:ring-1 focus:ring-blue-500 transition-all resize-y min-h-[75px]"
                  />
                </div>

                <div className="flex items-center gap-4">
                  <span className="text-xs font-semibold text-slate-700">Private</span>
                  <button
                    type="button"
                    role="switch"
                    aria-checked={editPrivate}
                    onClick={() => setEditPrivate(prev => !prev)}
                    className={`w-9 h-5 flex items-center rounded-full p-0.5 transition-colors cursor-pointer ${
                      editPrivate ? 'bg-blue-600' : 'bg-slate-300'
                    }`}
                  >
                    <div
                      className={`bg-white w-4 h-4 rounded-full shadow-sm transform transition-transform ${
                        editPrivate ? 'translate-x-4' : 'translate-x-0'
                      }`}
                    />
                  </button>
                </div>

                {editingComment.editedAt && (
                  <p className="text-[10px] text-slate-400 italic">
                    Last edited: {formatDateTime(editingComment.editedAt)}
                  </p>
                )}
              </div>

              {/* Footer with Delete on left and Save/Cancel on right */}
              <div className="px-5 py-3.5 bg-white border-t border-slate-100 flex items-center justify-between">
                <button
                  type="button"
                  onClick={handleDeleteComment}
                  disabled={submitting}
                  className="px-3.5 py-1.5 rounded bg-rose-600 hover:bg-rose-700 active:scale-95 text-white text-xs font-bold transition-all flex items-center gap-1.5 cursor-pointer disabled:opacity-50 shadow-sm"
                >
                  <Trash2 size={12} />
                  <span>Delete</span>
                </button>

                <div className="flex items-center gap-2">
                  <button
                    type="submit"
                    disabled={submitting || !editText.trim()}
                    className="px-4 py-1.5 rounded bg-[#1c2d43] hover:bg-slate-800 active:scale-95 text-white text-xs font-bold transition-all flex items-center gap-1 cursor-pointer disabled:opacity-50 shadow-sm"
                  >
                    {submitting ? <Loader2 size={12} className="animate-spin" /> : 'Save'}
                  </button>
                  <button
                    type="button"
                    onClick={() => setEditingComment(null)}
                    className="px-4 py-1.5 rounded bg-[#2563eb] hover:bg-blue-700 active:scale-95 text-white text-xs font-bold transition-all flex items-center gap-1 cursor-pointer shadow-sm"
                  >
                    Cancel
                  </button>
                </div>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ── CUSTOM CONFIRM DELETE MODAL (Replaces native browser window.confirm popup) ── */}
      {showDeleteConfirm && (
        <div className="fixed inset-0 z-[100] flex items-center justify-center bg-slate-900/60 backdrop-blur-xs p-4 animate-fadeIn">
          <div className="bg-white rounded-xl shadow-2xl border border-slate-200 max-w-sm w-full overflow-hidden animate-scaleUp">
            <div className="px-5 py-4 bg-[#1c2d43] text-white flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Trash2 size={16} className="text-rose-400" />
                <h3 className="text-xs font-black uppercase tracking-wider text-white">Delete Comment</h3>
              </div>
              <button
                type="button"
                onClick={() => setShowDeleteConfirm(false)}
                className="text-slate-300 hover:text-white transition-colors cursor-pointer"
              >
                <X size={16} />
              </button>
            </div>

            <div className="p-6">
              <p className="text-sm text-slate-700 font-medium">
                Are you sure you want to delete this comment?
              </p>
            </div>

            <div className="px-5 py-3.5 bg-slate-50 border-t border-slate-100 flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => setShowDeleteConfirm(false)}
                disabled={submitting}
                className="px-4 py-1.5 rounded bg-slate-200 hover:bg-slate-300 text-slate-700 text-xs font-bold transition-all cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={confirmDeleteAction}
                disabled={submitting}
                className="px-4 py-1.5 rounded bg-rose-600 hover:bg-rose-700 active:scale-95 text-white text-xs font-bold transition-all flex items-center gap-1.5 cursor-pointer disabled:opacity-50 shadow-sm"
              >
                {submitting ? <Loader2 size={12} className="animate-spin" /> : <Trash2 size={12} />}
                <span>{submitting ? 'Deleting...' : 'Delete'}</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
