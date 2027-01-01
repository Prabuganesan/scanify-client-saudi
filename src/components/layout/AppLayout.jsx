import Sidebar from './Sidebar';
import Header from './Header';
import { useNavigate, useLocation } from 'react-router-dom';
import { useEffect } from 'react';

const AppLayout = ({ children }) => {
  const navigate = useNavigate();
  const location = useLocation();

  const isFullBleedPage = 
    location.pathname.toLowerCase().includes('profile') || 
    location.pathname.toLowerCase().includes('weekly-reports') || 
    location.pathname.toLowerCase().includes('fraud') || 
    location.pathname.toLowerCase().includes('workflow') || 
    window.location.hash.toLowerCase().includes('weekly-reports') || 
    window.location.hash.toLowerCase().includes('profile') || 
    window.location.hash.toLowerCase().includes('fraud') ||
    window.location.hash.toLowerCase().includes('workflow');

  const isDashboard = location.pathname === '/' || 
    location.pathname.includes('dashboard') || 
    window.location.hash.includes('dashboard');

  const isNotifications = location.pathname.includes('notifications') || 
    window.location.hash.includes('notifications');

  // Ensure normal pages have their standard padding restored and are not poisoned by inline padding
  useEffect(() => {
    const main = document.querySelector('.scanify-content');
    if (main) {
      if (isFullBleedPage || isDashboard) {
        main.style.padding = '0';
      } else {
        main.style.removeProperty('padding');
        main.style.padding = '';
      }
    }
  }, [location.pathname, isFullBleedPage, isDashboard]);

  return (
    <div className="flex h-screen w-full max-w-full bg-[var(--bg-shell)] overflow-hidden font-sans">
      {/* Sidebar */}
      <Sidebar />

      {/* Main Content Area */}
      <div className="flex-1 flex flex-col min-w-0 max-w-full overflow-hidden relative">
        <Header />

        <main className={`scanify-content flex-1 min-w-0 max-w-full relative text-sm ${
          isFullBleedPage 
            ? 'p-0 bg-[#f8fafc] overflow-y-auto flex flex-col' 
            : isNotifications
              ? 'bg-[var(--bg-shell)] p-6 overflow-hidden flex flex-col'
              : isDashboard 
                ? 'bg-[var(--bg-shell)] p-0 overflow-y-auto overflow-x-hidden' 
                : 'bg-[var(--bg-shell)] p-6 overflow-y-auto overflow-x-hidden'
        }`}>
          {/* Background Decorative Elements */}
          {!isFullBleedPage && (
            <div className="absolute inset-0 overflow-hidden pointer-events-none -z-10">
              <div className="absolute top-0 right-0 -translate-y-1/2 translate-x-1/2 w-[500px] h-[500px] bg-blue-50/20 rounded-full blur-3xl"></div>
              <div className="absolute bottom-0 left-0 translate-y-1/2 -translate-x-1/2 w-[400px] h-[400px] bg-slate-100/30 rounded-full blur-3xl"></div>
            </div>
          )}

          {children}
        </main>

      </div>
    </div>
  );
};

export default AppLayout;
