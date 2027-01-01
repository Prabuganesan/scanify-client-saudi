import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Folder } from 'lucide-react';
import APIbridge from '../services/APIbridge';

const AdminConsole = () => {
  const navigate = useNavigate();
  const [cabinetCount, setCabinetCount] = useState(0);

  useEffect(() => {
    APIbridge.getList('Scanify Cabinet')
      .then((list) => setCabinetCount(Array.isArray(list) ? list.length : 0))
      .catch(() => setCabinetCount(0));
  }, []);

  return (
    <div className="w-full space-y-5">
      <div>
        <h1 className="text-2xl font-bold text-slate-900">Admin Console</h1>
        <p className="text-xs text-slate-500 mt-0.5">Admin Console</p>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-3.5">
        <div
          onClick={() => navigate('/cabinets-list')}
          className="bg-white border border-slate-200/90 rounded-xl p-3.5 cursor-pointer hover:border-indigo-400/60 hover:shadow-md transition-all flex flex-col justify-between h-full group"
        >
          <div className="flex items-start justify-between gap-2.5">
            <div className="min-w-0 flex-1">
              <div className="flex items-center gap-2.5">
                <div className="w-8 h-8 rounded-lg bg-slate-100 group-hover:bg-indigo-50 flex items-center justify-center text-slate-600 group-hover:text-indigo-600 shrink-0 transition-colors">
                  <Folder size={16} />
                </div>
                <h3 className="text-sm font-bold text-slate-900 truncate">
                  Cabinets
                </h3>
              </div>
              <p className="text-xs text-slate-500 mt-2 line-clamp-2 min-h-[2rem] leading-relaxed">
                Manage the cabinets and their security.
              </p>
            </div>
          </div>
          <div className="mt-4 pt-3 border-t border-slate-200 flex items-center justify-between text-sm text-slate-600">
            <span>{cabinetCount} Cabinets</span>
            <span className="text-xs font-medium text-slate-400 group-hover:text-indigo-600 transition-colors">
              Open
            </span>
          </div>
        </div>
      </div>
    </div>
  );
};

export default AdminConsole;
