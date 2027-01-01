import { useState, useRef, useEffect, useCallback } from 'react';
import { Search, Bell, ShieldAlert, User, LogOut, Lock, ChevronDown, Settings, FileText, Archive, Box, Tag, Search as SearchIcon, SlidersHorizontal } from 'lucide-react';
import { useNavigate, useLocation } from 'react-router-dom';
import { useApp } from '../../context/AppContext';
import { motion, AnimatePresence } from 'framer-motion';
import APIbridge from '../../services/APIbridge';

import NotificationCenter from '../notifications/NotificationCenter';
import CriticalAlertsDropdown from '../notifications/CriticalAlertsDropdown';
import CabinetSearchModal from '../documents/CabinetSearchModal';
import { CABINET_SEARCH_STORAGE_KEY } from '../../utils/cabinetSearchUtils';

const iconMap = {
    'Workspace': Box,
    'Cabinet': Archive,
    'Document': FileText,
    'Tag': Tag
};

const Header = () => {
    const { user, organisation, logout, cabinets } = useApp();
    const navigate = useNavigate();
    const location = useLocation();

    // State declarations
    const [isProfileOpen, setIsProfileOpen] = useState(false);
    const [isNotifOpen, setIsNotifOpen] = useState(false);
    const [unreadCount, setUnreadCount] = useState(0);
    const [isCriticalOpen, setIsCriticalOpen] = useState(false);
    const [criticalUnreadCount, setCriticalUnreadCount] = useState(0);
    const [isCabinetSearchOpen, setIsCabinetSearchOpen] = useState(false);

    // Global Search State
    const [searchQuery, setSearchQuery] = useState('');
    const [searchResults, setSearchResults] = useState([]);
    const [isSearchOpen, setIsSearchOpen] = useState(false);
    const [searchLoading, setSearchLoading] = useState(false);
    const [activeIndex, setActiveIndex] = useState(-1);

    // Refs
    const profileRef = useRef(null);
    const notifRef = useRef(null);
    const criticalRef = useRef(null);
    const searchRef = useRef(null);

    const refreshUnreadCount = useCallback(async () => {
        try {
            const [count, countsObj] = await Promise.all([
                APIbridge.getUnreadNotificationCount(),
                APIbridge.getNotificationCounts?.().catch(() => null),
            ]);
            setUnreadCount(count);
            if (countsObj && typeof countsObj.critical_unread === 'number') {
                setCriticalUnreadCount(countsObj.critical_unread);
            }
        } catch {
            // ignore
        }
    }, []);

    // 4-second lightweight polling & instant custom-event listener
    useEffect(() => {
        refreshUnreadCount();
        const interval = setInterval(() => {
            if (document.visibilityState === 'visible') {
                refreshUnreadCount();
            }
        }, 4000);

        const handleUpdate = () => {
            refreshUnreadCount();
        };

        window.addEventListener('scanify_notifications_updated', handleUpdate);
        window.addEventListener('storage', handleUpdate);

        return () => {
            clearInterval(interval);
            window.removeEventListener('scanify_notifications_updated', handleUpdate);
            window.removeEventListener('storage', handleUpdate);
        };
    }, [refreshUnreadCount]);

    // Close all popups on route changes (location / hash / history)
    useEffect(() => {
        setIsProfileOpen(false);
        setIsNotifOpen(false);
        setIsCriticalOpen(false);
        setIsSearchOpen(false);
        setIsCabinetSearchOpen(false);
    }, [location]);

    useEffect(() => {
        const handleRouteOrHistoryChange = () => {
            setIsProfileOpen(false);
            setIsNotifOpen(false);
            setIsCriticalOpen(false);
            setIsSearchOpen(false);
            setIsCabinetSearchOpen(false);
        };
        window.addEventListener('hashchange', handleRouteOrHistoryChange, true);
        window.addEventListener('popstate', handleRouteOrHistoryChange, true);
        return () => {
            window.removeEventListener('hashchange', handleRouteOrHistoryChange, true);
            window.removeEventListener('popstate', handleRouteOrHistoryChange, true);
        };
    }, []);

    // Global capture-phase listeners for outside interaction (click, pointer, scroll, wheel, touch)
    useEffect(() => {
        if (!isProfileOpen && !isNotifOpen && !isSearchOpen) return;

        const handleOutsideInteraction = (e) => {
            if (isProfileOpen && profileRef.current && !profileRef.current.contains(e.target)) {
                setIsProfileOpen(false);
            }
            if (isNotifOpen && notifRef.current && !notifRef.current.contains(e.target)) {
                setIsNotifOpen(false);
            }
            if (isSearchOpen && searchRef.current && !searchRef.current.contains(e.target)) {
                setIsSearchOpen(false);
            }
        };

        const handleScrollOrMove = (e) => {
            // Allow smooth scrolling inside the notification center, profile menu, or search popup
            if (isNotifOpen && notifRef.current && e?.target && notifRef.current.contains(e.target)) {
                return;
            }
            if (isProfileOpen && profileRef.current && e?.target && profileRef.current.contains(e.target)) {
                return;
            }
            if (isSearchOpen && searchRef.current && e?.target && searchRef.current.contains(e.target)) {
                return;
            }

            setIsProfileOpen(false);
            setIsNotifOpen(false);
            setIsSearchOpen(false);
        };

        // Capture phase listeners ensure we catch interactions anywhere, even across nested scroll containers
        document.addEventListener('pointerdown', handleOutsideInteraction, true);
        document.addEventListener('mousedown', handleOutsideInteraction, true);
        document.addEventListener('touchstart', handleOutsideInteraction, true);
        document.addEventListener('click', handleOutsideInteraction, true);

        window.addEventListener('scroll', handleScrollOrMove, true);
        document.addEventListener('scroll', handleScrollOrMove, true);
        window.addEventListener('wheel', handleScrollOrMove, { capture: true, passive: true });
        document.addEventListener('wheel', handleScrollOrMove, { capture: true, passive: true });
        window.addEventListener('touchmove', handleScrollOrMove, { capture: true, passive: true });
        document.addEventListener('touchmove', handleScrollOrMove, { capture: true, passive: true });

        return () => {
            document.removeEventListener('pointerdown', handleOutsideInteraction, true);
            document.removeEventListener('mousedown', handleOutsideInteraction, true);
            document.removeEventListener('touchstart', handleOutsideInteraction, true);
            document.removeEventListener('click', handleOutsideInteraction, true);

            window.removeEventListener('scroll', handleScrollOrMove, true);
            document.removeEventListener('scroll', handleScrollOrMove, true);
            window.removeEventListener('wheel', handleScrollOrMove, { capture: true });
            document.removeEventListener('wheel', handleScrollOrMove, { capture: true });
            window.removeEventListener('touchmove', handleScrollOrMove, { capture: true });
            document.removeEventListener('touchmove', handleScrollOrMove, { capture: true });
        };
    }, [isProfileOpen, isNotifOpen, isSearchOpen]);

    useEffect(() => {
        const handleKeyDown = (e) => {
            // Global shortcut: Ctrl+K or Cmd+K
            if ((e.metaKey || e.ctrlKey) && e.key?.toLowerCase() === 'k') {
                e.preventDefault();
                const input = document.getElementById('global-search-input');
                if (input) input.focus();
            }

            // Keyboard navigation when search is open
            if (isSearchOpen) {
                if (e.key === 'ArrowDown') {
                    e.preventDefault();
                    setActiveIndex(prev => (prev < searchResults.length - 1 ? prev + 1 : prev));
                } else if (e.key === 'ArrowUp') {
                    e.preventDefault();
                    setActiveIndex(prev => (prev > 0 ? prev - 1 : prev));
                } else if (e.key === 'Enter' && activeIndex >= 0) {
                    e.preventDefault();
                    const selected = searchResults[activeIndex];
                    if (selected) {
                        handleNavigation(selected);
                    }
                } else if (e.key === 'Escape') {
                    setIsSearchOpen(false);
                }
            }
        };
        window.addEventListener('keydown', handleKeyDown);

        return () => {
            window.removeEventListener('keydown', handleKeyDown);
        };
    }, [isSearchOpen, searchResults, activeIndex]);

    useEffect(() => {
        if (!searchQuery.trim() || searchQuery.length < 2) {
            setSearchResults([]);
            setIsSearchOpen(false);
            setActiveIndex(-1);
            return;
        }

        const timer = setTimeout(async () => {
            setSearchLoading(true);
            try {
                const data = await APIbridge.callMethod('dashboard.globalSearch', { query: searchQuery });
                setSearchResults(data || []);
                setIsSearchOpen(true);
                setActiveIndex(data?.length > 0 ? 0 : -1);
            } catch (err) {
                console.error("Search failed", err);
            } finally {
                setSearchLoading(false);
            }
        }, 300);

        return () => clearTimeout(timer);
    }, [searchQuery]);

    const handleNavigation = (result) => {
        const route = result.link.replace('#', '');
        navigate(route);
        setIsSearchOpen(false);
        setSearchQuery('');
        setActiveIndex(-1);
    };

    const highlightText = (text, query) => {
        if (!query || !text) return text;
        const parts = text.split(new RegExp(`(${query})`, 'gi'));
        return (
            <span>
                {parts.map((part, i) =>
                    part.toLowerCase() === query.toLowerCase()
                        ? <b key={i} className="text-primary-600 font-black">{part}</b>
                        : part
                )}
            </span>
        );
    };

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

    const headerDisplayName = (user?.first_name || user?.last_name)
        ? `${user?.first_name || ''} ${user?.last_name || ''}`.trim()
        : (customProfile?.fullName || String(user?.full_name || user?.username || user?.name || user?.email || 'User'));
    const userInitial = (user?.first_name || customProfile?.firstName || user?.full_name || user?.username || user?.name || user?.email || 'U').charAt(0).toUpperCase();
    const roleLabel =
        user?.role === 'org_admin' ? 'Admin' :
        user?.role === 'super_admin' ? 'Super Admin' :
        user?.role === 'user' ? 'User' :
        user?.role ? (user.role.charAt(0).toUpperCase() + user.role.slice(1)) :
        'Admin';

    return (
        <header className="h-16 bg-white/95 backdrop-blur-md border-b border-slate-200 px-6 flex items-center justify-between sticky top-0 z-[100]">
            {/* Search Bar */}
            {/* Unified Global Search */}
            <div className="flex-1 max-w-xl relative group" ref={searchRef}>
                <div className="absolute left-4 top-1/2 -translate-y-1/2 text-slate-400 group-focus-within:text-slate-700 transition-colors pointer-events-none">
                    <Search size={16} />
                </div>
                <input
                    id="global-search-input"
                    type="text"
                    autoComplete="off"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    onFocus={() => searchQuery && setIsSearchOpen(true)}
                    placeholder="Search documents, workspaces, cabinets..."
                    className={`w-full bg-slate-50 border border-slate-200 rounded-xl py-2.5 pl-11 ${searchLoading ? 'pr-16' : 'pr-12'} text-sm text-slate-800 focus:outline-none focus:border-blue-400 focus:ring-4 focus:ring-blue-500/10 focus:bg-white transition-all shadow-sm`}
                />
                {searchLoading && (
                    <div className="absolute right-11 top-1/2 -translate-y-1/2">
                        <div className="w-3 h-3 border-2 border-slate-800 border-t-transparent rounded-full animate-spin" />
                    </div>
                )}
                <button
                    type="button"
                    id="cabinet-search-trigger-btn"
                    onClick={() => {
                        setIsSearchOpen(false);
                        setIsCabinetSearchOpen(true);
                    }}
                    title="Cabinet-Wise Document Search"
                    aria-label="Open Cabinet-Wise Document Search"
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1.5 rounded-lg bg-slate-100 hover:bg-indigo-50 text-slate-500 hover:text-[#3e4c84] border border-slate-200/80 hover:border-indigo-200 transition-all"
                >
                    <SlidersHorizontal size={14} />
                </button>

                {/* Results Dropdown Overlay */}
                <AnimatePresence>
                    {isSearchOpen && (
                        <>
                            <div className="fixed inset-0 z-[90]" onClick={() => setIsSearchOpen(false)} />
                            <motion.div
                                initial={{ opacity: 0, y: 10, scale: 0.98 }}
                                animate={{ opacity: 1, y: 0, scale: 1 }}
                                exit={{ opacity: 0, y: 10, scale: 0.98 }}
                                className="absolute left-0 mt-2 w-full bg-white rounded-2xl shadow-2xl border border-slate-200 p-2 z-[100] max-h-[400px] overflow-y-auto overflow-x-hidden scrollbar-hide"
                            >
                                {searchResults.length === 0 ? (
                                    <div className="flex flex-col items-center justify-center py-8 text-center">
                                        <div className="w-10 h-10 bg-slate-100 rounded-full flex items-center justify-center mb-2">
                                            <SearchIcon size={16} className="text-slate-500" />
                                        </div>
                                        <p className="text-[11px] font-bold text-slate-500 uppercase tracking-widest">No results for "{searchQuery}"</p>
                                    </div>
                                ) : (
                                    <div className="space-y-0.5">
                                        <p className="px-3 py-1.5 text-[9px] font-black text-slate-400 uppercase tracking-[2px]">Quick Results</p>
                                        {searchResults.map((r, idx) => {
                                            const Icon = iconMap[r.type] || FileText;
                                            return (
                                                <button
                                                    key={idx}
                                                    onClick={() => handleNavigation(r)}
                                                    onMouseEnter={() => setActiveIndex(idx)}
                                                    className={`w-full flex items-center gap-3 text-left p-3 rounded-xl transition-all ${activeIndex === idx ? 'bg-slate-50 ring-1 ring-slate-200' : 'hover:bg-slate-50/50'}`}
                                                >
                                                    <div className={`w-9 h-9 rounded-lg flex items-center justify-center transition-colors ${activeIndex === idx ? 'bg-slate-800 text-white shadow-sm' : 'bg-slate-100 text-slate-600'}`}>
                                                        <Icon size={16} />
                                                    </div>
                                                    <div className="flex-1 min-w-0">
                                                        <div className={`text-sm font-bold truncate ${activeIndex === idx ? 'text-slate-900' : 'text-slate-700'}`}>
                                                            {highlightText(r.title, searchQuery)}
                                                        </div>
                                                        <div className="text-[10px] text-slate-500 flex items-center gap-1.5 mt-0.5">
                                                            <span className="px-1 py-0.5 rounded-md bg-slate-100 border border-slate-200 font-black text-[7px] uppercase tracking-wider text-slate-600">{r.type}</span>
                                                            <span className="truncate text-slate-500">{highlightText(r.subtitle, searchQuery)}</span>
                                                        </div>
                                                    </div>
                                                    {activeIndex === idx && (
                                                        <div className="text-[10px] font-black text-slate-700 uppercase tracking-tighter mr-1 animate-pulse">Enter</div>
                                                    )}
                                                </button>
                                            );
                                        })}
                                    </div>
                                )}
                            </motion.div>
                        </>
                    )}
                </AnimatePresence>
            </div>

            <CabinetSearchModal
                isOpen={isCabinetSearchOpen}
                onClose={() => setIsCabinetSearchOpen(false)}
                cabinets={cabinets}
                onSearch={(filters, cabinetObj) => {
                    try {
                        sessionStorage.setItem(CABINET_SEARCH_STORAGE_KEY, JSON.stringify(filters));
                    } catch {
                        // ignore storage errors
                    }
                    setIsCabinetSearchOpen(false);
                    const wsId = cabinetObj?.workspace_id || cabinetObj?.workspace || '';
                    const wsQuery = wsId ? `&workspace=${encodeURIComponent(wsId)}` : '';
                    navigate(`/documents?cabinet=${encodeURIComponent(filters.cabinet)}${wsQuery}&cabSearch=1`, {
                        state: { cabinetSearchFilters: filters },
                    });
                }}
            />

            {/* Action Icons */}
            <div className="flex items-center gap-2">
                {/* Critical Risk Inbox (Fraud High Risk & Low Extraction Confidence) */}
                <div className="relative" ref={criticalRef}>
                    <button
                        onClick={() => {
                            setIsCriticalOpen(!isCriticalOpen);
                            setIsNotifOpen(false);
                            setIsProfileOpen(false);
                        }}
                        className={`relative p-2.5 rounded-xl transition-all border ${
                            criticalUnreadCount > 0
                                ? 'bg-rose-50/80 hover:bg-rose-100/80 text-rose-600 border-rose-200/80'
                                : 'hover:bg-slate-100 text-slate-600 hover:text-slate-900 border-transparent hover:border-slate-200'
                        }`}
                        title="Critical Risk Inbox (Fraud High Risk & Low Confidence)"
                    >
                        <ShieldAlert size={19} />
                        {criticalUnreadCount > 0 && (
                            <span className="absolute top-1.5 right-1.5 min-w-[18px] h-[18px] px-1 bg-rose-600 text-white text-[10px] font-black flex items-center justify-center rounded-full border-2 border-white shadow-sm animate-pulse">
                                {criticalUnreadCount > 99 ? '99+' : criticalUnreadCount}
                            </span>
                        )}
                    </button>

                    <AnimatePresence>
                        {isCriticalOpen && (
                            <CriticalAlertsDropdown
                                onClose={() => setIsCriticalOpen(false)}
                                onAlertAction={refreshUnreadCount}
                            />
                        )}
                    </AnimatePresence>
                </div>

                {/* Notification Bell */}
                <div className="relative" ref={notifRef}>
                    <button
                        onClick={() => {
                            setIsNotifOpen(!isNotifOpen);
                            setIsCriticalOpen(false);
                            setIsProfileOpen(false);
                        }}
                        className="relative p-2.5 rounded-xl hover:bg-slate-100 text-slate-600 hover:text-slate-900 transition-all border border-transparent hover:border-slate-200"
                        title="Notifications"
                    >
                        <Bell size={19} />
                        {unreadCount > 0 && (
                            <span className="absolute top-1.5 right-1.5 min-w-[18px] h-[18px] px-1 bg-rose-500 text-white text-[10px] font-black flex items-center justify-center rounded-full border-2 border-white shadow-sm animate-pulse">
                                {unreadCount > 99 ? '99+' : unreadCount}
                            </span>
                        )}
                    </button>

                    <AnimatePresence>
                        {isNotifOpen && (
                            <NotificationCenter
                                onClose={() => setIsNotifOpen(false)}
                                onNotificationAction={refreshUnreadCount}
                            />
                        )}
                    </AnimatePresence>
                </div>

                <div className="h-8 w-[1px] bg-slate-200 mx-2"></div>

                <div className="relative" ref={profileRef}>
                    <button
                        onClick={() => {
                            setIsProfileOpen(!isProfileOpen);
                            setIsNotifOpen(false);
                        }}
                        className="flex items-center gap-2.5 pl-2 py-1.5 pr-2 hover:bg-slate-50 rounded-xl transition-all group cursor-pointer"
                    >
                        <div className="w-8 h-8 rounded-full bg-teal-600 flex items-center justify-center text-white overflow-hidden shadow-sm flex-shrink-0 font-bold text-sm select-none">
                            {customAvatar ? (
                                <img src={customAvatar} alt="User" className="w-full h-full object-cover" />
                            ) : (
                                <span>{userInitial}</span>
                            )}
                        </div>
                        <div className="text-left hidden sm:block">
                            <div className="flex items-center gap-1.5">
                                <span className="text-xs font-bold text-slate-800 leading-tight truncate max-w-[130px]" title={headerDisplayName}>
                                    {headerDisplayName}
                                </span>
                                <ChevronDown size={13} className={`text-slate-400 transition-transform ${isProfileOpen ? 'rotate-180' : ''}`} />
                            </div>
                            <div className="text-[10px] text-slate-500 font-semibold mt-0.5 uppercase tracking-wider truncate max-w-[140px]">
                                {roleLabel}
                            </div>
                        </div>
                    </button>

                    <AnimatePresence>
                        {isProfileOpen && (
                            <motion.div
                                initial={{ opacity: 0, y: 8, scale: 0.96 }}
                                animate={{ opacity: 1, y: 0, scale: 1 }}
                                exit={{ opacity: 0, y: 8, scale: 0.96 }}
                                transition={{ duration: 0.15, ease: "easeOut" }}
                                className="absolute right-0 mt-2 w-64 bg-white rounded-2xl shadow-xl border border-slate-100 p-2.5 z-[100] overflow-hidden"
                            >
                                {/* Signed In Header Box */}
                                <div className="bg-slate-50/90 rounded-xl p-3 mb-2 border border-slate-100">
                                    <div className="flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-wider mb-1 text-emerald-700">
                                        <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse" />
                                        <span>SIGNED IN AS</span>
                                    </div>
                                    <div className="text-xs font-bold text-slate-900 truncate">
                                        {user?.email || user?.username || '—'}
                                    </div>
                                </div>

                                {/* Menu Actions */}
                                <div className="space-y-1">
                                    <button
                                        onClick={() => {
                                            navigate('/profile');
                                            setIsProfileOpen(false);
                                        }}
                                        className="w-full flex items-center gap-3 px-3 py-2 rounded-xl text-slate-700 hover:text-slate-900 hover:bg-slate-50 font-bold text-xs transition-all text-left group cursor-pointer"
                                    >
                                        <div className="w-7 h-7 rounded-lg bg-slate-100 border border-slate-200/60 flex items-center justify-center text-slate-600 group-hover:text-slate-900 group-hover:bg-slate-200/70 transition-colors">
                                            <Settings size={14} />
                                        </div>
                                        <span className="font-bold text-slate-800 group-hover:text-slate-900">My Profile</span>
                                    </button>

                                    <div className="h-px bg-slate-100 my-1" />

                                    <button
                                        onClick={() => {
                                            setIsProfileOpen(false);
                                            logout();
                                        }}
                                        className="w-full flex items-center gap-3 px-3 py-2 rounded-xl text-rose-600 hover:bg-rose-50/80 font-bold text-xs transition-all text-left group cursor-pointer"
                                    >
                                        <div className="w-7 h-7 rounded-lg bg-rose-50 border border-rose-100 flex items-center justify-center text-rose-600 group-hover:bg-rose-100/80 transition-colors">
                                            <LogOut size={14} />
                                        </div>
                                        <span className="font-bold text-rose-600">Sign Out</span>
                                    </button>
                                </div>
                            </motion.div>
                        )}
                    </AnimatePresence>
                </div>
            </div>
        </header>
    );
};

export default Header;
