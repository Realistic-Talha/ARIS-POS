import { Outlet } from 'react-router-dom';
import { motion, AnimatePresence } from 'framer-motion';
import { useLocation } from 'react-router-dom';
import Sidebar from './Sidebar';

export default function Layout() {
  const location = useLocation();

  return (
    <div className="flex h-screen bg-[hsl(var(--sidebar-bg))] app-shell-bg overflow-hidden p-3 gap-3">
      <Sidebar />
      <main className="flex-1 flex flex-col overflow-hidden surface-panel rounded-2xl">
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
