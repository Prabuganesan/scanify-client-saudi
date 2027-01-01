/* eslint-disable react/prop-types */
import { useCallback, useEffect, useRef, useState } from 'react';
import { AlertTriangle, ArrowUp, Bot, ChevronDown, ChevronRight, Clock, Loader2, Lock, MessageCircle, MessageSquare, Plus, RotateCcw, Send, Sparkles, Trash2, User, History, Pin, Edit2, X, Check, MessagesSquare, MoreHorizontal, Archive, ArchiveRestore } from 'lucide-react';
import { motion, AnimatePresence } from 'framer-motion';
import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import APIbridge from '../services/APIbridge';
import ConfirmDialog from '../components/common/ConfirmDialog';
import VoiceInputButton from '../components/common/VoiceInputButton';
import { useApp } from '../context/AppContext';

// ─── Message Bubble ────────────────────────────────────────────────────────────
function MessageBubble({ msg, index, onRetry, userAvatar, userInitial = 'U' }) {
  const isUser = msg.role === 'user';
  const isHistoricalError = !isUser && typeof msg.text === 'string' && 
    (msg.text.includes('AI Engine Error: 500') || msg.text.includes('Not connected') || msg.text.includes('internal server error') || msg.text.includes("We couldn't connect to the Invoice Assistant right now."));
  const isErrorState = msg.isError || isHistoricalError;

  return (
    <motion.div
      key={index}
      initial={{ opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.25 }}
      className={`flex items-end gap-3 ${isUser ? 'flex-row-reverse' : 'flex-row'}`}
    >
      {/* Avatar */}
      <div className={`flex-shrink-0 w-8 h-8 rounded-full flex items-center justify-center shadow-sm overflow-hidden select-none
        ${isUser ? (userAvatar ? 'border border-slate-200' : 'bg-teal-600 text-white font-bold text-xs') : isErrorState ? 'bg-rose-100' : 'bg-white border border-slate-200'}`}>
        {isUser ? (
          userAvatar ? (
            <img 
              src={userAvatar} 
              alt="User" 
              className="w-full h-full object-cover" 
            />
          ) : (
            <span>{userInitial}</span>
          )
        ) : isErrorState ? (
          <AlertTriangle size={14} className="text-rose-500" />
        ) : (
          <img 
            src="assets/kodivian_scanify/kodivian-scanify-ai-logo.png" 
            alt="AI Assistant" 
            className="w-full h-full object-cover" 
          />
        )}
      </div>

      {/* Bubble */}
      <div className={`max-w-[85%] px-5 py-4 text-[15px] leading-relaxed shadow-sm
        ${isUser
          ? 'bg-white border border-slate-200 text-slate-800 rounded-2xl rounded-br-[4px]'
          : isErrorState
            ? 'bg-rose-50 border border-rose-200 text-rose-700 rounded-2xl rounded-bl-[4px] overflow-hidden shadow-[0_2px_10px_rgb(0,0,0,0.02)]'
            : 'bg-white border border-slate-200 text-slate-700 rounded-2xl rounded-bl-[4px] overflow-hidden shadow-[0_2px_10px_rgb(0,0,0,0.02)]'
        }`}>
        {isUser ? (
          msg.text.split('\n').map((line, i) => (
            <span key={i}>{line}{i < msg.text.split('\n').length - 1 && <br />}</span>
          ))
        ) : isErrorState ? (
          <div className="flex flex-col gap-3">
             <div className="flex items-center gap-2 mb-1">
                <AlertTriangle size={16} className="text-rose-500" />
                <h4 className="text-sm font-bold text-rose-800 tracking-tight">Unable to Process Request</h4>
             </div>
             <p className="text-sm text-rose-600/90 leading-relaxed">
                We couldn't connect to the Invoice Assistant right now. Please try again in a few moments.
             </p>
             <button 
                onClick={() => onRetry && onRetry(msg.retryText)}
                className="mt-2 self-start px-4 py-2 bg-white border border-rose-200 text-rose-600 hover:bg-rose-50 hover:border-rose-300 rounded-lg text-xs font-bold transition-all shadow-sm flex items-center gap-2"
             >
                <RotateCcw size={12} />
                Try Again
             </button>
          </div>
        ) : (
          <ReactMarkdown
            remarkPlugins={[remarkGfm]}
            components={{
              p: ({ node, ...props }) => <p className="mb-3 last:mb-0 leading-relaxed text-[15px]" {...props} />,
              a: ({ node, ...props }) => <a className="text-blue-600 hover:text-blue-700 hover:underline font-semibold transition-colors" target="_blank" rel="noopener noreferrer" {...props} />,
              ul: ({ node, ...props }) => <ul className="list-disc pl-5 mb-4 space-y-2 text-[15px]" {...props} />,
              ol: ({ node, ...props }) => <ol className="list-decimal pl-5 mb-4 space-y-2 text-[15px]" {...props} />,
              li: ({ node, ...props }) => <li className="pl-1" {...props} />,
              h1: ({ node, ...props }) => <h1 className="text-xl font-black mb-4 mt-6 text-slate-900 border-b border-slate-100 pb-2 tracking-tight" {...props} />,
              h2: ({ node, ...props }) => <h2 className="text-lg font-bold mb-3 mt-5 text-slate-800 tracking-tight" {...props} />,
              h3: ({ node, ...props }) => <h3 className="text-base font-bold mb-2 mt-4 text-slate-800" {...props} />,
              code: ({ node, inline, className, children, ...props }) => {
                return inline ? (
                  <code className="bg-slate-100 text-slate-800 px-1.5 py-0.5 rounded-md font-mono text-[13px] font-semibold border border-slate-200" {...props}>{children}</code>
                ) : (
                  <div className="bg-[#0f172a] rounded-xl p-4 my-4 overflow-x-auto custom-scrollbar shadow-inner">
                    <code className="text-slate-50 font-mono text-[13px] leading-relaxed" {...props}>{children}</code>
                  </div>
                )
              },
              table: ({ node, ...props }) => (
                <div className="overflow-x-auto my-5 rounded-xl border border-slate-200 shadow-sm bg-white">
                  <table className="w-full text-left text-sm whitespace-nowrap" {...props} />
                </div>
              ),
              thead: ({ node, ...props }) => <thead className="bg-slate-50 border-b border-slate-200" {...props} />,
              tbody: ({ node, ...props }) => <tbody className="[&>tr:nth-child(even)]:bg-slate-50/50" {...props} />,
              th: ({ node, ...props }) => <th className="font-semibold text-slate-600 px-4 py-3 text-xs uppercase tracking-wider" {...props} />,
              td: ({ node, ...props }) => <td className="px-4 py-3.5 border-b border-slate-100 text-slate-700 last:border-b-0" {...props} />,
              tr: ({ node, ...props }) => <tr className="hover:bg-slate-50/80 transition-colors group last:border-0" {...props} />,
              blockquote: ({ node, ...props }) => (
                <blockquote className="border-l-4 border-blue-400 pl-4 py-2 my-4 text-slate-600 italic bg-blue-50/50 rounded-r-xl" {...props} />
              ),
              strong: ({ node, ...props }) => <strong className="font-bold text-slate-900" {...props} />
            }}
          >
            {msg.text}
          </ReactMarkdown>
        )}
      </div>
    </motion.div>
  );
}

