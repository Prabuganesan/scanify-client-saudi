import { useEffect, useMemo, useState, useRef, useCallback } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { useApp } from '../../context/AppContext';
import { Activity, Archive, BarChart3, Bell, Bot, ChevronDown, ChevronLeft, ChevronRight, Cpu, FileText, FlaskConical, FolderTree, GitBranch, GitCompare, LayoutDashboard, Layers, Mail, MessageSquare, Plug, Settings, ShieldAlert, ShieldCheck, Tag, Trash, Trash2 } from 'lucide-react';
import { motion, AnimatePresence } from 'framer-motion';
import { clsx } from 'clsx';
import { twMerge } from 'tailwind-merge';
import APIbridge from '../../services/APIbridge';

function cn(...inputs) { return twMerge(clsx(inputs)); }

const formatLogoSrc = (logo) => {
  if (!logo) return null;
  if (logo.startsWith('data:') || logo.startsWith('http') || logo.startsWith('/') || logo.startsWith('.')) {
    return logo;
  }
  return `data:image/png;base64,${logo}`;
};

const getOrgInitials = (name) => {
  const text = String(name || 'Client').trim();
  const parts = text.split(/\s+/).filter(Boolean);
  if (parts.length === 0) return 'C';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0] || ''}${parts[1][0] || ''}`.toUpperCase();
};

const navGroups = [
  {
    items: [
      { name: 'Dashboard', icon: LayoutDashboard, path: '/dashboard' },
    ]
  },
  {
    items: [
      { 
        name: 'Document Management', 
        icon: FolderTree, 
        subItems: [
          { name: 'Workspaces', icon: FolderTree, path: '/workspaces' },
          { name: 'Cabinets',   icon: Archive,    path: '/cabinets' },
          { name: 'Tag Library', icon: Tag,        path: '/tags' },
        ]
      },
    ]
  },
  {
    items: [
      {
        name: 'AI Tools',
        icon: Cpu,
        subItems: [
          { name: 'Email Processor',  icon: Mail,          path: '/email-processor' },
          { name: 'Fraud Detection',  icon: ShieldAlert,   path: '/fraud-dashboard' },
          { name: 'GST Validator',    icon: ShieldCheck,   path: '/validation' },
          { name: 'Matching',         icon: Layers,        path: '/three-way-matching' },
          { name: 'PDF Playground',   icon: FlaskConical,  path: '/pdf-playground' },
        ]
      }
    ]
  },
  {
    items: [
      {
        name: 'Reports',
        icon: BarChart3,
        path: '/reports',
        requiresAdmin: true
      }
    ]
  },
  {
    items: [
      {
        name: 'Workflows',
        icon: GitBranch,
        path: '/workflows',
        requiresAdmin: true,
        requiresWorkflowEnabled: true
      }
    ]
  },
  {
    items: [
      {
        name: 'Settings & Admin',
        icon: Settings,
        subItems: [
          { name: 'Document Schemas', icon: FileText,      path: '/schemas',        requiresAdmin: true },
          { name: 'Integrations',    icon: Plug,          path: '/integrations',   requiresAdmin: true },
          { name: 'Agent Service',   icon: Bot,           path: '/agent-services', requiresAdmin: true },
          { name: 'Chatbot Settings', icon: Settings,     path: '/chatbot-config', requiresAdmin: true },
        ]
      }
    ]
  },
  {
    items: [
      { name: 'Admin Console', icon: ShieldCheck, path: '/admin-console', requiresAdmin: true, requiresAdminConsole: true },
    ]
  },
  {
    items: [
      { name: 'Notifications', icon: Bell, path: '/notifications' },
    ]
  },
  {
    items: [
      { name: 'Trash',  icon: Trash2, path: '/trash' },
    ]
  }
];


const Sidebar = () => {
  const { user, organisation, activeWorkspace } = useApp();

  // Smart Sidebar State - Explicit expand toggle (no auto-expand on sidebar hover)
  const [isExpanded, setIsExpanded] = useState(() => {
    return localStorage.getItem('scanify_sidebar_pinned') === 'true';
  });

  const [expandedMenus, setExpandedMenus] = useState({});
  const [flyoutMenu, setFlyoutMenu] = useState(null); // { item, top }
  const flyoutTimerRef = useRef(null);

  const toggleExpand = () => {
    setIsExpanded(prev => {
      const next = !prev;
      localStorage.setItem('scanify_sidebar_pinned', String(next));
      return next;
    });
    setFlyoutMenu(null);
  };

  useEffect(() => {
    const width = isExpanded ? '260px' : '72px';
    document.documentElement.style.setProperty('--sidebar-width', width);
  }, [isExpanded]);

  const [badges, setBadges] = useState({ pending_qc: 0, pending_approvals: 0, unread_notifications: 0 });
  const [enabledIntegrations, setEnabledIntegrations] = useState([]);
  const [hasChatbot, setHasChatbot] = useState(false);
  const [hasWorkflowCabinets, setHasWorkflowCabinets] = useState(false);
  const [showGreeting, setShowGreeting] = useState(false);
  const navigate = useNavigate();
  const location = useLocation();

  const checkWorkflowCabinets = useCallback(async () => {
    try {
      const cabinets = await APIbridge.getCabinets();
      if (!Array.isArray(cabinets) || cabinets.length === 0) {
        setHasWorkflowCabinets(false);
        return;
      }
      const hasAny = cabinets.some((cab) => {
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
      setHasWorkflowCabinets(hasAny);
    } catch (err) {
      console.warn('Failed to check workflow cabinets in sidebar:', err);
    }
  }, []);

  useEffect(() => {
    checkWorkflowCabinets();
    const handleToggle = () => {
      checkWorkflowCabinets();
    };
    window.addEventListener('scanify_cabinet_workflow_toggled', handleToggle);
    return () => {
      window.removeEventListener('scanify_cabinet_workflow_toggled', handleToggle);
    };
  }, [checkWorkflowCabinets]);

  useEffect(() => {
    let timeout;
    const interval = setInterval(() => {
      setShowGreeting(true);
      timeout = setTimeout(() => setShowGreeting(false), 3000);
    }, 20000); // every 20 seconds
    
    const initialTimeout = setTimeout(() => {
      setShowGreeting(true);
      timeout = setTimeout(() => setShowGreeting(false), 3000);
    }, 3000);

    return () => {
      clearInterval(interval);
      clearTimeout(timeout);
      clearTimeout(initialTimeout);
    };
  }, []);
  const isConfigAdmin = user?.role === 'org_admin' || user?.role === 'super_admin';

  const isActive = (path) => {
    if (!path) return false;
    if (location.pathname === '/cabinets' && location.state?.fromWorkspace) {
      return path === '/workspaces';
    }
    if ((location.pathname === '/file-passwords' || location.pathname === '/email-cabinet-tracking') && path === '/email-processor') {
      return true;
    }
    if (path === '/three-way-matching' && (location.pathname === '/three-way-matching' || location.pathname.includes('/3way-match') || (location.pathname.includes('/2way-match') && location.state?.fromMatchingHub))) {
      return true;
    }
    return location.pathname === path ||
      (path === '/dashboard' && (location.pathname === '/' || location.pathname === '/dashboard'));
  };

  const isGroupActive = (subItems) => {
    return subItems?.some(item => isActive(item.path));
  };

  const toggleMenu = (menuName) => {
    setExpandedMenus(prev => ({
      ...prev,
      [menuName]: !prev[menuName]
    }));
  };

  useEffect(() => {
    if (!isExpanded) {
      setExpandedMenus({});
    } else {
      // Ensure the active group is open, while preserving other groups that the user opened
      setExpandedMenus(prev => {
        const next = { ...prev };
        navGroups.forEach(group => {
          group.items.forEach(item => {
            if (item.subItems && isGroupActive(item.subItems)) {
              next[item.name] = true;
            }
          });
        });
        return next;
      });
    }
  }, [isExpanded, location.pathname]);


  useEffect(() => {
    let cancelled = false;
    const loadInitialData = async () => {
      try {
        const [integrations, chatbotResult, chatbotConfigs] = await Promise.all([
          APIbridge.callMethod('org.getEnabledIntegrations').catch(() => []),
          APIbridge.callMethod('agent.getChatbotServices').catch(() => ({ data: [] })),
          APIbridge.client.get('/org/chatbot-config').catch(() => null)
        ]);
        if (!cancelled) {
          setEnabledIntegrations(integrations || []);
          const activeServices = (Array.isArray(chatbotResult?.data) && chatbotResult.data.length > 0) ? chatbotResult.data : [];
          const activeConfigs = (Array.isArray(chatbotConfigs?.data) && chatbotConfigs.data.some(c => Boolean(c.chatbot_enabled))) ? chatbotConfigs.data : [];
          const isEnabled = activeServices.length > 0 || activeConfigs.length > 0;
          setHasChatbot(isEnabled);
        }
      } catch (e) {
        console.warn('Failed to load initial data in sidebar', e);
      }
    };
    loadInitialData();

    const handleChatbotUpdate = () => loadInitialData();
    window.addEventListener('scanify_chatbot_updated', handleChatbotUpdate);

    return () => {
      cancelled = true;
      window.removeEventListener('scanify_chatbot_updated', handleChatbotUpdate);
    };
  }, []);

  useEffect(() => {
    let cancelled = false;
    const loadStats = async () => {
      try {
        const [stats, unreadNotifs] = await Promise.all([
          APIbridge.callMethod('dashboard.getDashboardStats', {
            workspace: activeWorkspace || null
          }).catch(() => null),
          APIbridge.getUnreadNotificationCount().catch(() => 0)
        ]);
        if (cancelled) return;
        setBadges({
          pending_qc: Number(stats?.pending_qc || 0),
          pending_approvals: Number(stats?.pending_approvals || 0),
          unread_notifications: Number(unreadNotifs || 0),
        });
      } catch (e) {
        if (!cancelled) setBadges({ pending_qc: 0, pending_approvals: 0, unread_notifications: 0 });
      }
    };
    loadStats();
    const interval = setInterval(loadStats, 30000);
    return () => {
      cancelled = true;
      clearInterval(interval);
    };
  }, [activeWorkspace]);

  const navGroupsWithBadges = useMemo(() => {
    return navGroups.map(group => {
      const filterItems = (items) => items.filter(item => {
        if (item.requiresAdmin && !isConfigAdmin) return false;
        if (item.requiresAdminConsole && organisation?.admin_console_enabled === false) return false;
        if (item.requiresWorkflowEnabled && !hasWorkflowCabinets) return false;
        const list = Array.isArray(enabledIntegrations) ? enabledIntegrations.map(i => typeof i === 'string' ? i.toUpperCase() : i.integration_key?.toUpperCase() || i) : [];
        if (item.path === '/email-processor') {
          return ['GMAIL', 'OUTLOOK', 'ZOHOMAIL', 'ZOHO_MAIL'].some(key => list.includes(key));
        }
        if (item.requiresChatbot) {
          return hasChatbot;
        }
        return true;
      });

      return {
        ...group,
        items: group.items.map(item => {
          let badge = item.badge;
          if (item.badgeKey && badges[item.badgeKey] !== undefined) {
            badge = badges[item.badgeKey];
          }
          if (item.subItems) {
            return { ...item, badge, subItems: filterItems(item.subItems) };
          }
          return { ...item, badge };
        }).filter(item => {
          if (item.subItems) return item.subItems.length > 0;
          return filterItems([item]).length > 0;
        })
      };
    }).filter(group => group.items.length > 0);
  }, [isConfigAdmin, organisation?.admin_console_enabled, enabledIntegrations, hasChatbot, badges, hasWorkflowCabinets]);

  // Collapsed Sidebar Flyout Popout Event Handlers
  const handleItemMouseEnter = (item, e) => {
    if (isExpanded) return;
    if (flyoutTimerRef.current) clearTimeout(flyoutTimerRef.current);
    const rect = e.currentTarget.getBoundingClientRect();
    setFlyoutMenu({
      item,
      top: rect.top,
    });
  };

  const handleItemMouseLeave = () => {
    if (isExpanded) return;
    flyoutTimerRef.current = setTimeout(() => {
      setFlyoutMenu(null);
    }, 150);
  };

  const handleFlyoutMouseEnter = () => {
    if (flyoutTimerRef.current) clearTimeout(flyoutTimerRef.current);
  };

  const handleFlyoutMouseLeave = () => {
    flyoutTimerRef.current = setTimeout(() => {
      setFlyoutMenu(null);
    }, 150);
  };

  const renderNavItem = (item, isSubItem = false, isLastSubItem = false) => {
    const active = isActive(item.path);
    const targetPath = (() => {
      if (item.path !== '/documents') return item.path;
      const params = new URLSearchParams();
      if (activeWorkspace) params.set('workspace', activeWorkspace);
      const qs = params.toString();
      return qs ? `${item.path}?${qs}` : item.path;
    })();

    return (
      <button
        key={item.name}
        onClick={() => {
          // When navigating to the Dashboard, always clear the persisted
          // active-cabinet state so the main (user) dashboard opens,
          // not the last-viewed cabinet dashboard.
          if (item.path === '/dashboard') {
            try {
              sessionStorage.removeItem('last_active_cabinet_id');
              localStorage.removeItem('scanify_last_active_cabinet_id');
            } catch (_) {}
          }
          navigate(targetPath);
        }}
        onMouseEnter={(e) => !isSubItem && handleItemMouseEnter(item, e)}
        onMouseLeave={() => !isSubItem && handleItemMouseLeave()}
        className={cn(
          "w-full flex items-center transition-all duration-200 group relative overflow-hidden",
          !isExpanded && !isSubItem ? "justify-center h-11 px-0 rounded-xl" : "",
          isExpanded && (isSubItem ? "h-9 rounded-lg pl-7 pr-3 gap-2.5 ml-4" : "h-11 rounded-lg px-3 gap-3"),
          active
            ? (isSubItem ? "bg-white/10 text-white font-bold" : "bg-blue-600 text-white font-bold shadow-lg shadow-blue-500/30")
            : (isSubItem ? "text-white/60 hover:text-white hover:bg-white/5" : "text-white/70 hover:text-white hover:bg-white/10")
        )}
      >
        {isSubItem && isExpanded && (
          <>
            {/* Tree Branch Line - Top Half */}
            <div
              className={cn(
                "absolute left-2.5 top-0 h-1/2 w-3.5 border-l border-b transition-colors pointer-events-none",
                active ? "border-blue-400" : "border-white/20 group-hover:border-white/50",
                isLastSubItem && "rounded-bl-md"
              )}
            />
            {/* Tree Branch Line - Bottom Half Continuation */}
            {!isLastSubItem && (
              <div
                className={cn(
                  "absolute left-2.5 top-1/2 h-1/2 border-l transition-colors pointer-events-none",
                  active ? "border-blue-400" : "border-white/20 group-hover:border-white/50"
                )}
              />
            )}
          </>
        )}

        {!isSubItem && (
          <item.icon
            size={20}
            className={cn("flex-shrink-0 transition-all duration-200", active ? "scale-105 text-white" : "group-hover:scale-110 text-white/70 group-hover:text-white")}
          />
        )}

        <AnimatePresence>
          {isExpanded && (
            <motion.span
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.2 }}
              className={cn("whitespace-nowrap tracking-wide text-left flex-1", isSubItem ? "text-[13px]" : "text-[14px]")}
            >
              {item.name}
            </motion.span>
          )}
        </AnimatePresence>

        {isExpanded && item.badge !== undefined && item.badge !== null && (
          <span
            className={cn(
              "ml-auto text-[11px] font-bold px-2 py-0.5 rounded-full flex-shrink-0 transition-all",
              item.badge > 0
                ? "bg-rose-500 text-white shadow-sm"
                : active ? "text-white/80" : "text-white/50"
            )}
          >
            {item.badge}
          </span>
        )}

        {!isExpanded && item.badge > 0 && (
          <span className="absolute top-2 right-2 w-2 h-2 bg-rose-500 rounded-full shadow-sm" />
        )}
      </button>
    );
  };

  const renderDropdownGroup = (item) => {
    const isExpandedMenu = expandedMenus[item.name];
    const groupActive = isGroupActive(item.subItems);

    return (
      <div 
        key={item.name} 
        className="flex flex-col"
        onMouseEnter={(e) => handleItemMouseEnter(item, e)}
        onMouseLeave={handleItemMouseLeave}
      >
        <button
          onClick={() => {
            if (!isExpanded) {
              toggleExpand();
            } else {
              toggleMenu(item.name);
            }
          }}
          className={cn(
            "w-full flex items-center transition-all duration-200 group relative overflow-hidden",
            !isExpanded ? "justify-center h-11 px-0 rounded-xl" : "gap-3 px-3 h-11 rounded-lg",
            groupActive && !isExpandedMenu 
              ? (isExpanded ? "bg-white/[0.04] text-white font-medium" : "bg-blue-600/30 text-blue-300 font-medium border border-blue-400/30") 
              : "text-white/70 hover:text-white hover:bg-white/10",
            isExpandedMenu && isExpanded && "text-white"
          )}
        >
          <item.icon
            size={20}
            className={cn("flex-shrink-0 transition-all duration-200", groupActive ? "text-blue-400" : "text-white/70 group-hover:text-white group-hover:scale-110")}
          />

          <AnimatePresence>
            {isExpanded && (
              <>
                <motion.span
                  initial={{ opacity: 0 }}
                  animate={{ opacity: 1 }}
                  exit={{ opacity: 0 }}
                  transition={{ duration: 0.2 }}
                  className="text-[14px] whitespace-nowrap tracking-wide flex-1 text-left"
                >
                  {item.name}
                </motion.span>
                <motion.div
                  initial={{ opacity: 0 }}
                  animate={{ opacity: 1, rotate: isExpandedMenu ? 180 : 0 }}
                  exit={{ opacity: 0 }}
                  transition={{ duration: 0.3, ease: [0.4, 0, 0.2, 1] }}
                  className="flex-shrink-0"
                >
                  <ChevronDown size={16} className={cn("transition-colors duration-300", isExpandedMenu ? "opacity-70" : "opacity-50 group-hover:opacity-100")} />
                </motion.div>
              </>
            )}
          </AnimatePresence>
          {!isExpanded && groupActive && (
            <span className="absolute top-2 right-2 w-2 h-2 bg-blue-500 rounded-full shadow-sm" />
          )}
        </button>

        <AnimatePresence>
          {isExpanded && isExpandedMenu && (
            <motion.div
              initial={{ height: 0, opacity: 0 }}
              animate={{ height: 'auto', opacity: 1 }}
              exit={{ height: 0, opacity: 0 }}
              transition={{ duration: 0.3, ease: [0.4, 0, 0.2, 1] }}
              className="overflow-hidden flex flex-col space-y-1 mt-1 pr-1"
            >
              {item.subItems.map((subItem, idx) => 
                renderNavItem(subItem, true, idx === item.subItems.length - 1)
              )}
            </motion.div>
          )}
        </AnimatePresence>
      </div>
    );
  };


  return (
    <motion.div
      animate={{ width: isExpanded ? 260 : 72 }}
      transition={{ type: 'spring', bounce: 0, duration: 0.3 }}
      className="h-screen flex flex-col relative z-[150] flex-shrink-0 shadow-[0_8px_30px_rgb(0,0,0,0.4)] overflow-visible"
      style={{ background: '#0B132B' }}
    >
      {/* Floating Edge Expand/Collapse Circular Arrow Button (Matches Reference Screenshot) */}
      <button
        onClick={toggleExpand}
        className="absolute -right-3.5 top-5 z-[250] w-7 h-7 rounded-full bg-[#1E293B] text-white/90 hover:text-white hover:bg-blue-600 border border-white/20 hover:border-blue-400 shadow-[0_4px_12px_rgba(0,0,0,0.5)] flex items-center justify-center transition-all duration-200 hover:scale-110 group cursor-pointer backdrop-blur-md"
        title={isExpanded ? "Collapse Sidebar" : "Expand Sidebar"}
      >
        {isExpanded ? (
          <ChevronLeft size={14} className="group-hover:-translate-x-0.5 transition-transform" />
        ) : (
          <ChevronRight size={14} className="group-hover:translate-x-0.5 transition-transform" />
        )}
      </button>

      {/* Logo Header */}
      <div className="p-3 h-16 flex items-center border-b border-white/10 flex-shrink-0 relative overflow-hidden">
        {isExpanded ? (
          <div className="flex items-center gap-3 w-full min-w-0 pr-4">
            <div className="flex-shrink-0 flex items-center justify-center w-10 h-10">
              {formatLogoSrc(organisation?.branding_logo || organisation?.logo) ? (
                <img src={formatLogoSrc(organisation?.branding_logo || organisation?.logo)} alt="Logo" className="w-10 h-10 object-contain rounded-lg shadow-sm bg-white p-0.5" />
              ) : (
                <div className="w-10 h-10 rounded-lg bg-gradient-to-br from-indigo-500 to-purple-600 flex items-center justify-center text-white text-[14px] font-black tracking-widest shadow-sm">
                  {getOrgInitials(organisation?.name || organisation?.client_name)}
                </div>
              )}
            </div>
            <span className="font-bold text-lg tracking-tight text-white whitespace-nowrap overflow-hidden text-ellipsis">
              {organisation?.name || organisation?.client_name || 'Scanify'}
            </span>
          </div>
        ) : (
          <div className="flex items-center justify-center w-full">
            <div className="flex-shrink-0 flex items-center justify-center w-9 h-9">
              {formatLogoSrc(organisation?.branding_logo || organisation?.logo) ? (
                <img src={formatLogoSrc(organisation?.branding_logo || organisation?.logo)} alt="Logo" className="w-9 h-9 object-contain rounded-lg shadow-sm bg-white p-0.5" />
              ) : (
                <div className="w-9 h-9 rounded-lg bg-gradient-to-br from-indigo-500 to-purple-600 flex items-center justify-center text-white text-[13px] font-black tracking-widest shadow-sm">
                  {getOrgInitials(organisation?.name || organisation?.client_name)}
                </div>
              )}
            </div>
          </div>
        )}
      </div>

      {/* Navigation */}
      <nav className="flex-1 px-3 py-4 space-y-4 overflow-y-auto overflow-x-hidden [&::-webkit-scrollbar]:hidden [-ms-overflow-style:none] [scrollbar-width:none]">
        {navGroupsWithBadges.map((group, groupIdx) => (
          <div key={groupIdx} className="space-y-1 w-full" style={{ minWidth: isExpanded ? 236 : 48 }}>
             {group.items.map((item) => {
                if (item.subItems) {
                  return renderDropdownGroup(item);
                }
                return renderNavItem(item);
             })}
          </div>
        ))}
      </nav>

      {/* Floating AI Assistant Button on Sidebar Edge */}
      <div className="absolute left-1/2 -translate-x-1/2 bottom-8 z-[200] flex flex-col items-center justify-center">
        <AnimatePresence>
          {showGreeting && (
            <motion.div
              initial={{ opacity: 0, y: 10, scale: 0.8 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: 5, scale: 0.9 }}
              transition={{ duration: 0.2 }}
              className="absolute -top-12 bg-white text-[#3b82f6] text-xs font-black px-3 py-1.5 rounded-2xl shadow-lg border border-blue-100 whitespace-nowrap pointer-events-none drop-shadow-md z-10"
            >
              Hi! 👋
              <div className="absolute -bottom-1 left-1/2 -translate-x-1/2 w-2 h-2 bg-white border-r border-b border-blue-100 rotate-45"></div>
            </motion.div>
          )}
        </AnimatePresence>

        <button
          onClick={() => navigate('/chat')}
          className="relative w-16 h-16 hover:-translate-y-1 hover:scale-110 active:scale-95 transition-all duration-300 group flex items-center justify-center"
        >
          <img 
            src="assets/kodivian_scanify/kodivian-scanify-ai-logo.png" 
            alt="AI Assistant" 
            className={`w-full h-full object-contain transition-all duration-500 ${
              showGreeting ? 'scale-110 drop-shadow-[0_0_15px_rgba(59,130,246,0.8)] -translate-y-1' : 'drop-shadow-lg'
            }`} 
          />

          <div className="absolute left-full ml-3 top-1/2 -translate-y-1/2 opacity-0 group-hover:opacity-100 transition-opacity duration-300 pointer-events-none bg-slate-800 text-white text-xs font-semibold px-3 py-1.5 rounded shadow-xl whitespace-nowrap border border-slate-700 z-[300]">
            AI Assistant
            <div className="absolute top-1/2 -left-1 -translate-y-1/2 w-2 h-2 bg-slate-800 border-l border-b border-slate-700 rotate-45"></div>
          </div>
        </button>
      </div>

      {/* Floating Flyout Popout for Collapsed Sidebar */}
      <AnimatePresence>
        {!isExpanded && flyoutMenu && (
          <motion.div
            initial={{ opacity: 0, x: -8, scale: 0.95 }}
            animate={{ opacity: 1, x: 0, scale: 1 }}
            exit={{ opacity: 0, x: -8, scale: 0.95 }}
            transition={{ duration: 0.15, ease: 'easeOut' }}
            onMouseEnter={handleFlyoutMouseEnter}
            onMouseLeave={handleFlyoutMouseLeave}
            style={{
              position: 'fixed',
              left: '78px',
              top: `${Math.min(flyoutMenu.top, Math.max(12, window.innerHeight - 280))}px`,
              zIndex: 9999,
            }}
            className="flex flex-col gap-1.5 items-start pointer-events-auto"
          >
            {/* Title / Header Badge */}
            <div 
              onClick={() => {
                if (!flyoutMenu.item.subItems && flyoutMenu.item.path) {
                  navigate(flyoutMenu.item.path);
                  setFlyoutMenu(null);
                }
              }}
              className={cn(
                "px-3 py-1.5 rounded-lg text-xs font-bold text-white flex items-center gap-2 shadow-xl border transition-all cursor-pointer",
                isActive(flyoutMenu.item.path) || isGroupActive(flyoutMenu.item.subItems)
                  ? "bg-blue-600 text-white border-blue-400/40 shadow-blue-500/30"
                  : "bg-[#1E293B] text-white border-white/20 hover:bg-blue-600 hover:border-blue-400/40"
              )}
            >
              <flyoutMenu.item.icon size={15} className="flex-shrink-0" />
              <span className="whitespace-nowrap">{flyoutMenu.item.name}</span>
            </div>

            {/* Sub-Items Panel if item has subItems */}
            {flyoutMenu.item.subItems && flyoutMenu.item.subItems.length > 0 && (
              <div className="w-56 bg-[#0B132B]/95 backdrop-blur-xl border border-white/15 rounded-xl shadow-[0_12px_40px_rgba(0,0,0,0.7)] p-1.5 flex flex-col space-y-1 overflow-hidden">
                {flyoutMenu.item.subItems.map((subItem) => {
                  const active = isActive(subItem.path);
                  return (
                    <button
                      key={subItem.name}
                      onClick={() => {
                        navigate(subItem.path);
                        setFlyoutMenu(null);
                      }}
                      className={cn(
                        "w-full flex items-center gap-3 px-3 py-2 rounded-lg text-xs font-medium transition-all text-left group/sub",
                        active
                          ? "bg-blue-600 text-white font-bold shadow-md shadow-blue-500/30"
                          : "text-white/80 hover:text-white hover:bg-white/10"
                      )}
                    >
                      <subItem.icon
                        size={15}
                        className={cn(
                          "flex-shrink-0 transition-transform duration-200 group-hover/sub:scale-110",
                          active ? "text-white" : "text-white/60 group-hover/sub:text-white"
                        )}
                      />
                      <span className="truncate flex-1">{subItem.name}</span>
                    </button>
                  );
                })}
              </div>
            )}
          </motion.div>
        )}
      </AnimatePresence>
    </motion.div>
  );
};

export default Sidebar;
