import { NavLink, useLocation } from 'react-router-dom';
import { motion } from 'framer-motion';
import {
  LayoutDashboard,
  ShoppingCart,
  Package,
  Users,
  Settings,
  TruckIcon,
  CreditCard,
  ShoppingBag,
  Warehouse,
  Receipt,
  BarChart3,
  Building2,
  Zap,
  CalendarDays,
  RotateCcw,
} from 'lucide-react';
import { cn } from '@/lib/utils';

const navigation = [
  { name: 'Dashboard', href: '/dashboard', icon: LayoutDashboard },
  { name: 'POS Sales', href: '/pos', icon: ShoppingCart },
  { name: 'Products', href: '/products', icon: Package },
  { name: 'Inventory', href: '/inventory', icon: Warehouse },
  { name: 'Customers', href: '/customers', icon: Users },
  { name: 'Suppliers', href: '/suppliers', icon: Building2 },
  { name: 'Purchases', href: '/purchases', icon: ShoppingBag },
  { name: 'Returns', href: '/returns', icon: RotateCcw },
  { name: 'Credit Ledger', href: '/credit', icon: CreditCard },
  { name: 'Deliveries', href: '/deliveries', icon: TruckIcon },
  { name: 'Expenses', href: '/expenses', icon: Receipt },
  { name: 'Reports', href: '/reports', icon: BarChart3 },
  { name: 'Daily Log', href: '/daily-log', icon: CalendarDays },
  { name: 'Settings', href: '/settings', icon: Settings },
];

export default function Sidebar() {
  const location = useLocation();

  return (
    <div className="w-[230px] flex flex-col h-full shrink-0 rounded-2xl surface-panel overflow-hidden">
      {/* Logo */}
      <div className="px-5 pt-6 pb-5 mb-2 border-b border-border/60 bg-gradient-to-b from-card to-card/75">
        <div className="flex items-center gap-2.5">
          <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-primary via-primary to-accent flex items-center justify-center shadow-lg shadow-primary/30">
            <Zap className="w-4 h-4 text-white" />
          </div>
          <div>
            <h1 className="text-sm font-black leading-none tracking-tight text-foreground">
              Al-Rajput
            </h1>
            <p className="text-[10px] font-semibold tracking-widest text-muted-foreground uppercase mt-0.5">
              Iron Store
            </p>
          </div>
        </div>
      </div>

      {/* Nav Items */}
      <nav className="flex-1 px-3 py-2 space-y-1 overflow-y-auto">
        {navigation.map((item) => {
          const Icon = item.icon;
          const isActive = location.pathname === item.href || location.pathname.startsWith(item.href + '/');
          return (
            <NavLink
              key={item.name}
              to={item.href}
              className={({ isActive: navActive }) =>
                cn(
                  'relative flex items-center gap-3 px-3 py-2.5 rounded-xl text-sm font-semibold transition-all duration-200 group',
                  navActive || isActive
                    ? 'text-primary-foreground shadow-md shadow-primary/20'
                    : 'text-muted-foreground hover:bg-muted/70 hover:text-foreground'
                )
              }
            >
              {({ isActive: navActive }) => (
                <>
                  {(navActive || isActive) && (
                    <motion.div
                      layoutId="sidebar-active"
                      className="absolute inset-0 bg-gradient-to-r from-primary to-primary/85 rounded-xl"
                      initial={false}
                      transition={{ type: 'spring', stiffness: 380, damping: 30 }}
                    />
                  )}
                  <Icon className="w-4 h-4 shrink-0 relative z-10" />
                  <span className="relative z-10 truncate">{item.name}</span>
                </>
              )}
            </NavLink>
          );
        })}
      </nav>

      {/* Bottom section */}
      <div className="px-4 py-4 mt-2 border-t border-border/60 bg-card/55">
        <div className="text-xs text-muted-foreground font-medium">v1.0.0</div>
        <div className="text-[11px] text-muted-foreground/60 mt-0.5">POS & Inventory</div>
      </div>
    </div>
  );
}