// ─── Empty State (Welcome Only) ────────────────────────────────────────────────
function EmptyChat({ service }) {
  return (
    <div className="flex flex-col items-center justify-center gap-3 w-full max-w-xl mx-auto py-2">
      <div className="relative">
        <div className={`w-20 h-20 sm:w-24 sm:h-24 flex items-center justify-center ${!service?.chatbot_logo ? 'rounded-full bg-white shadow-[0_4px_20px_rgba(59,130,246,0.15)] overflow-hidden' : ''}`}>
          {service?.chatbot_logo ? (
            <img src={service.chatbot_logo} alt="Bot" className="w-full h-full object-contain drop-shadow-xl" />
          ) : (
            <Bot size={44} className="text-blue-600" />
          )}
        </div>
        {!service?.chatbot_logo && (
          <div className="absolute top-0 right-0 w-6 h-6 bg-white border border-slate-100 rounded-full flex items-center justify-center shadow-sm">
            <Sparkles size={14} className="text-amber-500" />
          </div>
        )}
      </div>
      <div className="text-center max-w-lg mt-1">
        <h2 className="text-2xl sm:text-3xl font-black text-slate-800 mb-1.5 tracking-tight">
          {service?.chatbot_title || 'Agent AI'}
        </h2>
        <p className="text-sm sm:text-base font-medium text-slate-500 leading-relaxed max-w-lg mx-auto">
          {service?.chatbot_description || `Ask me anything about your extracted data. I'll query the database and give you precise answers.`}
        </p>
      </div>
    </div>
  );
}

