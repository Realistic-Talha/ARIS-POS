import { motion } from 'framer-motion';
import { useEffect, useMemo, useState } from 'react';
import { DollarSign, TrendingUp, Package, CreditCard, AlertTriangle, ShoppingCart } from 'lucide-react';
import {
  AreaChart,
  Area,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  ResponsiveContainer,
  CartesianGrid,
  Cell,
} from 'recharts';
import { StatCard } from '@/components/StatCard';
import { api, toNumber } from '@/lib/api';

const COLORS = ['hsl(217,91%,60%)', 'hsl(186,100%,42%)', 'hsl(142,70%,45%)', 'hsl(38,92%,50%)', 'hsl(280,80%,60%)'];

const CustomTooltip = ({ active, payload, label }: any) => {
  if (active && payload && payload.length) {
    return (
      <div className="glass rounded-lg p-3 shadow-xl border border-border/60">
        <p className="text-xs font-semibold text-muted-foreground mb-1">{label}</p>
        {payload.map((p: any, i: number) => (
          <p key={i} className="text-sm font-bold" style={{ color: p.color }}>
            {p.name === 'sales' || p.name === 'revenue' ? 'Rs. ' : ''}
            {p.value?.toLocaleString()}
          </p>
        ))}
      </div>
    );
  }
  return null;
};

