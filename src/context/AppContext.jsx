/* eslint-disable react/prop-types */
import { createContext, useContext, useState, useEffect, useCallback } from 'react';
import APIbridge from '../services/APIbridge';

const AppContext = createContext();

export const AppProvider = ({ children }) => {
    const getStored = (key) => {
        try {
            return localStorage.getItem(key);
        } catch {
            return null;
        }
    };
    const [user, setUser] = useState(null);
    const [organisation, setOrganisation] = useState(null);
    const [workspaces, setWorkspaces] = useState([]);
    const [activeWorkspace, setActiveWorkspace] = useState(() => getStored('scanify_active_workspace'));
    const [activeCabinet, setActiveCabinet] = useState(() => getStored('scanify_active_cabinet'));
    const [activeCabinetPermissions, setActiveCabinetPermissions] = useState(null);
    const [cabinets, setCabinets] = useState([]);
    const [loading, setLoading] = useState(true);

    const buildOrganisation = useCallback((loggedUser) => {
        if (!loggedUser) return null;
        const displayName = loggedUser.org_display_name || loggedUser.org_name || 'Client Portal';
        const logo = loggedUser.org_logo || '';
        const savedTz = localStorage.getItem('scanify_custom_timezone');
        return {
            name: displayName,
            display_name: displayName,
            client_name: displayName,
            branding_logo: logo,
            logo,
            context_path: loggedUser.org_context_path || '',
            timezone: savedTz || loggedUser.org_timezone || 'Asia/Kolkata',
            admin_console_enabled: loggedUser.admin_console_enabled !== false && loggedUser.adminConsoleEnabled !== false,
        };
    }, []);

    useEffect(() => {
        const handleTzChange = (e) => {
            const newTz = e?.detail || localStorage.getItem('scanify_custom_timezone');
            if (newTz) {
                setOrganisation(prev => prev ? { ...prev, timezone: newTz } : prev);
                setUser(prev => prev ? { ...prev, org_timezone: newTz } : prev);
            }
        };
        window.addEventListener('scanify_timezone_changed', handleTzChange);
        return () => window.removeEventListener('scanify_timezone_changed', handleTzChange);
    }, []);

    const fetchWorkspaces = useCallback(async () => {
        const list = await APIbridge.getList('Scanify Workspace', {
            fields: '["name", "workspace_name", "description", "storage_used", "status", "creation", "owner"]',
            filters: { status: 'Active' }
        });
        const valid = Array.isArray(list) ? list : [];
        setWorkspaces(valid);
        if (!activeWorkspace && valid.length > 0) {
            setActiveWorkspace(valid[0].name);
        }
    }, [activeWorkspace]);

    const fetchCabinets = useCallback(async (workspaceName) => {
        const ws = workspaceName || activeWorkspace;
        if (!ws) {
            setCabinets([]);
            return [];
        }
        const list = await APIbridge.getList('Scanify Cabinet', {
            fields: '["name", "cabinet_name", "description", "file_count", "storage_used", "status", "workspace", "versioning_enabled", "encryption_enabled", "ai_agent_service", "assigned_mailbox"]',
            filters: { workspace: ws, status: 'Active' }
        });
        const valid = Array.isArray(list) ? list : [];

        // Enrich each cabinet with agent_service_type from the linked AI Agent Service record
        const serviceNames = [...new Set(valid.map(c => c.ai_agent_service).filter(Boolean))];
        const serviceTypeMap = {};
        const serviceNameMap = {};
        if (serviceNames.length > 0) {
            try {
                const res = await APIbridge.client.get('/org/ai-services');
                const serviceRecords = res.data?.services || [];
                serviceRecords.forEach(s => {
                    // ID is usually s.name or s.id from this endpoint
                    const sid = s.name || s.id;
                    serviceTypeMap[sid] = s.service_type || 'General';
                    serviceNameMap[sid] = s.service_name || s.name || s.id;
                });
            } catch (e) {
                console.warn('Failed to fetch agent service types', e);
            }
        }
        const enriched = valid.map(c => ({
            ...c,
            agent_service_type: serviceTypeMap[c.ai_agent_service] || '',
            agent_service_name: serviceNameMap[c.ai_agent_service] || ''
        }));

        setCabinets(enriched);
        return enriched;
    }, [activeWorkspace]);

    // Initial Load - Get User and Workspaces
    useEffect(() => {
        let isMounted = true;
        const init = async () => {
            try {
                // Safety race: never stay stuck on loading screen longer than 5 seconds
                const userPromise = APIbridge.getLoggedUser();
                const timeoutPromise = new Promise((resolve) => setTimeout(() => resolve(null), 5000));
                const loggedUser = await Promise.race([userPromise, timeoutPromise]);
                
                if (!isMounted) return;

                if (loggedUser) {
                    setUser(loggedUser);
                    setOrganisation(buildOrganisation(loggedUser));
                    setLoading(false);

                    // Fetch workspaces asynchronously without blocking initial render
                    fetchWorkspaces().catch((wsErr) => {
                        console.warn("Initial workspace fetch error:", wsErr);
                    });
                } else {
                    setUser(null);
                    localStorage.removeItem('client_token');
                    localStorage.removeItem('client_user');
                    localStorage.removeItem('admin_token');
                    localStorage.removeItem('admin_user');
                    setLoading(false);
                }
            } catch (error) {
                console.error("Initialization Error:", error);
                if (isMounted) {
                    setUser(null);
                    setWorkspaces([]);
                    setActiveWorkspace(null);
                    localStorage.removeItem('client_token');
                    localStorage.removeItem('client_user');
                    localStorage.removeItem('admin_token');
                    localStorage.removeItem('admin_user');
                    setLoading(false);
                }
            }
        };
        init();
        return () => {
            isMounted = false;
        };
    // Initial bootstrap should run once; later workspace changes are handled by dedicated effects below.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    }, []);

    useEffect(() => {
        if (!activeWorkspace && workspaces.length > 0) {
            setActiveWorkspace(workspaces[0].name);
        }
    }, [activeWorkspace, workspaces]);

    useEffect(() => {
        try {
            if (activeWorkspace) localStorage.setItem('scanify_active_workspace', activeWorkspace);
            else localStorage.removeItem('scanify_active_workspace');
        } catch {
            // noop
        }
    }, [activeWorkspace]);

    useEffect(() => {
        try {
            if (activeCabinet) localStorage.setItem('scanify_active_cabinet', activeCabinet);
            else localStorage.removeItem('scanify_active_cabinet');
        } catch {
            // noop
        }
    }, [activeCabinet]);

    useEffect(() => {
        if (!activeWorkspace) {
            setCabinets([]);
            setActiveCabinet(null);
            return;
        }
        fetchCabinets(activeWorkspace).catch((e) => {
            console.warn("Failed to fetch cabinets", e);
            setCabinets([]);
            setActiveCabinet(null);
        });
    }, [activeWorkspace, fetchCabinets]);

    useEffect(() => {
        let cancelled = false;
        const loadPermissions = async () => {
            if (!activeCabinet || !user) {
                setActiveCabinetPermissions(null);
                return;
            }
            if (user.role === 'org_admin' || user.role === 'super_admin') {
                setActiveCabinetPermissions({
                    can_view: true,
                    can_upload: true,
                    can_download: true,
                    can_edit: true,
                    can_delete: true,
                    can_version_upload: true,
                    can_bulk_download: true,
                    can_manage_settings: true,
                });
                return;
            }
            try {
                const perms = await APIbridge.getCabinetPermissions(activeCabinet);
                if (cancelled) return;
                if (perms && perms.length > 0) {
                    const userEmail = (user.email || '').toLowerCase();
                    const userName = (user.username || '').toLowerCase();
                    const matched = perms.find(
                        (p) =>
                            (p.username || '').toLowerCase() === userEmail ||
                            (user.username && (p.username || '').toLowerCase() === userName)
                    );
                    setActiveCabinetPermissions(matched || perms[0]);
                } else {
                    setActiveCabinetPermissions({
                        can_view: true,
                        can_upload: true,
                        can_download: true,
                        can_edit: true,
                        can_delete: true,
                        can_version_upload: true,
                        can_bulk_download: true,
                        can_manage_settings: true,
                    });
                }
            } catch (e) {
                console.warn('Failed to load cabinet permissions in AppContext', e);
                if (!cancelled) {
                    setActiveCabinetPermissions({
                        can_view: true,
                        can_upload: true,
                        can_download: true,
                        can_edit: true,
                        can_delete: true,
                        can_version_upload: true,
                        can_bulk_download: true,
                        can_manage_settings: false,
                    });
                }
            }
        };
        loadPermissions();
        return () => {
            cancelled = true;
        };
    }, [activeCabinet, user]);

    // Removed destructive activeCabinet cleanup effect stringently tied to cabinets array length 
    // to prevent activeCabinet from randomly wiping on workspace navigation or page reload.

    const login = async (username, password) => {
        try {
            const res = await APIbridge.login(username, password);
            if (res.message === 'Logged In' || res.message === 'No App' || res.home_page) {
                // Short delay to ensure session cookie is set
                await new Promise(resolve => setTimeout(resolve, 500));
                const loggedUser = await APIbridge.getLoggedUser();
                setUser(loggedUser);
                
                if (loggedUser) {
                    setOrganisation(buildOrganisation(loggedUser));

                    // Load workspaces for the new session without requiring a full page refresh.
                    try {
                        await fetchWorkspaces();
                    } catch (wsErr) {
                        console.warn("Failed to load workspaces after login", wsErr);
                    }
                }
                return true;
            }
        } catch (e) {
            console.error('Frappe login failed:', e);
            throw e; // Pass error to Login component to display message
        }
        return false;
    };

    const logout = async () => {
        await APIbridge.logout();
        setUser(null);
        setOrganisation(null);
        setWorkspaces([]);
        setActiveWorkspace(null);
        setActiveCabinet(null);
        setCabinets([]);
        localStorage.removeItem('client_token');
        localStorage.removeItem('client_user');
        localStorage.removeItem('admin_token');
        localStorage.removeItem('admin_user');
    };

    const value = {
        user,
        organisation,
        workspaces,
        activeWorkspace,
        setActiveWorkspace,
        activeCabinet,
        setActiveCabinet,
        activeCabinetPermissions,
        cabinets,
        fetchCabinets,
        loading,
        fetchWorkspaces,
        login,
        logout
    };

    return (
        <AppContext.Provider value={value}>
            {children}
        </AppContext.Provider>
    );
};

export const useApp = () => {
    const context = useContext(AppContext);
    if (!context) {
        throw new Error('useApp must be used within an AppProvider');
    }
    return context;
};