// ─── Main Chat Page ────────────────────────────────────────────────────────────
export default function Chat() {
  const { user } = useApp();
  const userKey = user?.id || user?.user_id || user?.username || user?.email || 'default';
  const [customAvatar, setCustomAvatar] = useState(() => {
    if (user?.user_image) return user.user_image;
    try {
      return localStorage.getItem(`scanify_custom_avatar_${userKey}`) || null;
    } catch {
      return null;
    }
  });
  const [customProfile, setCustomProfile] = useState(() => {
    try {
      const raw = localStorage.getItem(`scanify_user_custom_profile_${userKey}`);
      return raw ? JSON.parse(raw) : null;
    } catch {
      return null;
    }
  });

  useEffect(() => {
    const updateAvatar = () => {
      try {
        const key = user?.id || user?.user_id || user?.username || user?.email || 'default';
        setCustomAvatar(user?.user_image || localStorage.getItem(`scanify_custom_avatar_${key}`) || null);
        const raw = localStorage.getItem(`scanify_user_custom_profile_${key}`);
        setCustomProfile(raw ? JSON.parse(raw) : null);
      } catch {
        // ignore
      }
    };
    updateAvatar();
    window.addEventListener('scanify_avatar_updated', updateAvatar);
    window.addEventListener('storage', updateAvatar);
    return () => {
      window.removeEventListener('scanify_avatar_updated', updateAvatar);
      window.removeEventListener('storage', updateAvatar);
    };
  }, [user]);

  const userInitial = (customProfile?.firstName || user?.first_name || user?.full_name || user?.username || user?.name || user?.email || 'U').charAt(0).toUpperCase();

  const [services, setServices] = useState([]);
  const [selectedService, setSelectedService] = useState(null);
  const [deleteConfirmSessionId, setDeleteConfirmSessionId] = useState(null);
  const [messages, setMessages] = useState([]);
  const [input, setInput] = useState('');
  const [isMultiLine, setIsMultiLine] = useState(false);
  const [isVoiceListening, setIsVoiceListening] = useState(false);
  const [loading, setLoading] = useState(false);
  const [loadingServices, setLoadingServices] = useState(true);
  const [sessionId, setSessionId] = useState(() => sessionStorage.getItem('activeChatSession') || `chat-${Date.now()}`);
  const [showDropdown, setShowDropdown] = useState(false);
  const [historySessions, setHistorySessions] = useState([]);
  const [loadingHistory, setLoadingHistory] = useState(false);
  const [showHistory, setShowHistory] = useState(false);
  const [chatPrefs, setChatPrefs] = useState(() => {
    try { return JSON.parse(localStorage.getItem('chat_prefs')) || {}; } catch(e) { return {}; }
  });
  const [editingSessionId, setEditingSessionId] = useState(null);
  const [editingTitle, setEditingTitle] = useState('');
  const [openMenuId, setOpenMenuId] = useState(null);
  const [showArchived, setShowArchived] = useState(false);
  const scrollRef = useRef(null);
  const inputRef = useRef(null);

  // Close dropdown on outside click
  useEffect(() => {
    const handleClickOutside = () => setOpenMenuId(null);
    document.addEventListener('click', handleClickOutside);
    return () => document.removeEventListener('click', handleClickOutside);
  }, []);

  // Load chat history
  const loadChatHistory = useCallback(async (agentId) => {
    setLoadingHistory(true);
    try {
      const res = await APIbridge.callMethod('agent.getChatHistory', { agent_id: agentId });
      if (res?.data && Array.isArray(res.data)) {
        const sessionsMap = {};
        res.data.forEach(msg => {
          // Flowise sometimes returns chatid or sessionid or sessionId or chatId
          const sId = msg.chatId || msg.chatid || msg.sessionId || msg.sessionid;
          if (!sId) return;

          const timestamp = msg.createdDate || msg.created_on || Date.now();

          if (!sessionsMap[sId]) {
            sessionsMap[sId] = {
              sessionId: sId,
              messages: [],
              updatedAt: timestamp,
              preview: msg.content ? msg.content.substring(0, 40) : 'New chat'
            };
          }
          sessionsMap[sId].messages.push(msg);
          if (new Date(timestamp) > new Date(sessionsMap[sId].updatedAt)) {
            sessionsMap[sId].updatedAt = timestamp;
          }
          if (msg.role === 'userMessage' && sessionsMap[sId].preview === 'New chat') {
            sessionsMap[sId].preview = msg.content.substring(0, 40);
          }
        });
        const sessionList = Object.values(sessionsMap).sort((a, b) => new Date(b.updatedAt) - new Date(a.updatedAt));
        setHistorySessions(sessionList);
      }
    } catch (e) {
      console.error("Failed to load chat history", e);
    } finally {
      setLoadingHistory(false);
    }
  }, []);

  // Remove padding from main.scanify-content on this page to make chat full width/height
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

  useEffect(() => {
    if (selectedService?.chatbot_agent_id) {
      loadChatHistory(selectedService.chatbot_agent_id);
    }
  }, [selectedService?.chatbot_agent_id, loadChatHistory]);

  useEffect(() => {
    sessionStorage.setItem('activeChatSession', sessionId);
  }, [sessionId]);

  const handleSessionSelect = (session) => {
    setSessionId(session.sessionId);
    const formattedMsgs = session.messages.map(m => ({
      role: m.role === 'userMessage' ? 'user' : 'bot',
      text: m.content || ''
    }));
    setMessages(formattedMsgs);
  };

  const handleDeleteSession = async () => {
    const sId = deleteConfirmSessionId;
    if (!sId) return;
    setDeleteConfirmSessionId(null);
    try {
      const res = await APIbridge.callMethod('agent.deleteChatHistory', {
        agent_id: selectedService.chatbot_agent_id,
        session_id: sId
      });

      if (res?.ok) {
        setHistorySessions(prev => prev.filter(s => s.sessionId !== sId));
        if (sessionId === sId) {
          handleReset();
        }
      }
    } catch (err) {
      console.error("Failed to delete chat session", err);
      alert("Failed to delete chat session. Please try again.");
    }
  };

  useEffect(() => {
    localStorage.setItem('chat_prefs', JSON.stringify(chatPrefs));
  }, [chatPrefs]);

  const handleTogglePin = (e, sId) => {
    e.stopPropagation();
    setChatPrefs(prev => ({ ...prev, [sId]: { ...prev[sId], pinned: !prev[sId]?.pinned } }));
    setOpenMenuId(null);
  };

  const handleToggleArchive = (e, sId) => {
    e.stopPropagation();
    setChatPrefs(prev => ({ ...prev, [sId]: { ...prev[sId], archived: !prev[sId]?.archived } }));
    setOpenMenuId(null);
  };

  const handleStartRename = (e, sId, currentTitle) => {
    e.stopPropagation();
    setEditingSessionId(sId);
    setEditingTitle(currentTitle);
    setOpenMenuId(null);
  };

  const handleSaveRename = (e, sId) => {
    e.stopPropagation();
    if (editingTitle.trim()) {
      setChatPrefs(prev => ({ ...prev, [sId]: { ...prev[sId], title: editingTitle.trim() } }));
    }
    setEditingSessionId(null);
  };

  // Load chatbot-enabled services for this org
  const loadServices = useCallback(async (isInitial = false) => {
    if (isInitial) {
      setLoadingServices(true);
    }
    try {
      const result = await APIbridge.callMethod('agent.getChatbotServices');
      const data = Array.isArray(result?.data) ? result.data : [];

      // Only update services state if the data actually changed to prevent UI shaking
      setServices(currentServices => {
        if (JSON.stringify(currentServices) === JSON.stringify(data)) return currentServices;
        return data;
      });

      // Update selectedService only if necessary to avoid infinite loop
      setSelectedService(current => {
        if (data.length === 0) return null;
        if (!current) return data[0];

        const updated = data.find(s => s.id === current.id);
        if (!updated) return current;

        // Only update if content actually changed (avoiding ref-equality loop)
        const hasChanged = JSON.stringify(updated) !== JSON.stringify(current);
        return hasChanged ? updated : current;
      });
    } catch (e) {
      console.error('Failed to load chatbot services', e);
    } finally {
      if (isInitial) {
        setLoadingServices(false);
      }
    }
  }, []);

  useEffect(() => {
    loadServices(true);
    // Listen for chatbot updates instead of polling every 2-3 minutes
    const handleUpdate = () => loadServices(false);
    window.addEventListener('scanify_chatbot_updated', handleUpdate);
    return () => {
      window.removeEventListener('scanify_chatbot_updated', handleUpdate);
    };
  }, [loadServices]);

  // Lock all parent scrolls when chat is open to prevent double scrollbars
  useEffect(() => {
    const lockedElements = [];

    // Lock body and html
    const originalHtml = document.documentElement.style.overflow;
    const originalBody = document.body.style.overflow;
    document.documentElement.style.setProperty('overflow', 'hidden', 'important');
    document.body.style.setProperty('overflow', 'hidden', 'important');
    lockedElements.push({ el: document.documentElement, style: originalHtml });
    lockedElements.push({ el: document.body, style: originalBody });

    // Find and lock any scrollable parents (like the main content area)
    let parent = document.getElementById('chat-page-root')?.parentElement;
    while (parent && parent !== document.body) {
      const style = window.getComputedStyle(parent);
      if (style.overflowY === 'auto' || style.overflowY === 'scroll' || style.overflow === 'auto') {
        lockedElements.push({ el: parent, style: parent.style.overflow });
        parent.style.setProperty('overflow', 'hidden', 'important');
      }
      parent = parent.parentElement;
    }

    return () => {
      lockedElements.forEach(({ el, style }) => {
        el.style.overflow = style;
      });
    };
  }, []);

  // Scroll to bottom on new message
  useEffect(() => {
    if (scrollRef.current) {
      scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
    }
  }, [messages, loading]);

  // Auto-resize input textarea and toggle single-line vs multi-line layout
  useEffect(() => {
    if (inputRef.current) {
      inputRef.current.style.height = 'auto';
      const scrollHeight = inputRef.current.scrollHeight;
      // Single line height is ~28px. If scrollHeight > 36px or contains newline, it is multi-line
      const isMulti = Boolean(input && (scrollHeight > 36 || input.includes('\n')));
      setIsMultiLine(prev => (prev !== isMulti ? isMulti : prev));
      if (isMulti || isVoiceListening) {
        inputRef.current.style.height = `${Math.min(Math.max(scrollHeight, 44), 200)}px`;
        if (isVoiceListening) {
          inputRef.current.scrollTop = inputRef.current.scrollHeight;
        }
      } else {
        inputRef.current.style.height = '';
      }
    } else {
      setIsMultiLine(false);
    }
  }, [input, isVoiceListening]);

  const handleSend = async (e, forcedText) => {
    const text = forcedText || input.trim();
    if (!text || !selectedService || loading) return;

    const userMsg = { role: 'user', text };
    setMessages(prev => [...prev, userMsg]);
    setInput('');
    setLoading(true);

    try {
      const result = await APIbridge.callMethod(
        'agent.chatWithAgent',
        {
          agent_id: selectedService.chatbot_agent_id,
          message: text,
          session_id: sessionId,
        }
      );

      const answer = result?.answer || 'I could not find an answer. Please try rephrasing your question.';
      setMessages(prev => [...prev, { role: 'bot', text: answer }]);
      if (result?.session_id) setSessionId(result.session_id);
      loadChatHistory(selectedService.chatbot_agent_id);
    } catch (e) {
      console.error('Chat execution error:', e);
      // Suppress all technical details and stack traces from the UI
      const fallbackMsg = "Unable to process your request right now.\n\nPlease try again.";
      setMessages(prev => [...prev, { role: 'bot', text: fallbackMsg }]);
    } finally {
      setLoading(false);
      inputRef.current?.focus();
    }
  };

  const handleKeyDown = (e) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      if (isVoiceListening) {
        return; // Don't submit while listening to voice
      }
      e.preventDefault();
      handleSend();
    }
  };

  const handleReset = () => {
    setMessages([]);
    setSessionId(`chat-${Date.now()}`);
    if (selectedService) loadChatHistory(selectedService.chatbot_agent_id);
    inputRef.current?.focus();
  };

  const handleServiceChange = (svc) => {
    setSelectedService(svc);
    setMessages([]);
    setSessionId(`chat-${Date.now()}`);
    setShowDropdown(false);
  };

  // ── Loading state ───────────────────────────────────────────────────────────
  if (loadingServices && services.length === 0) {
    return (
      <div className="flex flex-col items-center justify-center min-h-[60vh] gap-4">
        <div className="w-10 h-10 border-2 border-teal-500/20 border-t-teal-500 rounded-full animate-spin" />
        <p className="text-xs font-black text-slate-400 uppercase tracking-widest animate-pulse">Loading Chatbots...</p>
      </div>
    );
  }

  // ── No chatbots configured ──────────────────────────────────────────────────
  if (services.length === 0) {
    return (
      <div className="flex flex-col items-center justify-center min-h-[60vh] gap-4 text-center">
        <div className="w-20 h-20 rounded-3xl bg-slate-100 flex items-center justify-center">
          <Bot size={36} className="text-slate-300" />
        </div>
        <div>
          <h2 className="text-xl font-black text-slate-700">No Chatbots Enabled</h2>
          <p className="text-sm text-slate-400 mt-1 max-w-sm">
            Ask your administrator to enable the Chatbot for one or more AI Agent Services in the Admin App.
          </p>
        </div>
      </div>
    );
  }

  const mappedSessions = [...historySessions].map(s => ({
    ...s,
    isPinned: chatPrefs[s.sessionId]?.pinned || false,
    isArchived: chatPrefs[s.sessionId]?.archived || false,
    displayTitle: chatPrefs[s.sessionId]?.title || s.preview || 'Empty chat'
  }));

  const activeSessions = mappedSessions.filter(s => !s.isArchived).sort((a, b) => {
    if (a.isPinned !== b.isPinned) return a.isPinned ? -1 : 1;
    return new Date(b.updatedAt) - new Date(a.updatedAt);
  });

  const archivedSessions = mappedSessions.filter(s => s.isArchived).sort((a, b) => {
    return new Date(b.updatedAt) - new Date(a.updatedAt);
  });

  return (
    <div id="chat-page-root" className="flex h-full w-full gap-4 px-4 py-4 overflow-hidden antialiased transition-all duration-300">
      <style>{`
        .custom-scrollbar::-webkit-scrollbar {
          width: 5px;
        }
        .custom-scrollbar::-webkit-scrollbar-track {
          background: transparent;
        }
        .custom-scrollbar::-webkit-scrollbar-thumb {
          background: #e2e8f0;
          border-radius: 10px;
        }
        .custom-scrollbar::-webkit-scrollbar-thumb:hover {
          background: #cbd5e1;
        }
      `}</style>
      {/* Sidebar: Chat History */}
      <AnimatePresence>
        {showHistory && (
          <motion.div
            initial={{ width: 0, opacity: 0, marginLeft: 0 }}
            animate={{ width: 256, opacity: 1, marginLeft: 0 }}
            exit={{ width: 0, opacity: 0, marginLeft: -16 }}
            className="flex-shrink-0 bg-slate-50/30 rounded-2xl border border-slate-200 shadow-[0_2px_20px_rgb(0,0,0,0.04)] overflow-hidden flex flex-col"
          >
            <div className="p-4 border-b border-slate-100 flex items-center justify-between bg-transparent">
              <h3 className="text-xs font-black text-slate-500 uppercase tracking-widest flex items-center gap-1">
                <Clock size={14} className="text-slate-400" />
                Chat History
              </h3>
              <div className="flex gap-1">
                <button onClick={handleReset} title="New Chat" className="p-1.5 bg-white border border-slate-200 rounded-lg hover:border-blue-300 hover:text-blue-600 transition-colors shadow-sm">
                  <Plus size={14} />
                </button>
                <button onClick={() => setShowHistory(false)} title="Close History" className="p-1.5 bg-white border border-slate-200 rounded-lg hover:border-rose-300 hover:text-rose-600 transition-colors shadow-sm">
                  <X size={14} />
                </button>
              </div>
            </div>
            <div className="flex-1 overflow-y-auto p-2 custom-scrollbar overscroll-contain w-full h-full flex flex-col">
              {loadingHistory ? (
                <div className="flex justify-center py-8"><Loader2 size={16} className="animate-spin text-slate-300" /></div>
              ) : activeSessions.length === 0 && archivedSessions.length === 0 ? (
                <div className="text-center py-8 px-4 flex-1">
                  <MessageCircle size={24} className="mx-auto text-slate-200 mb-2" />
                  <p className="text-xs text-slate-400 font-medium">No previous chats</p>
                </div>
              ) : (
                <div className="flex flex-col flex-1">
                  {archivedSessions.length > 0 && (
                    <div className="mb-2">
                      <button
                        onClick={() => setShowArchived(!showArchived)}
                        className="w-full flex items-center justify-between px-3 py-2 text-xs font-bold text-slate-500 bg-slate-50 hover:bg-slate-100 rounded-lg transition-colors"
                      >
                        <span className="flex items-center gap-1.5"><Archive size={14} /> Archived Chats ({archivedSessions.length})</span>
                        {showArchived ? <ChevronDown size={14} /> : <ChevronRight size={14} />}
                      </button>
                    </div>
                  )}

                  <div className="flex flex-col gap-0.5 pb-4">
                    {(showArchived ? archivedSessions : activeSessions).map(session => (
                      <div
                        key={session.sessionId}
                        onClick={() => handleSessionSelect(session)}
                        className={`group relative text-left px-3 py-2 transition-all text-sm cursor-pointer rounded-xl ${sessionId === session.sessionId
                          ? 'bg-slate-50 border-l-4 border-blue-500 shadow-sm'
                          : 'bg-transparent border-l-4 border-transparent hover:bg-slate-50'
                          }`}
                      >
                        {editingSessionId === session.sessionId ? (
                          <div className="flex items-center gap-1 mb-1" onClick={e => e.stopPropagation()}>
                            <input
                              autoFocus
                              value={editingTitle}
                              onChange={e => setEditingTitle(e.target.value)}
                              onKeyDown={e => e.key === 'Enter' && handleSaveRename(e, session.sessionId)}
                              className="flex-1 text-sm font-bold bg-white border border-blue-300 rounded px-1.5 py-0.5 outline-none text-slate-800 w-full"
                            />
                            <button onClick={e => handleSaveRename(e, session.sessionId)} className="text-blue-600 hover:bg-blue-100 p-1 rounded">
                              <Check size={12} />
                            </button>
                          </div>
                        ) : (
                          <div className="flex items-center justify-between gap-2">
                            <p className={`font-bold truncate flex-1 ${sessionId === session.sessionId ? 'text-slate-900' : 'text-slate-600'}`} title={session.displayTitle}>
                              {session.isPinned && <Pin size={10} className="inline mr-1 text-amber-500 fill-amber-500 mb-0.5" />}
                              {session.displayTitle}
                            </p>
                            
                            <div className="relative" onClick={e => e.stopPropagation()}>
                              <button
                                onClick={(e) => {
                                  e.stopPropagation();
                                  setOpenMenuId(openMenuId === session.sessionId ? null : session.sessionId);
                                }}
                                className="p-1 text-slate-400 hover:text-slate-700 hover:bg-slate-200 rounded opacity-0 group-hover:opacity-100 transition-opacity"
                              >
                                <MoreHorizontal size={14} />
                              </button>

                              {/* 3-Dot Dropdown Menu */}
                              {openMenuId === session.sessionId && (
                                <div className="absolute right-0 top-full mt-1 w-44 bg-white border border-slate-200 shadow-xl rounded-xl py-1.5 z-50 overflow-hidden text-slate-700">
                                  <button
                                    onClick={e => handleTogglePin(e, session.sessionId)}
                                    className="w-full text-left px-3 py-2 text-[13px] font-semibold hover:bg-slate-50 transition-colors flex items-center gap-2"
                                  >
                                    <Pin size={14} className={session.isPinned ? "fill-amber-500 text-amber-500" : "text-slate-400"} /> {session.isPinned ? 'Unpin chat' : 'Pin chat'}
                                  </button>
                                  <button
                                    onClick={e => handleStartRename(e, session.sessionId, session.displayTitle)}
                                    className="w-full text-left px-3 py-2 text-[13px] font-semibold hover:bg-slate-50 transition-colors flex items-center gap-2"
                                  >
                                    <Edit2 size={14} className="text-slate-400" /> Rename
                                  </button>
                                  <button
                                    onClick={e => handleToggleArchive(e, session.sessionId)}
                                    className="w-full text-left px-3 py-2 text-[13px] font-semibold hover:bg-slate-50 transition-colors flex items-center gap-2"
                                  >
                                    {session.isArchived ? <ArchiveRestore size={14} className="text-slate-400" /> : <Archive size={14} className="text-slate-400" />} {session.isArchived ? 'Unarchive' : 'Archive'}
                                  </button>
                                  <div className="h-px bg-slate-100 my-1 mx-2" />
                                  <button
                                    onClick={(e) => { e.stopPropagation(); setDeleteConfirmSessionId(session.sessionId); setOpenMenuId(null); }}
                                    className="w-full text-left px-3 py-2 text-[13px] font-semibold hover:bg-rose-50 text-rose-500 transition-colors flex items-center gap-2"
                                  >
                                    <Trash2 size={14} className="text-rose-500" /> Delete
                                  </button>
                                </div>
                              )}
                            </div>
                          </div>
                        )}
                        
                        <p className="text-[10px] text-slate-400 mt-0.5">
                          {new Date(session.updatedAt).toLocaleDateString()} {new Date(session.updatedAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                        </p>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Main Chat Area */}
      <div className="flex-1 flex flex-col overflow-hidden h-full">
        {/* Header */}
        <motion.div
          initial={{ opacity: 0, y: -10 }}
          animate={{ opacity: 1, y: 0 }}
          className="flex items-center justify-between py-3 px-6 flex-shrink-0 bg-transparent z-10"
        >
          <div className="flex items-center gap-8">
            <div className="flex items-center gap-3">
              <div className={`w-12 h-12 flex items-center justify-center ${!selectedService?.chatbot_logo ? 'rounded-2xl bg-slate-100 border border-slate-200 shadow-sm overflow-hidden' : ''}`}>
                {selectedService?.chatbot_logo ? (
                  <img src={selectedService.chatbot_logo} alt="Bot Logo" className="w-full h-full object-contain drop-shadow-md scale-110" />
                ) : (
                  <MessageSquare size={20} className="text-slate-600" />
                )}
              </div>
              <div>
                <h1 className="text-xl font-black text-slate-800 tracking-tight">
                  {selectedService?.chatbot_title || 'Data Assistant'}
                </h1>
                <p className="text-[10px] font-bold text-slate-400 uppercase tracking-widest">
                  {selectedService?.name || 'SQL'} Powered Intelligence
                </p>
              </div>
            </div>

            <div className="flex items-center gap-2 mt-1">
              {/* Chat History Toggle */}
              <div className="relative group flex items-center">
                <button
                  onClick={() => setShowHistory(!showHistory)}
                  className={`p-2 rounded-full transition-all flex items-center justify-center focus:outline-none focus:ring-2 focus:ring-blue-500/20 active:scale-95 ${showHistory ? 'bg-blue-50 text-blue-600' : 'text-slate-500 hover:bg-slate-100 hover:text-blue-600'}`}
                >
                  <MessagesSquare size={20} />
                </button>
                <div className="absolute left-0 top-[calc(100%+8px)] w-48 bg-slate-800 text-white rounded-xl py-2.5 px-3 opacity-0 group-hover:opacity-100 transition-opacity pointer-events-none shadow-xl z-50 text-left border border-slate-700">
                  <p className="font-bold text-[11px] uppercase tracking-wider text-slate-300 mb-1">Chat History</p>
                  <p className="text-xs text-slate-100">View your previous conversations</p>
                </div>
              </div>

              {/* New Chat Button */}
              <div className="relative group flex items-center">
                <button
                  onClick={handleReset}
                  className="p-2 rounded-full transition-all flex items-center justify-center focus:outline-none focus:ring-2 focus:ring-blue-500/20 active:scale-95 text-slate-500 hover:bg-slate-100 hover:text-blue-600"
                >
                  <Plus size={20} />
                </button>
                <div className="absolute left-0 top-[calc(100%+8px)] w-32 bg-slate-800 text-white rounded-xl py-2.5 px-3 opacity-0 group-hover:opacity-100 transition-opacity pointer-events-none shadow-xl z-50 text-left border border-slate-700">
                  <p className="font-bold text-[11px] uppercase tracking-wider text-slate-300 mb-1">New Chat</p>
                  <p className="text-xs text-slate-100">Start a fresh conversation</p>
                </div>
              </div>
            </div>
          </div>

          {/* Dataset Selector Dropdown */}
          <div className="flex items-center gap-2">
            <div className="relative">
              <button
                id="chatbot-dataset-selector"
                onClick={() => setShowDropdown(v => !v)}
                className="flex items-center gap-2 bg-white border border-slate-200 rounded-xl px-4 py-2.5 text-sm font-bold text-slate-700 hover:bg-slate-50 transition-all shadow-sm"
              >
                <Sparkles size={14} className="text-blue-500" />
                {selectedService?.name || 'Select Chatbot'}
                <ChevronDown size={13} className={`text-slate-400 transition-transform ${showDropdown ? 'rotate-180' : ''}`} />
              </button>
              <AnimatePresence>
                {showDropdown && (
                  <motion.div
                    initial={{ opacity: 0, y: -8 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, y: -8 }}
                    className="absolute right-0 top-full mt-2 bg-white border border-slate-200 rounded-xl shadow-xl z-50 min-w-[200px] overflow-hidden"
                  >
                    {services.map(svc => (
                      <button
                        key={svc.id}
                        onClick={() => handleServiceChange(svc)}
                        className={`w-full text-left px-4 py-3 text-sm transition-colors hover:bg-slate-50
                        ${selectedService?.id === svc.id
                            ? 'bg-slate-50 border-l-2 border-blue-500 font-bold text-slate-900'
                            : 'font-medium text-slate-600 border-l-2 border-transparent'
                          }`}
                      >
                        <p className="font-bold">{svc.name}</p>
                        <p className="text-[10px] text-slate-400 truncate">{svc.chatbot_agent_id || 'No Agent Assigned'}</p>
                      </button>
                    ))}
                  </motion.div>
                )}
              </AnimatePresence>
            </div>
          </div>
        </motion.div>

        {/* Chat Window */}
        <div className="flex-1 bg-slate-50/30 flex flex-col relative overflow-hidden">
          {/* Messages Area */}
          <div
            ref={scrollRef}
            className={`flex-1 px-6 custom-scrollbar overscroll-contain flex flex-col ${
              messages.length === 0
                ? 'overflow-y-auto justify-start items-center'
                : 'overflow-y-auto py-4 space-y-7'
            }`}
          >
            {messages.length === 0 ? (
              <div className="flex flex-col justify-center items-center w-full pt-1 sm:pt-3 pb-2 flex-shrink-0">
                <EmptyChat service={selectedService} />
              </div>
            ) : (
              <>
                {messages.map((msg, i) => (
                  <MessageBubble 
                    key={i} 
                    msg={msg} 
                    index={i} 
                    onRetry={(text) => handleSend(null, text)} 
                    userAvatar={customAvatar}
                    userInitial={userInitial}
                  />
                ))}

                {/* Typing indicator */}
                {loading && (
                  <motion.div
                    initial={{ opacity: 0, y: 8 }}
                    animate={{ opacity: 1, y: 0 }}
                    className="flex items-end gap-3"
                  >
                    <div className="w-8 h-8 rounded-full bg-blue-600 flex items-center justify-center shadow-sm">
                      <Bot size={14} className="text-white" />
                    </div>
                    <div className="bg-white border border-slate-200 rounded-2xl rounded-bl-sm px-4 py-3 shadow-[0_2px_10px_rgb(0,0,0,0.02)] flex items-center gap-2">
                      <Loader2 size={14} className="animate-spin text-blue-500" />
                      <span className="text-xs text-slate-500 font-medium">Analyzing your data...</span>
                    </div>
                  </motion.div>
                )}
              </>
            )}
          </div>

          {/* Input Bar */}
          <div className="px-4 pb-4 pt-1 bg-transparent">
            <div className="max-w-3xl mx-auto w-full flex flex-col gap-3">
              
              {/* Rectangle Input Box UI */}
              <div
                className={`bg-white border border-slate-200 focus-within:border-blue-400 focus-within:ring-4 focus-within:ring-blue-500/10 transition-all shadow-[0_4px_20px_rgba(0,0,0,0.04)] ${
                  isMultiLine || isVoiceListening
                    ? 'rounded-xl p-3 sm:p-3.5 flex flex-col justify-between'
                    : 'rounded-xl pl-4 pr-2 py-2 flex items-center gap-2'
                }`}
              >
                <textarea
                  ref={inputRef}
                  id="chatbot-input"
                  value={input}
                  onChange={e => {
                    if (!isVoiceListening) setInput(e.target.value);
                  }}
                  onKeyDown={handleKeyDown}
                  placeholder={isVoiceListening ? 'Listening to your voice...' : `Ask anything about ${selectedService?.chatbot_title || 'Data Assistant'}...`}
                  rows={1}
                  disabled={loading || !selectedService}
                  readOnly={isVoiceListening}
                  className={`bg-transparent text-[15px] font-medium text-slate-800 placeholder-slate-400 outline-none resize-none disabled:opacity-50 ${
                    isVoiceListening ? 'cursor-default select-text' : ''
                  } ${
                    isMultiLine || isVoiceListening
                      ? 'w-full leading-relaxed px-2 py-0.5 min-h-[44px] max-h-56 overflow-y-auto custom-scrollbar'
                      : 'flex-1 py-1.5 h-[28px] overflow-hidden leading-normal'
                  }`}
                  style={{ maxHeight: '200px' }}
                />

                {/* Action Toolbar Row */}
                <div className={`flex items-center ${isMultiLine || isVoiceListening ? 'justify-between pt-1.5 w-full' : 'gap-1.5 flex-shrink-0'}`}>
                  {(isMultiLine || isVoiceListening) && (
                    <div className="flex items-center gap-2 text-xs font-semibold text-slate-500 pl-1.5">
                      {isVoiceListening && (
                        <>
                          <span className="relative flex h-2.5 w-2.5">
                            <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-rose-400 opacity-75"></span>
                            <span className="relative inline-flex rounded-full h-2.5 w-2.5 bg-rose-500"></span>
                          </span>
                          <span className="text-slate-600 font-semibold tracking-tight">Listening to your voice...</span>
                        </>
                      )}
                    </div>
                  )}

                  <div className="flex items-center gap-2 ml-auto">
                    <VoiceInputButton
                      input={input}
                      setInput={setInput}
                      isListening={isVoiceListening}
                      onListeningChange={setIsVoiceListening}
                      inputRef={inputRef}
                      disabled={loading || !selectedService}
                    />

                    {!isVoiceListening && (
                      <div className="relative group flex items-center justify-center">
                        <button
                          id="chatbot-send-btn"
                          onClick={(e) => handleSend(e, null)}
                          disabled={loading || !input.trim() || !selectedService}
                          aria-label="Send message"
                          className="flex-shrink-0 w-10 h-10 rounded-full bg-blue-600 text-white flex items-center justify-center shadow-md hover:shadow-lg hover:bg-blue-700 hover:scale-105 active:scale-95 transition-all disabled:opacity-50 disabled:scale-100 disabled:shadow-none disabled:bg-slate-200 disabled:text-slate-400"
                        >
                          <Send size={18} className={input.trim() ? "ml-0.5" : ""} />
                        </button>

                        {/* Custom Notched Tooltip matching 2nd image */}
                        {Boolean(input.trim() && !loading && selectedService) && (
                          <div className="absolute bottom-full mb-2 left-1/2 -translate-x-1/2 opacity-0 group-hover:opacity-100 transition-opacity duration-200 pointer-events-none bg-slate-800 text-white text-xs font-semibold px-3 py-1.5 rounded shadow-xl whitespace-nowrap border border-slate-700 z-[300]">
                            Send message
                            <div className="absolute -bottom-1 left-1/2 -translate-x-1/2 w-2 h-2 bg-slate-800 border-r border-b border-slate-700 rotate-45"></div>
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                </div>
              </div>

              {/* Suggested Questions placed directly below input (hidden when typing starts without moving layout) */}
              {messages.length === 0 && (
                <div
                  className={`grid grid-cols-1 md:grid-cols-2 gap-3 mb-2 transition-opacity duration-150 ${
                    input.trim()
                      ? 'invisible opacity-0 pointer-events-none select-none'
                      : 'visible opacity-100'
                  }`}
                  aria-hidden={Boolean(input.trim())}
                >
                  {(selectedService?.starter_prompts?.filter(p => p?.trim())?.length > 0
                    ? selectedService.starter_prompts.filter(p => p?.trim())
                    : [
                        `What is the total PO value?`,
                        `List all documents from last month.`,
                        `Show me last 5 extracted documents.`,
                        `Which vendor has the highest total amount?`,
                      ]
                  ).map((s, i) => (
                    <button
                      key={i}
                      tabIndex={input.trim() ? -1 : 0}
                      onClick={() => handleSend(null, s)}
                      className="text-left text-[13px] font-semibold text-slate-600 bg-white border border-slate-200 rounded-xl p-3.5 hover:border-blue-400 hover:shadow-md hover:text-blue-700 transition-all flex items-center justify-between group"
                    >
                      <span className="truncate pr-2">{s}</span>
                      <ChevronRight size={14} className="text-slate-300 group-hover:text-blue-500 transition-colors flex-shrink-0" />
                    </button>
                  ))}
                </div>
              )}

              <p className="text-[11px] text-slate-400 text-center font-medium mt-1">
                Powered by Kodivian Agentic AI · Data is queried directly from your PostgreSQL
              </p>
            </div>
          </div>
        </div>
      </div>

      <ConfirmDialog
        open={!!deleteConfirmSessionId}
        title="Delete Chat Session?"
        message="Are you sure you want to delete this chat session? This cannot be undone."
        confirmLabel="Delete"
        cancelLabel="Cancel"
        tone="rose"
        onCancel={() => setDeleteConfirmSessionId(null)}
        onConfirm={handleDeleteSession}
      />
    </div>
  );
}
