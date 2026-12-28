import React, { useEffect, useState, useMemo } from 'react';
import { apiRequest } from '../../lib/api';
import { History, Search, Shield, Eye, X, Terminal, Filter } from 'lucide-react';
import { PaginationBar } from '../../components/PaginationBar';

export const AuditLogsPage: React.FC = () => {
  const [logs, setLogs] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [selectedLog, setSelectedLog] = useState<any | null>(null);

  // Search & Filter
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedEntity, setSelectedEntity] = useState('ALL');
  const [page, setPage] = useState(1);
  const [limit, setLimit] = useState(10);
  const [pagination, setPagination] = useState({ page: 1, limit: 10, total: 0, totalPages: 1 });

  useEffect(() => {
    setLoading(true);
    const params = new URLSearchParams({ page: String(page), limit: String(limit) });
    if (selectedEntity !== 'ALL') params.set('entityType', selectedEntity);
    apiRequest(`/audit-logs?${params.toString()}`)
      .then((res) => {
        setLogs(res.logs || []);
        if (res.pagination) setPagination(res.pagination);
      })
      .catch((err) => console.error(err))
      .finally(() => setLoading(false));
  }, [page, limit, selectedEntity]);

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

  const [knownEntities, setKnownEntities] = useState<string[]>([]);

  useEffect(() => {
    setKnownEntities((prev) => {
      const next = new Set(prev);
      logs.forEach((l) => {
        if (l.entityType) next.add(l.entityType);
      });
      return Array.from(next);
    });
  }, [logs]);

  const entityTypes = knownEntities;

  return (
    <div className="space-y-6">
      {/* Top Banner */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <div className="flex items-center space-x-2.5">
            <h1 className="text-xl font-bold text-slate-900 tracking-tight">Security & Operational Audit Trail</h1>
            <span className="text-[11px] font-medium px-2 py-0.5 rounded-md bg-slate-100 text-slate-700 border border-slate-200">
              Immutable log
            </span>
          </div>
          <p className="text-xs text-slate-500 mt-1">
            System activity ledger tracking user operations, inventory dispatches, billing adjustments, and security records
          </p>
        </div>
      </div>

      {/* Search & Filter Toolbar */}
      <div className="crm-card p-3.5 flex flex-col md:flex-row items-stretch md:items-center justify-between gap-3">
        <div className="relative flex-1 max-w-md">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search by actor, action, entity, reason..."
            style={{ paddingLeft: '2.25rem' }}
            className="crm-control !pl-9 text-xs"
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

        <div className="flex items-center space-x-1.5 overflow-x-auto text-xs pb-1 md:pb-0">
          <button
            onClick={() => {
              setSelectedEntity('ALL');
              setPage(1);
            }}
            style={selectedEntity === 'ALL' ? { backgroundColor: 'var(--theme-accent, #0f172a)' } : {}}
            className={`px-3 py-1.5 rounded-lg text-xs font-medium transition-colors shrink-0 cursor-pointer ${
              selectedEntity === 'ALL'
                ? 'text-white shadow-xs'
                : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
            }`}
          >
            All entities ({pagination.total || logs.length})
          </button>
          {entityTypes.map((t) => (
            <button
              key={t}
              onClick={() => {
                setSelectedEntity(t);
                setPage(1);
              }}
              style={selectedEntity === t ? { backgroundColor: 'var(--theme-accent, #0f172a)' } : {}}
              className={`px-3 py-1.5 rounded-lg text-xs font-medium transition-colors shrink-0 cursor-pointer ${
                selectedEntity === t
                  ? 'text-white shadow-xs'
                  : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
              }`}
            >
              {t.charAt(0) + t.slice(1).toLowerCase()}
            </button>
          ))}
        </div>
      </div>

      {/* Logs Table */}
      <div className="crm-card overflow-hidden">
        <table className="w-full text-left text-xs">
          <thead className="bg-slate-50/80 border-b border-slate-200 text-slate-500 font-semibold uppercase text-[10px] tracking-wider">
            <tr>
              <th className="py-3 px-4 font-medium">Timestamp</th>
              <th className="py-3 px-4 font-medium">Actor / User</th>
              <th className="py-3 px-4 font-medium">Action</th>
              <th className="py-3 px-4 font-medium">Entity Type</th>
              <th className="py-3 px-4 font-medium">Audit Details / Context</th>
              <th className="py-3 px-4 text-right font-medium">State Snapshot</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100 text-slate-700">
            {filteredLogs.map((log) => {
              const action = (log.action || '').toUpperCase();
              let badgeColor = 'bg-slate-100 text-slate-700 border-slate-200';
              if (action.includes('CREATE') || action.includes('ONBOARD') || action.includes('NEW')) {
                badgeColor = 'bg-emerald-50 text-emerald-700 border-emerald-200';
              } else if (action.includes('UPDATE') || action.includes('EDIT')) {
                badgeColor = 'bg-blue-50 text-blue-700 border-blue-200';
              } else if (action.includes('DELETE') || action.includes('REMOVE')) {
                badgeColor = 'bg-rose-50 text-rose-700 border-rose-200';
              }

              return (
                <tr key={log.id} className="hover:bg-slate-50/80 transition-colors">
                  <td className="py-3.5 px-4 text-slate-500 font-mono text-[11px] whitespace-nowrap">
                    {new Date(log.createdAt).toLocaleString('en-GB')}
                  </td>
                  <td className="py-3.5 px-4">
                    <div className="font-medium text-slate-900">{log.user?.name || 'System auto'}</div>
                    <div className="text-[11px] text-slate-400 font-mono">{log.user?.email || 'SYSTEM'}</div>
                  </td>
                  <td className="py-3.5 px-4">
                    <span className={`font-mono text-[11px] font-medium px-2 py-0.5 rounded border ${badgeColor}`}>
                      {log.action}
                    </span>
                  </td>
                  <td className="py-3.5 px-4">
                    <span className="font-mono text-[11px] text-slate-700 bg-slate-100 px-2 py-0.5 rounded border border-slate-200">
                      {log.entityType}
                    </span>
                  </td>
                  <td className="py-3.5 px-4 text-slate-600 font-normal">{log.reason || 'N/A'}</td>
                  <td className="py-3.5 px-4 text-right">
                    <button
                      onClick={() => setSelectedLog(log)}
                      className="crm-btn-ghost text-xs hover:border-slate-300 transition-colors"
                    >
                      <Terminal className="w-3.5 h-3.5 text-slate-500" />
                      <span>Inspect</span>
                    </button>
                  </td>
                </tr>
              );
            })}
            {filteredLogs.length === 0 && !loading && (
              <tr>
                <td colSpan={6} className="p-8 text-center text-slate-400">
                  No audit log events match your filter.
                </td>
              </tr>
            )}
          </tbody>
        </table>
        <PaginationBar
          page={pagination.page}
          limit={limit}
          total={pagination.total}
          totalPages={pagination.totalPages}
          onPageChange={(next) => setPage(next)}
          onLimitChange={(nextLimit) => {
            setLimit(nextLimit);
            setPage(1);
          }}
        />
      </div>

      {/* Inspect Modal */}
      {selectedLog && (
        <div className="fixed inset-0 bg-slate-900/50 backdrop-blur-xs z-50 flex items-center justify-center p-4">
          <div className="bg-white rounded-xl max-w-2xl w-full max-h-[85vh] overflow-y-auto p-5 shadow-xl border border-slate-200 animate-in fade-in zoom-in-95 duration-150">
            <div className="flex justify-between items-center pb-3 border-b border-slate-200">
              <div className="flex items-center space-x-2.5">
                <div className="w-8 h-8 rounded-lg bg-slate-100 text-slate-700 border border-slate-200 flex items-center justify-center">
                  <Shield className="w-4 h-4" />
                </div>
                <div>
                  <h3 className="font-semibold text-sm text-slate-900">
                    Audit snapshot: {selectedLog.action} on {selectedLog.entityType}
                  </h3>
                  <p className="text-xs text-slate-500">Recorded state at the moment of execution</p>
                </div>
              </div>
              <button
                onClick={() => setSelectedLog(null)}
                className="w-7 h-7 rounded-md text-slate-400 hover:text-slate-600 hover:bg-slate-100 flex items-center justify-center transition-colors cursor-pointer"
              >
                ✕
              </button>
            </div>
            <div className="mt-4 space-y-3.5 text-xs">
              <div className="grid grid-cols-2 gap-2.5 bg-slate-50 p-3 rounded-lg border border-slate-200/80">
                <div>
                  <span className="font-medium text-slate-500 block text-[10px] uppercase tracking-wider">Audit ID</span>
                  <span className="font-mono text-slate-800 text-[11px]">{selectedLog.id}</span>
                </div>
                <div>
                  <span className="font-medium text-slate-500 block text-[10px] uppercase tracking-wider">Timestamp</span>
                  <span className="font-mono text-slate-800 text-[11px]">
                    {new Date(selectedLog.createdAt).toLocaleString('en-GB')}
                  </span>
                </div>
                <div className="col-span-2">
                  <span className="font-medium text-slate-500 block text-[10px] uppercase tracking-wider">Reason / Context</span>
                  <span className="text-slate-800 font-medium">{selectedLog.reason || 'N/A'}</span>
                </div>
              </div>

              {selectedLog.afterStateJson && (
                <div>
                  <span className="font-semibold text-slate-700 block mb-1.5 text-xs">Entity state snapshot (JSON):</span>
                  <pre className="p-3 bg-slate-900 text-slate-200 rounded-lg text-[11px] overflow-x-auto font-mono max-h-80 border border-slate-800">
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

              <div className="flex justify-end pt-2 border-t border-slate-100">
                <button
                  onClick={() => setSelectedLog(null)}
                  className="crm-btn-ghost text-xs"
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
