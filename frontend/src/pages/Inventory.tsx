import { useEffect, useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import {
  Search, AlertTriangle, Plus, RefreshCw, Package, TrendingDown, ArrowUp, ArrowDown, Wrench, Download
} from 'lucide-react';
import { exportRecordsToPDF, exportToCSV } from '@/lib/export';
import { api, toNumber } from '@/lib/api';

interface InventoryItem {
  id: string;
  name: string;
  category: string;
  currentStock: number;
  minStock: number;
  unit: string;
  value: number;
}

type StockLog = {
  id: string;
  product: string;
  type: string;
  qty: number;
  direction: 'up' | 'down';
  notes: string;
  date: string;
};

function getStockInfo(current: number, min: number) {
  const ratio = current / min;
  if (ratio < 0.5) return { label: 'Critical', bar: 'bg-red-500', badge: 'status-danger', pct: Math.min(100, (current / min) * 100) };
  if (ratio < 1) return { label: 'Low', bar: 'bg-yellow-500', badge: 'status-warning', pct: Math.min(100, (current / min) * 100) };
  return { label: 'Healthy', bar: 'bg-green-500', badge: 'status-success', pct: Math.min(100, (current / min / 3) * 100) };
}

export default function Inventory() {
  const [inventoryItems, setInventoryItems] = useState<InventoryItem[]>([]);
  const [stockLogs, setStockLogs] = useState<StockLog[]>([]);
  const [visibleItems, setVisibleItems] = useState(20);
  const [visibleLogs, setVisibleLogs] = useState(20);
  const [search, setSearch] = useState('');
  const [filter, setFilter] = useState('All');
  const [showAdjust, setShowAdjust] = useState(false);
  const [adjustProductId, setAdjustProductId] = useState('');
  const [adjustType, setAdjustType] = useState('Add Stock');
  const [adjustQuantity, setAdjustQuantity] = useState(0);
  const [adjustNotes, setAdjustNotes] = useState('');

  const loadInventory = async () => {
    const [itemsResponse, logsResponse] = await Promise.all([
      api.get('/inventory/items'),
      api.get('/inventory/logs'),
    ]);

    setInventoryItems(
      (itemsResponse.data as any[]).map((item) => ({
        id: item.id,
        name: item.name,
        category: item.category,
        currentStock: toNumber(item.currentStock),
        minStock: toNumber(item.minStock),
        unit: item.unit,
        value: toNumber(item.value),
      })),
    );
    setVisibleItems(20);

    if (!adjustProductId && Array.isArray(itemsResponse.data) && itemsResponse.data.length > 0) {
      setAdjustProductId((itemsResponse.data[0] as any).id);
    }

    setStockLogs(
      (logsResponse.data as any[]).map((log) => ({
        id: log.id,
        product: log.product?.name ?? 'Unknown',
        type: log.type,
        qty: toNumber(log.quantity),
        direction: log.type === 'PURCHASE' || log.type === 'ADJUSTMENT' ? 'up' : 'down',
        notes: log.notes ?? '-',
        date: new Date(log.date).toLocaleString('en-GB', {
          day: '2-digit',
          month: 'short',
          hour: '2-digit',
          minute: '2-digit',
        }),
      })),
    );
    setVisibleLogs(20);
  };

  useEffect(() => {
    loadInventory().catch(() => undefined);
  }, []);

  const filtered = inventoryItems.filter((item) => {
    const matchSearch = item.name.toLowerCase().includes(search.toLowerCase());
    if (filter === 'Low') return matchSearch && item.currentStock < item.minStock;
    if (filter === 'Critical') return matchSearch && item.currentStock < item.minStock * 0.5;
    return matchSearch;
  });

  const totalValue = inventoryItems.reduce((s, i) => s + i.value, 0);
  const lowCount = inventoryItems.filter((i) => i.currentStock < i.minStock).length;
  const criticalCount = inventoryItems.filter((i) => i.currentStock < i.minStock * 0.5).length;

  return (
    <div className="space-y-5">
      {/* Header */}
      <motion.div className="page-hero px-6 py-6" initial={{ opacity: 0, y: -10 }} animate={{ opacity: 1, y: 0 }}>
        <div className="relative space-y-5">
          <div className="flex flex-wrap items-center gap-2">
            <span className="hero-chip">Live stock health</span>
            <span className="hero-chip">Movement tracking</span>
            <span className="hero-chip">Operational control</span>
          </div>
          <div className="flex flex-col gap-5 xl:flex-row xl:items-end xl:justify-between">
            <div>
              <h1 className="text-3xl font-extrabold text-foreground">Inventory</h1>
              <p className="mt-1.5 max-w-2xl text-sm text-muted-foreground">
                Monitor stock value, risk levels, and every recent stock movement from one operational view.
              </p>
            </div>
            <div className="grid grid-cols-2 gap-3 sm:min-w-[320px]">
              <div className="metric-tile px-4 py-3">
                <p className="text-[11px] font-semibold uppercase tracking-[0.18em] text-muted-foreground">Inventory Value</p>
                <p className="mt-1 text-lg font-extrabold text-foreground">Rs. {totalValue.toLocaleString()}</p>
              </div>
              <div className="metric-tile px-4 py-3">
                <p className="text-[11px] font-semibold uppercase tracking-[0.18em] text-muted-foreground">Risk Items</p>
                <p className="mt-1 text-lg font-extrabold text-foreground">{lowCount + criticalCount}</p>
              </div>
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button
              onClick={() => exportRecordsToPDF('Inventory Register', inventoryItems.map((i) => ({
                id: i.id,
                name: i.name,
                category: i.category,
                currentStock: i.currentStock,
                minStock: i.minStock,
                unit: i.unit,
                value: i.value,
              })), 'inventory_register')}
              className="hero-chip text-foreground hover:border-primary/35 hover:text-primary transition-colors"
            >
              <Download className="w-4 h-4" />
              Export PDF
            </button>
            <button
              onClick={() => exportToCSV('inventory', inventoryItems.map((i) => ({
                ID: i.id, Name: i.name, Category: i.category,
                'Current Stock': i.currentStock, 'Min Stock': i.minStock,
                Unit: i.unit, 'Value (Rs.)': i.value,
              })))}
              className="hero-chip text-foreground hover:border-primary/35 hover:text-primary transition-colors"
            >
              <Download className="w-4 h-4" />
              Export CSV
            </button>
            <button
              onClick={() => setShowAdjust(true)}
              className="hero-chip text-foreground hover:border-primary/35 hover:text-primary transition-colors"
            >
              <Wrench className="w-4 h-4" />
              Adjust Stock
            </button>
            <button
              onClick={() => loadInventory().catch(() => undefined)}
              className="inline-flex items-center gap-2 rounded-full bg-primary px-4 py-2 text-sm font-semibold text-primary-foreground shadow-lg shadow-primary/25 transition-all hover:brightness-110"
            >
              <RefreshCw className="w-4 h-4" />
              Refresh
            </button>
          </div>
        </div>
      </motion.div>

      {/* Summary Cards */}
      <div className="grid grid-cols-3 gap-4">
        {[
          { label: 'Total Inventory Value', value: `Rs. ${(totalValue / 1000000).toFixed(2)}M`, icon: Package, color: 'from-blue-500 to-blue-700' },
          { label: 'Low Stock Items', value: lowCount, icon: AlertTriangle, color: 'from-yellow-500 to-yellow-700' },
          { label: 'Critical Stock', value: criticalCount, icon: TrendingDown, color: 'from-red-500 to-red-700' },
        ].map((card, i) => (
          <motion.div
            key={i}
            className="insight-panel flex items-center gap-4"
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: i * 0.05 }}
          >
            <div className={`w-10 h-10 rounded-lg bg-gradient-to-br ${card.color} flex items-center justify-center shrink-0`}>
              <card.icon className="w-5 h-5 text-white" />
            </div>
            <div>
              <p className="text-xs text-muted-foreground font-medium">{card.label}</p>
              <p className="text-xl font-bold text-foreground mt-0.5">{card.value}</p>
            </div>
          </motion.div>
        ))}
      </div>

      {/* Filters */}
      <div className="surface-panel flex flex-col gap-3 rounded-[24px] p-4 lg:flex-row lg:items-center lg:justify-between">
        <div className="relative flex-1 max-w-xs">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search inventory..."
            className="w-full rounded-2xl border border-border/70 bg-background/65 py-2.5 pl-9 pr-4 text-sm text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-2 focus:ring-primary/40"
          />
        </div>
        <div className="flex flex-wrap gap-2">
          {['All', 'Low', 'Critical'].map((f) => (
            <button
              key={f}
              onClick={() => setFilter(f)}
              className={`rounded-full px-4 py-2 text-xs font-semibold border transition-all ${
                filter === f ? 'bg-primary text-primary-foreground border-primary' : 'bg-background/65 text-muted-foreground border-border/70 hover:border-primary/40'
              }`}
            >
              {f} {f === 'Low' ? `(${lowCount})` : f === 'Critical' ? `(${criticalCount})` : ''}
            </button>
          ))}
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        {/* Inventory Table */}
        <div className="lg:col-span-2">
          <motion.div
            className="insight-panel overflow-hidden p-0"
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.15 }}
          >
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b border-border bg-muted/30">
                    <th className="text-left px-4 py-3 text-xs font-semibold text-muted-foreground uppercase tracking-wider">Product</th>
                    <th className="text-left px-4 py-3 text-xs font-semibold text-muted-foreground uppercase tracking-wider">Stock</th>
                    <th className="text-left px-4 py-3 text-xs font-semibold text-muted-foreground uppercase tracking-wider">Min Stock</th>
                    <th className="text-left px-4 py-3 text-xs font-semibold text-muted-foreground uppercase tracking-wider">Level</th>
                    <th className="text-left px-4 py-3 text-xs font-semibold text-muted-foreground uppercase tracking-wider">Status</th>
                  </tr>
                </thead>
                <tbody>
                  {filtered.slice(0, visibleItems).map((item, i) => {
                    const info = getStockInfo(item.currentStock, item.minStock);
                    return (
                      <motion.tr
                        key={item.id}
                        className="border-b border-border/50 hover:bg-muted/20 transition-colors"
                        initial={{ opacity: 0, x: -10 }}
                        animate={{ opacity: 1, x: 0 }}
                        transition={{ delay: i * 0.04 }}
                      >
                        <td className="px-4 py-3">
                          <p className="font-semibold text-foreground">{item.name}</p>
                          <p className="text-xs text-muted-foreground">{item.category}</p>
                        </td>
                        <td className="px-4 py-3 font-bold text-foreground">{item.currentStock.toLocaleString()} <span className="text-xs font-normal text-muted-foreground">{item.unit}</span></td>
                        <td className="px-4 py-3 text-muted-foreground">{item.minStock} {item.unit}</td>
                        <td className="px-4 py-3 w-32">
                          <div className="h-1.5 bg-muted rounded-full overflow-hidden">
                            <motion.div
                              className={`h-full rounded-full ${info.bar}`}
                              initial={{ width: 0 }}
                              animate={{ width: `${info.pct}%` }}
                              transition={{ delay: i * 0.04 + 0.2, duration: 0.6 }}
                            />
                          </div>
                        </td>
                        <td className="px-4 py-3">
                          <span className={`text-xs font-semibold px-2 py-0.5 rounded-full border ${info.badge}`}>{info.label}</span>
                        </td>
                      </motion.tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
            {filtered.length > 20 && (
              <div className="px-4 py-3 border-t border-border bg-muted/10 flex items-center justify-center gap-2">
                {visibleItems < filtered.length && (
                  <button
                    type="button"
                    onClick={() => setVisibleItems((prev) => prev + 20)}
                    className="px-3 py-1.5 text-xs font-semibold rounded-lg border border-border bg-card hover:border-primary/40 hover:text-primary transition-all"
                  >
                    Show more ({Math.min(20, filtered.length - visibleItems)} more)
                  </button>
                )}
                {visibleItems > 20 && (
                  <button
                    type="button"
                    onClick={() => setVisibleItems(20)}
                    className="px-3 py-1.5 text-xs font-semibold rounded-lg border border-border bg-card hover:border-primary/40 hover:text-primary transition-all"
                  >
                    Show less
                  </button>
                )}
              </div>
            )}
          </motion.div>
        </div>

        {/* Stock Movement Log */}
        <motion.div
          className="insight-panel"
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.2 }}
        >
          <div className="mb-4 flex items-center justify-between gap-3">
            <h3 className="text-sm font-bold text-foreground">Stock Movement Log</h3>
            <span className="hero-chip py-1">{stockLogs.length} entries</span>
          </div>
          <div className="space-y-3">
            {stockLogs.slice(0, visibleLogs).map((log, i) => (
              <motion.div
                key={log.id}
                className="flex items-start gap-3 rounded-2xl border border-border/55 bg-background/50 p-3"
                initial={{ opacity: 0, x: 10 }}
                animate={{ opacity: 1, x: 0 }}
                transition={{ delay: 0.25 + i * 0.05 }}
              >
                <div className={`w-7 h-7 rounded-full flex items-center justify-center shrink-0 mt-0.5 ${
                  log.direction === 'up' ? 'bg-green-500/15 text-green-400' : 'bg-red-500/15 text-red-400'
                }`}>
                  {log.direction === 'up' ? <ArrowUp className="w-3.5 h-3.5" /> : <ArrowDown className="w-3.5 h-3.5" />}
                </div>
                <div className="flex-1 min-w-0">
                  <p className="text-xs font-semibold text-foreground">{log.product}</p>
                  <p className="text-[11px] text-muted-foreground mt-0.5">{log.notes}</p>
                  <p className="text-[10px] text-muted-foreground/60 mt-0.5">{log.date}</p>
                </div>
                <div className={`text-xs font-bold shrink-0 ${log.direction === 'up' ? 'text-green-400' : 'text-red-400'}`}>
                  {log.direction === 'up' ? '+' : '-'}{log.qty}
                </div>
              </motion.div>
            ))}
            {stockLogs.length === 0 && <div className="empty-state text-xs text-muted-foreground">No stock movement logs available.</div>}
          </div>
          {stockLogs.length > 20 && (
            <div className="mt-3 flex items-center justify-center gap-2">
              {visibleLogs < stockLogs.length && (
                <button
                  type="button"
                  onClick={() => setVisibleLogs((prev) => prev + 20)}
                  className="px-3 py-1.5 text-xs font-semibold rounded-lg border border-border bg-card hover:border-primary/40 hover:text-primary transition-all"
                >
                  Show more ({Math.min(20, stockLogs.length - visibleLogs)} more)
                </button>
              )}
              {visibleLogs > 20 && (
                <button
                  type="button"
                  onClick={() => setVisibleLogs(20)}
                  className="px-3 py-1.5 text-xs font-semibold rounded-lg border border-border bg-card hover:border-primary/40 hover:text-primary transition-all"
                >
                  Show less
                </button>
              )}
            </div>
          )}
        </motion.div>
      </div>

      {/* Adjust Stock Modal */}
      <AnimatePresence>
        {showAdjust && (
          <motion.div
            className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm"
            initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
          >
            <motion.div
              className="glass-strong w-full max-w-md mx-4 rounded-[28px]"
              initial={{ opacity: 0, scale: 0.9 }} animate={{ opacity: 1, scale: 1 }} exit={{ opacity: 0, scale: 0.9 }}
            >
              <div className="flex items-center justify-between p-5 border-b border-border">
                <h3 className="font-bold text-sm">Stock Adjustment</h3>
                <button onClick={() => setShowAdjust(false)}><Plus className="w-4 h-4 rotate-45 text-muted-foreground" /></button>
              </div>
              <div className="p-5 space-y-4">
                <div>
                  <label className="text-xs font-semibold text-muted-foreground block mb-1.5">Product</label>
                  <select value={adjustProductId} onChange={(e) => setAdjustProductId(e.target.value)} className="w-full px-3 py-2 text-sm rounded-lg border border-border bg-background text-foreground focus:outline-none focus:ring-2 focus:ring-primary/50">
                    {inventoryItems.map((i) => <option key={i.id} value={i.id}>{i.name}</option>)}
                  </select>
                </div>
                <div>
                  <label className="text-xs font-semibold text-muted-foreground block mb-1.5">Adjustment Type</label>
                  <select
                    value={adjustType}
                    onChange={(e) => setAdjustType(e.target.value)}
                    className="w-full px-3 py-2 text-sm rounded-lg border border-border bg-background text-foreground focus:outline-none focus:ring-2 focus:ring-primary/50"
                  >
                    <option>Add Stock</option>
                    <option>Remove Stock</option>
                    <option>Set Exact Stock</option>
                    <option>Mark as Damaged</option>
                  </select>
                </div>
                <div>
                  <label className="text-xs font-semibold text-muted-foreground block mb-1.5">Quantity</label>
                  <input type="number" value={adjustQuantity === 0 ? '' : adjustQuantity} onChange={(e) => setAdjustQuantity(Number(e.target.value) || 0)} placeholder="0" className="w-full px-3 py-2 text-sm rounded-lg border border-border bg-background text-foreground focus:outline-none focus:ring-2 focus:ring-primary/50" />
                </div>
                <div>
                  <label className="text-xs font-semibold text-muted-foreground block mb-1.5">Notes</label>
                  <textarea rows={2} value={adjustNotes} onChange={(e) => setAdjustNotes(e.target.value)} placeholder="Reason for adjustment..." className="w-full px-3 py-2 text-sm rounded-lg border border-border bg-background text-foreground focus:outline-none focus:ring-2 focus:ring-primary/50 resize-none" />
                </div>
              </div>
              <div className="p-5 border-t border-border flex gap-3 justify-end">
                <button onClick={() => setShowAdjust(false)} className="px-4 py-2 rounded-lg border border-border text-sm font-semibold hover:bg-muted transition-colors">Cancel</button>
                <button
                  onClick={async () => {
                    if (!adjustProductId || adjustQuantity <= 0) return;

                    const typeMap: Record<string, string> = {
                      'Add Stock': 'PURCHASE',
                      'Remove Stock': 'SALE',
                      'Set Exact Stock': 'ADJUSTMENT',
                      'Mark as Damaged': 'DAMAGE',
                    };

                    await api.post('/inventory/adjust', {
                      productId: adjustProductId,
                      type: typeMap[adjustType] ?? 'ADJUSTMENT',
                      quantity: adjustQuantity,
                      notes: adjustNotes,
                    });

                    setShowAdjust(false);
                    setAdjustQuantity(0);
                    setAdjustNotes('');
                    await loadInventory();
                  }}
                  className="px-5 py-2 rounded-lg bg-primary text-primary-foreground text-sm font-bold shadow-lg shadow-primary/25"
                >Save Adjustment</button>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