export default function Dashboard() {
  const [stats, setStats] = useState({
    todayRevenue: 0,
    todayProfit: 0,
    inventoryValue: 0,
    pendingCredit: 0,
  });
  const [salesData, setSalesData] = useState<Array<{ day: string; sales: number; profit: number }>>([]);
  const [topProducts, setTopProducts] = useState<Array<{ name: string; sold: number; revenue: number }>>([]);
  const [recentSales, setRecentSales] = useState<Array<{ customer: string; amount: number; method: string; time: string; items: number }>>([]);
  const [lowStockItems, setLowStockItems] = useState<Array<{ name: string; stock: number; unit: string; minStock: number }>>([]);

  useEffect(() => {
    const load = async () => {
      const { data } = await api.get('/dashboard');

      setStats({
        todayRevenue: toNumber(data.stats?.todayRevenue),
        todayProfit: toNumber(data.stats?.todayProfit),
        inventoryValue: toNumber(data.stats?.inventoryValue),
        pendingCredit: toNumber(data.stats?.pendingCredit),
      });

      const weekly = Array.isArray(data.weeklySales) ? data.weeklySales : [];
      const byDay = new Map<string, { sales: number; profit: number }>();
      weekly.forEach((entry: any) => {
        const day = new Date(entry.date).toLocaleDateString('en-GB', { weekday: 'short' });
        const current = byDay.get(day) ?? { sales: 0, profit: 0 };
        current.sales += toNumber(entry.totalAmount);
        current.profit += toNumber(entry.totalAmount) - toNumber(entry.subtotal);
        byDay.set(day, current);
      });
      setSalesData(Array.from(byDay.entries()).map(([day, values]) => ({ day, ...values })));

      setTopProducts(Array.isArray(data.topProducts) ? data.topProducts : []);

      setRecentSales(
        Array.isArray(data.recentSales)
          ? data.recentSales.map((sale: any) => ({
              customer: sale.customer,
              amount: toNumber(sale.amount),
              method: sale.paymentMethod === 'BANK_TRANSFER' ? 'Bank' : sale.paymentMethod,
              time: new Date(sale.time).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' }),
              items: sale.items,
            }))
          : [],
      );

      setLowStockItems(
        Array.isArray(data.lowStockItems)
          ? data.lowStockItems.map((item: any) => ({
              name: item.name,
              stock: toNumber(item.stock),
              unit: item.unit,
              minStock: toNumber(item.minStock),
            }))
          : [],
      );
    };

    load().catch(() => undefined);
  }, []);

  const monthlyRevenue = useMemo(() => {
    const monthMap = new Map<string, number>();
    salesData.forEach((entry) => {
      const nowMonth = new Date().toLocaleDateString('en-GB', { month: 'short' });
      monthMap.set(nowMonth, (monthMap.get(nowMonth) ?? 0) + entry.sales);
    });
    return Array.from(monthMap.entries()).map(([month, revenue]) => ({ month, revenue }));
  }, [salesData]);

  const maxTopProductRevenue = useMemo(
    () => Math.max(1, ...topProducts.map((product) => product.revenue)),
    [topProducts],
  );

  return (
    <div className="space-y-6">
      {/* Header */}
      <motion.div
        initial={{ opacity: 0, y: -10 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.3 }}
        className="page-hero px-6 py-6 lg:px-7"
      >
        <div className="relative flex flex-col gap-5 lg:flex-row lg:items-end lg:justify-between">
          <div className="space-y-4">
            <div className="flex flex-wrap items-center gap-2">
              <span className="hero-chip">Live store overview</span>
              <span className="hero-chip">Updated from backend</span>
            </div>
            <div>
              <h1 className="text-3xl font-extrabold tracking-tight text-foreground sm:text-[2.1rem]">Dashboard</h1>
              <p className="mt-1.5 max-w-2xl text-sm leading-6 text-muted-foreground">
                {new Date().toLocaleDateString('en-GB', { weekday: 'long', day: '2-digit', month: 'long', year: 'numeric' })} · Revenue, profit, stock risk, and sales activity from the live store system.
              </p>
            </div>
          </div>
          <div className="grid grid-cols-2 gap-3 sm:min-w-[280px]">
            <div className="metric-tile px-4 py-3">
              <p className="text-[11px] font-semibold uppercase tracking-[0.18em] text-muted-foreground">Today Revenue</p>
              <p className="mt-1 text-lg font-extrabold text-foreground">Rs. {stats.todayRevenue.toLocaleString()}</p>
            </div>
            <div className="metric-tile px-4 py-3">
              <p className="text-[11px] font-semibold uppercase tracking-[0.18em] text-muted-foreground">Pending Credit</p>
              <p className="mt-1 text-lg font-extrabold text-foreground">Rs. {stats.pendingCredit.toLocaleString()}</p>
            </div>
            <div className="hero-chip justify-center text-green-500 dark:text-green-400">
              <span className="h-2 w-2 rounded-full bg-green-500 shadow-[0_0_18px_rgba(34,197,94,0.45)]" />
              Store Open
            </div>
            <div className="hero-chip justify-center">{recentSales.length} recent sales</div>
          </div>
        </div>
      </motion.div>

      {/* Stat Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <StatCard
          title="Today's Revenue"
          value={stats.todayRevenue}
          prefix="Rs. "
          icon={DollarSign}
          gradient="bg-gradient-to-br from-blue-500 to-blue-700"
          delay={0}
        />
        <StatCard
          title="Today's Profit"
          value={stats.todayProfit}
          prefix="Rs. "
          icon={TrendingUp}
          gradient="bg-gradient-to-br from-cyan-500 to-cyan-700"
          delay={0.05}
        />
        <StatCard
          title="Inventory Value"
          value={stats.inventoryValue}
          prefix="Rs. "
          icon={Package}
          gradient="bg-gradient-to-br from-violet-500 to-violet-700"
          delay={0.1}
        />
        <StatCard
          title="Pending Credit"
          value={stats.pendingCredit}
          prefix="Rs. "
          icon={CreditCard}
          gradient="bg-gradient-to-br from-orange-500 to-orange-700"
          delay={0.15}
        />
      </div>

      {/* Charts Row */}
      <div className="grid grid-cols-1 lg:grid-cols-5 gap-4">
        {/* Daily Sales Chart */}
        <motion.div
          className="insight-panel lg:col-span-3"
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.2 }}
        >
          <div className="mb-5 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <h3 className="text-sm font-bold text-foreground">Weekly Sales</h3>
              <p className="mt-1 text-xs text-muted-foreground">Revenue and profit trend from live transactions this week.</p>
            </div>
            <div className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
              <span className="hero-chip py-1"><span className="inline-block h-1.5 w-4 rounded-full bg-blue-500" />Sales</span>
              <span className="hero-chip py-1"><span className="inline-block h-1.5 w-4 rounded-full bg-cyan-400" />Profit</span>
            </div>
          </div>
          <div className="h-[200px]">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={salesData} margin={{ top: 0, right: 0, left: -20, bottom: 0 }}>
                <defs>
                  <linearGradient id="salesGrad" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="hsl(217,91%,60%)" stopOpacity={0.3} />
                    <stop offset="95%" stopColor="hsl(217,91%,60%)" stopOpacity={0} />
                  </linearGradient>
                  <linearGradient id="profitGrad" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="hsl(186,100%,42%)" stopOpacity={0.3} />
                    <stop offset="95%" stopColor="hsl(186,100%,42%)" stopOpacity={0} />
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="3 3" stroke="hsl(var(--border))" opacity={0.5} />
                <XAxis dataKey="day" stroke="hsl(var(--muted-foreground))" fontSize={11} tickLine={false} axisLine={false} />
                <YAxis stroke="hsl(var(--muted-foreground))" fontSize={11} tickLine={false} axisLine={false} tickFormatter={(v) => `${v / 1000}k`} />
                <Tooltip content={<CustomTooltip />} />
                <Area type="monotone" dataKey="sales" stroke="hsl(217,91%,60%)" strokeWidth={2} fill="url(#salesGrad)" />
                <Area type="monotone" dataKey="profit" stroke="hsl(186,100%,42%)" strokeWidth={2} fill="url(#profitGrad)" />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </motion.div>

        {/* Monthly Revenue */}
        <motion.div
          className="insight-panel lg:col-span-2"
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.25 }}
        >
          <div className="mb-5 flex items-start justify-between gap-3">
            <div>
              <h3 className="text-sm font-bold text-foreground">Monthly Revenue</h3>
              <p className="mt-1 text-xs text-muted-foreground">Current month roll-up based on loaded weekly sales data.</p>
            </div>
            <span className="hero-chip">{monthlyRevenue.length || 0} months</span>
          </div>
          <div className="h-[200px]">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={monthlyRevenue} margin={{ top: 0, right: 0, left: -20, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="hsl(var(--border))" opacity={0.5} vertical={false} />
                <XAxis dataKey="month" stroke="hsl(var(--muted-foreground))" fontSize={11} tickLine={false} axisLine={false} />
                <YAxis stroke="hsl(var(--muted-foreground))" fontSize={11} tickLine={false} axisLine={false} tickFormatter={(v) => `${v / 1000}k`} />
                <Tooltip content={<CustomTooltip />} />
                <Bar dataKey="revenue" radius={[4, 4, 0, 0]}>
                  {monthlyRevenue.map((_, i) => (
                    <Cell
                      key={i}
                      fill={i === monthlyRevenue.length - 1 ? 'hsl(217,91%,60%)' : 'hsl(217,91%,60%,0.4)'}
                      opacity={i === monthlyRevenue.length - 1 ? 1 : 0.5}
                    />
                  ))}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>
        </motion.div>
      </div>

      {/* Bottom Row */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        {/* Recent Sales */}
        <motion.div
          className="insight-panel lg:col-span-1"
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.3 }}
        >
          <div className="flex items-center justify-between mb-4">
            <h3 className="text-sm font-bold text-foreground">Recent Sales</h3>
            <ShoppingCart className="w-4 h-4 text-muted-foreground" />
          </div>
          <div className="space-y-3">
            {recentSales.map((sale, i) => (
              <motion.div
                key={i}
                className="flex items-center justify-between rounded-2xl border border-border/55 bg-background/55 px-3 py-3 last:border-border/55"
                initial={{ opacity: 0, x: -10 }}
                animate={{ opacity: 1, x: 0 }}
                transition={{ delay: 0.35 + i * 0.05 }}
              >
                <div className="flex-1 min-w-0 mr-3">
                  <p className="text-xs font-semibold text-foreground truncate">{sale.customer}</p>
                  <p className="text-[11px] text-muted-foreground mt-0.5">{sale.time} · {sale.items} items</p>
                </div>
                <div className="text-right shrink-0">
                  <p className="text-xs font-bold text-foreground">Rs. {sale.amount.toLocaleString()}</p>
                  <span className={`rounded-full px-2 py-0.5 text-[10px] font-semibold ${sale.method === 'Credit' ? 'bg-orange-400/12 text-orange-500 dark:text-orange-400' : 'bg-green-400/12 text-green-600 dark:text-green-400'}`}>
                    {sale.method}
                  </span>
                </div>
              </motion.div>
            ))}
            {recentSales.length === 0 && <div className="empty-state text-xs text-muted-foreground">No recent sales data available yet.</div>}
          </div>
        </motion.div>

        {/* Top Products */}
        <motion.div
          className="insight-panel lg:col-span-1"
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.35 }}
        >
          <div className="mb-4 flex items-center justify-between gap-3">
            <h3 className="text-sm font-bold text-foreground">Top Products</h3>
            <span className="hero-chip py-1">Best sellers</span>
          </div>
          <div className="space-y-3">
            {topProducts.map((product, i) => (
              <div key={i} className="rounded-2xl border border-border/55 bg-background/55 p-3 space-y-2">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-medium text-foreground truncate max-w-[140px]">{product.name}</span>
                  <span className="text-xs font-bold text-foreground">Rs. {(product.revenue / 1000).toFixed(0)}k</span>
                </div>
                <div className="h-1.5 bg-muted rounded-full overflow-hidden">
                  <motion.div
                    className="h-full rounded-full"
                    style={{ backgroundColor: COLORS[i] }}
                    initial={{ width: 0 }}
                    animate={{ width: `${(product.revenue / maxTopProductRevenue) * 100}%` }}
                    transition={{ delay: 0.4 + i * 0.05, duration: 0.8, ease: 'easeOut' }}
                  />
                </div>
                <p className="text-[10px] text-muted-foreground">{product.sold.toLocaleString()} units sold</p>
              </div>
            ))}
            {topProducts.length === 0 && <div className="empty-state text-xs text-muted-foreground">No top product data available.</div>}
          </div>
        </motion.div>

        {/* Low Stock Alerts */}
        <motion.div
          className="insight-panel lg:col-span-1"
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.4 }}
        >
          <div className="flex items-center justify-between mb-4">
            <h3 className="text-sm font-bold text-foreground">Low Stock Alerts</h3>
            <AlertTriangle className="w-4 h-4 text-orange-400" />
          </div>
          <div className="space-y-3">
            {lowStockItems.map((item, i) => (
              <div key={i} className="flex items-center gap-3 rounded-2xl border border-orange-500/20 bg-orange-500/10 p-3">
                <div className="w-2 h-2 rounded-full bg-orange-400 animate-pulse shrink-0" />
                <div className="flex-1 min-w-0">
                  <p className="text-xs font-semibold text-foreground truncate">{item.name}</p>
                  <p className="text-[11px] text-orange-400 mt-0.5">
                    {item.stock} {item.unit} remaining (min: {item.minStock})
                  </p>
                </div>
              </div>
            ))}
            {lowStockItems.length > 0 ? (
              <p className="w-full rounded-full bg-primary/10 px-3 py-2 text-center text-xs font-semibold text-primary">
                Showing {lowStockItems.length} alerts
              </p>
            ) : (
              <div className="empty-state text-xs text-muted-foreground">No low stock alerts.</div>
            )}
          </div>
        </motion.div>
      </div>
    </div>
  );
}
