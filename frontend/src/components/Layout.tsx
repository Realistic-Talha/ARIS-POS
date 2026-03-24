import { Outlet } from 'react-router-dom';
import { motion, AnimatePresence } from 'framer-motion';
import { useEffect, useState } from 'react';
import { useLocation } from 'react-router-dom';
import Sidebar from './Sidebar';
import { clearOfflineData, getSyncStatus, subscribeSyncStatus, syncNow, type SyncStatus } from '../lib/api';

export default function Layout() {
  const location = useLocation();
  const [syncStatus, setSyncStatus] = useState<SyncStatus>(getSyncStatus());
  const [busyAction, setBusyAction] = useState<'sync' | 'clear' | null>(null);

  useEffect(() => {
    const unsubscribe = subscribeSyncStatus(setSyncStatus);
    return unsubscribe;
  }, []);

  const showBanner =
    !syncStatus.online ||
    syncStatus.queueSize > 0 ||
    syncStatus.syncing ||
    Boolean(syncStatus.lastError);

  return (
    <div className="flex h-screen bg-[hsl(var(--sidebar-bg))] app-shell-bg overflow-hidden p-3 gap-3">
      <Sidebar />
      <main className="flex-1 flex flex-col overflow-hidden surface-panel rounded-2xl">
        {showBanner && (
          <div className="mx-4 mt-4 rounded-xl border border-amber-300/40 bg-amber-50 px-4 py-2 text-xs text-amber-900 dark:border-amber-500/35 dark:bg-amber-500/10 dark:text-amber-200">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="font-semibold">
                {!syncStatus.online
                  ? 'Offline mode: showing cached data and queueing changes.'
                  : syncStatus.syncing
                    ? 'Syncing queued changes...'
                    : syncStatus.queueSize > 0
                      ? `${syncStatus.queueSize} queued change(s) waiting to sync.`
                      : syncStatus.lastError
                        ? `Sync issue: ${syncStatus.lastError}`
                        : 'Connected'}
              </div>
              <div className="flex items-center gap-2">
                <div className="opacity-80">
                  {syncStatus.lastSyncAt
                    ? `Last sync: ${new Date(syncStatus.lastSyncAt).toLocaleTimeString()}`
                    : 'Last sync: -'}
                </div>
                <button
                  type="button"
                  disabled={busyAction !== null || syncStatus.queueSize === 0}
                  onClick={async () => {
                    setBusyAction('sync');
                    try {
                      await syncNow();
                    } finally {
                      setBusyAction(null);
                    }
                  }}
                  className="rounded-md border border-amber-500/50 px-2 py-1 text-[11px] font-semibold hover:bg-amber-500/10 disabled:cursor-not-allowed disabled:opacity-50"
                >
                  {busyAction === 'sync' ? 'Syncing...' : 'Sync now'}
                </button>
                <button
                  type="button"
                  disabled={busyAction !== null}
                  onClick={() => {
                    const approved = window.confirm(
                      'This will clear cached offline data and queued unsynced changes. Continue?',
                    );
                    if (!approved) {
                      return;
                    }
                    setBusyAction('clear');
                    try {
                      clearOfflineData();
                    } finally {
                      setBusyAction(null);
                    }
                  }}
                  className="rounded-md border border-amber-500/35 px-2 py-1 text-[11px] font-semibold hover:bg-amber-500/10 disabled:cursor-not-allowed disabled:opacity-50"
                >
                  Clear offline
                </button>
              </div>
            </div>
          </div>
        )}
        <AnimatePresence mode="wait">
          <motion.div
            key={location.pathname}
            className="flex-1 overflow-y-auto p-6 md:p-7"
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -8 }}
            transition={{ duration: 0.2, ease: 'easeInOut' }}
          >
            <Outlet />
          </motion.div>
        </AnimatePresence>
      </main>
    </div>
  );
}
