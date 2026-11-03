import React, { useEffect, useState, useMemo } from 'react';
import { apiRequest } from '../../lib/api';
import { History, Search, Shield, Eye, X, Terminal, Filter } from 'lucide-react';

export const AuditLogsPage: React.FC = () => {
  const [logs, setLogs] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [selectedLog, setSelectedLog] = useState<any | null>(null);

  // Search & Filter
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedEntity, setSelectedEntity] = useState('ALL');

  useEffect(() => {
    apiRequest('/audit-logs')
      .then((res) => setLogs(res.logs || []))
      .catch((err) => console.error(err))
      .finally(() => setLoading(false));
  }, []);

  const filteredLogs = useMemo(() => {
    return logs.filter((log) => {
      const q = searchQuery.toLowerCase().trim();
      const matchQuery =
        !q ||
        log.user?.name?.toLowerCase().includes(q) ||
        log.action?.toLowerCase().includes(q) ||
        log.entityType?.toLowerCase().includes(q) ||
        log.reason?.toLowerCase().includes(q);

      const matchEntity = selectedEntity === 'ALL' || log.entityType === selectedEntity;

      return matchQuery && matchEntity;
    });
  }, [logs, searchQuery, selectedEntity]);

  const entityTypes = useMemo(() => {
    const set = new Set<string>();
    logs.forEach((l) => {
      if (l.entityType) set.add(l.entityType);
    });
    return Array.from(set);
  }, [logs]);

  return (
    <div className="space-y-6">
      {/* Top Banner */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <div className="flex items-center space-x-2">
            <h2 className="text-xl font-bold text-slate-900 tracking-tight">Security & Operational Audit Trail</h2>
            <span className="text-[10px] uppercase font-bold tracking-wider px-2 py-0.5 rounded-full bg-slate-100 text-slate-700 border border-slate-200">
              Immutable Log
            </span>
          </div>
          <p className="text-xs text-slate-500 mt-0.5">
            Cryptographic ledger tracking all role activities, stock movements, dispatches, returns, invoices, and settlements
          </p>
        </div>
      </div>

      {/* Search & Filter Toolbar */}
      <div className="crm-card p-3 flex flex-col md:flex-row items-stretch md:items-center justify-between gap-3">
        <div className="relative flex-1 max-w-md">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search by actor name, action, entity, or reason..."
            className="crm-control pl-9 text-xs"
          />
          {searchQuery && (
            <button
              onClick={() => setSearchQuery('')}
              className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          )}
        </div>

        <div className="flex items-center space-x-1 overflow-x-auto text-xs pb-1 md:pb-0">
          <button
            onClick={() => setSelectedEntity('ALL')}
            className={`px-2.5 py-1 rounded-lg font-semibold transition-colors shrink-0 ${
              selectedEntity === 'ALL'
                ? 'bg-blue-600 text-white shadow-xs'
                : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
            }`}
          >
            All Entities ({logs.length})
          </button>
          {entityTypes.map((t) => (
            <button
              key={t}
              onClick={() => setSelectedEntity(t)}
              className={`px-2.5 py-1 rounded-lg font-semibold transition-colors shrink-0 ${
                selectedEntity === t
                  ? 'bg-blue-600 text-white shadow-xs'
                  : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
              }`}
            >
              {t}
            </button>
          ))}
        </div>
      </div>

      {/* Logs Table */}
      <div className="crm-card overflow-hidden">
        <table className="w-full text-left text-xs">
          <thead className="bg-slate-50/80 border-b border-slate-200 text-slate-600 font-semibold uppercase text-[10px] tracking-wider">
            <tr>
              <th className="p-3">Timestamp</th>
              <th className="p-3">Actor / User</th>
              <th className="p-3">Action</th>
              <th className="p-3">Entity Type</th>
              <th className="p-3">Audit Details / Reason</th>
              <th className="p-3 text-right">State Snapshot</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100 text-slate-700">
            {filteredLogs.map((log) => (
              <tr key={log.id} className="hover:bg-slate-50/80 transition-colors">
                <td className="p-3 text-slate-500 font-mono text-[11px]">
                  {new Date(log.createdAt).toLocaleString('en-GB')}
                </td>
                <td className="p-3">
                  <div className="font-semibold text-slate-900">{log.user?.name || 'System Auto'}</div>
                  <div className="text-[10px] text-slate-400 font-mono">{log.user?.email || 'SYSTEM'}</div>
                </td>
                <td className="p-3">
                  <span className="font-mono text-[10px] font-bold px-2 py-0.5 rounded bg-slate-100 text-slate-800 border border-slate-200">
                    {log.action}
                  </span>
                </td>
                <td className="p-3 font-medium text-slate-800">
                  <span className="font-mono text-[11px] text-blue-700 bg-blue-50 px-2 py-0.5 rounded border border-blue-200">
                    {log.entityType}
                  </span>
                </td>
                <td className="p-3 text-slate-600 font-medium">{log.reason || 'N/A'}</td>
                <td className="p-3 text-right">
                  <button
                    onClick={() => setSelectedLog(log)}
                    className="crm-btn-ghost py-1 px-2.5 text-xs inline-flex items-center space-x-1"
                  >
                    <Terminal className="w-3.5 h-3.5 text-slate-500" />
                    <span>Inspect</span>
                  </button>
                </td>
              </tr>
            ))}
            {filteredLogs.length === 0 && !loading && (
              <tr>
                <td colSpan={6} className="p-8 text-center text-slate-400">
                  No audit log events match your filter.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>

      {/* Inspect Modal */}
      {selectedLog && (
        <div className="fixed inset-0 bg-black/50 backdrop-blur-xs z-50 flex items-center justify-center p-4">
          <div className="crm-card max-w-2xl w-full max-h-[85vh] overflow-y-auto p-6 shadow-2xl border border-slate-300 animate-in fade-in zoom-in duration-150">
            <div className="flex justify-between items-center pb-3 border-b border-slate-200">
              <div className="flex items-center space-x-2">
                <Shield className="w-4 h-4 text-blue-600" />
                <h3 className="font-bold text-sm text-slate-900">
                  Audit Snapshot: {selectedLog.action} on {selectedLog.entityType}
                </h3>
              </div>
              <button
                onClick={() => setSelectedLog(null)}
                className="text-slate-400 hover:text-slate-600 font-bold"
              >
                ✕
              </button>
            </div>
            <div className="mt-4 space-y-3 text-xs">
              <div className="grid grid-cols-2 gap-2 bg-slate-50 p-3 rounded-lg border border-slate-200">
                <div>
                  <span className="font-bold text-slate-500 block text-[10px] uppercase">Audit ID</span>
                  <span className="font-mono text-slate-800">{selectedLog.id}</span>
                </div>
                <div>
                  <span className="font-bold text-slate-500 block text-[10px] uppercase">Timestamp</span>
                  <span className="font-mono text-slate-800">
                    {new Date(selectedLog.createdAt).toLocaleString('en-GB')}
                  </span>
                </div>
                <div className="col-span-2">
                  <span className="font-bold text-slate-500 block text-[10px] uppercase">Reason / Context</span>
                  <span className="text-slate-800 font-medium">{selectedLog.reason || 'N/A'}</span>
                </div>
              </div>

              {selectedLog.afterStateJson && (
                <div>
                  <span className="font-bold text-slate-700 block mb-1">Entity State Snapshot (JSON):</span>
                  <pre className="p-3 bg-slate-950 text-emerald-400 rounded-xl text-[11px] overflow-x-auto font-mono max-h-80 border border-slate-800">
                    {(() => {
                      try {
                        return JSON.stringify(JSON.parse(selectedLog.afterStateJson), null, 2);
                      } catch {
                        return selectedLog.afterStateJson;
                      }
                    })()}
                  </pre>
                </div>
              )}

              <div className="flex justify-end pt-2">
                <button
                  onClick={() => setSelectedLog(null)}
                  className="crm-btn-ghost"
                >
                  Close
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
