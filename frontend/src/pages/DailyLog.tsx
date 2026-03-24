import { useEffect, useState, useCallback, type ReactNode } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import {
  CalendarDays, TrendingUp, TrendingDown, ShoppingCart, Truck,
  Receipt, ArrowDownLeft, Download, RefreshCw,
  ChevronDown, ChevronRight, Package, Clock, Banknote, RotateCcw,
} from 'lucide-react';
import { api, toNumber } from '@/lib/api';
import { exportRecordsToPDF } from '@/lib/export';

// ─── Types ───────────────────────────────────────────────────────────────────

type SaleRecord = {
  id: string;
  time: string;
  customer: string;
  items: { name: string; qty: number; unit: string; price: number }[];
  subtotal: number;
  discount: number;
  total: number;
  paymentMethod: string;
  status: string;
};

type PurchaseRecord = {
  id: string;
  time: string;
  supplier: string;
  items: { name: string; qty: number; unit: string; costPrice: number }[];
  total: number;
  status: string;
};

type ExpenseRecord = {
  id: string;
  time: string;
  category: string;
  amount: number;
  notes: string;
};

type DeliveryRecord = {
  id: string;
  time: string;
  customer: string;
  product: string;
  qty: number;
  unit: string;
  charge: number;
  status: string;
  address: string;
};

type PaymentRecord = {
  id: string;
  time: string;
  customer: string;
  amount: number;
  notes: string;
};

type ReturnRecord = {
  id: string;
  time: string;
  type: 'SALE_RETURN' | 'PURCHASE_RETURN';
  referenceId: string | null;
  party: string;
  totalAmount: number;
  refundAmount: number;
  notes: string;
  items: { name: string; qty: number; unit: string; unitPrice: number }[];
};

type DailySummary = {
  totalRevenue: number;
  totalDiscount: number;
  totalPurchases: number;
  totalExpenses: number;
  totalPaymentsIn: number;
  totalReturns: number;
  totalRefunds: number;
  saleReturnRefunds: number;
  purchaseReturnRefunds: number;
  cashRevenue: number;
  netCashFlow: number;
  salesCount: number;
  purchasesCount: number;
  expensesCount: number;
  deliveriesCount: number;
  returnsCount: number;
};

type DailyLogData = {
  date: string;
  summary: DailySummary;
  sales: SaleRecord[];
  purchases: PurchaseRecord[];
  expenses: ExpenseRecord[];
  deliveries: DeliveryRecord[];
  payments: PaymentRecord[];
  returns: ReturnRecord[];
};

// ─── Helpers ─────────────────────────────────────────────────────────────────

const EMPTY_SUMMARY: DailySummary = {
  totalRevenue: 0, totalDiscount: 0, totalPurchases: 0,
  totalExpenses: 0, totalPaymentsIn: 0, totalReturns: 0,
  totalRefunds: 0, saleReturnRefunds: 0, purchaseReturnRefunds: 0, cashRevenue: 0,
  netCashFlow: 0, salesCount: 0, purchasesCount: 0,
  expensesCount: 0, deliveriesCount: 0, returnsCount: 0,
};

const EMPTY_LOG: DailyLogData = {
  date: new Date().toISOString(),
  summary: EMPTY_SUMMARY,
  sales: [], purchases: [], expenses: [], deliveries: [], payments: [], returns: [],
};

function formatTime(iso: string) {
  return new Date(iso).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' });
}

function fmt(n: number) {
  return `Rs. ${n.toLocaleString()}`;
}

function paymentLabel(method: string) {
  return method === 'CASH' ? 'Cash' : method === 'CREDIT' ? 'Credit' : 'Bank';
}

type Tab = 'sales' | 'purchases' | 'expenses' | 'deliveries' | 'payments' | 'returns';
type SaleStatus = 'PENDING' | 'COMPLETED' | 'CANCELLED';
type PurchaseStatus = 'PENDING' | 'COMPLETED' | 'CANCELLED';

const SALE_STATUS_OPTIONS: SaleStatus[] = ['PENDING', 'COMPLETED', 'CANCELLED'];
const PURCHASE_STATUS_OPTIONS: PurchaseStatus[] = ['PENDING', 'COMPLETED', 'CANCELLED'];
const LIST_PAGE_SIZE = 20;

const statusColors: Record<string, string> = {
  COMPLETED: 'bg-green-500/15 text-green-600 dark:text-green-400',
  DELIVERED: 'bg-green-500/15 text-green-600 dark:text-green-400',
  PENDING: 'bg-amber-500/15 text-amber-600 dark:text-amber-400',
  PREPARING: 'bg-blue-500/15 text-blue-500',
  OUT_FOR_DELIVERY: 'bg-cyan-500/15 text-cyan-600',
  CANCELLED: 'bg-red-500/15 text-red-500',
};

// ─── Expandable row ──────────────────────────────────────────────────────────

function ExpandRow({ summary, detail }: { summary: ReactNode; detail: ReactNode }) {
  const [open, setOpen] = useState(false);
  return (
    <div className="rounded-xl border border-border/55 bg-background/60 overflow-hidden">
      <div className="w-full flex items-center justify-between gap-2 px-4 py-3 hover:bg-muted/40 transition-colors">
        <div className="min-w-0 flex-1">{summary}</div>
        <button
          className="shrink-0 p-1 rounded-md hover:bg-muted/60"
          onClick={() => setOpen((v) => !v)}
          aria-label={open ? 'Collapse row' : 'Expand row'}
        >
          {open ? <ChevronDown className="w-4 h-4 text-muted-foreground" /> : <ChevronRight className="w-4 h-4 text-muted-foreground" />}
        </button>
      </div>
      <AnimatePresence>
        {open && (
          <motion.div
            initial={{ height: 0, opacity: 0 }}
            animate={{ height: 'auto', opacity: 1 }}
            exit={{ height: 0, opacity: 0 }}
            transition={{ duration: 0.18 }}
            className="overflow-hidden"
          >
            <div className="border-t border-border/40 px-4 py-3 bg-background/30">{detail}</div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

// ─── Main Page ───────────────────────────────────────────────────────────────

export default function DailyLog() {
  const today = new Date().toISOString().slice(0, 10);
  const [date, setDate] = useState(today);
  const [log, setLog] = useState<DailyLogData>(EMPTY_LOG);
  const [loading, setLoading] = useState(false);
  const [activeTab, setActiveTab] = useState<Tab>('sales');
  const [updatingSaleId, setUpdatingSaleId] = useState<string | null>(null);
  const [updatingPurchaseId, setUpdatingPurchaseId] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [visibleCounts, setVisibleCounts] = useState<Record<Tab, number>>({
    sales: LIST_PAGE_SIZE,
    purchases: LIST_PAGE_SIZE,
    expenses: LIST_PAGE_SIZE,
    deliveries: LIST_PAGE_SIZE,
    payments: LIST_PAGE_SIZE,
    returns: LIST_PAGE_SIZE,
  });

  const load = useCallback(async (d: string) => {
    setLoading(true);
    try {
      const tzOffsetMinutes = new Date().getTimezoneOffset();
      const { data } = await api.get<DailyLogData>(`/reports/daily?date=${d}&tzOffsetMinutes=${tzOffsetMinutes}`);
      setLog({
        date: data.date,
        summary: {
          totalRevenue: toNumber(data.summary?.totalRevenue),
          totalDiscount: toNumber(data.summary?.totalDiscount),
          totalPurchases: toNumber(data.summary?.totalPurchases),
          totalExpenses: toNumber(data.summary?.totalExpenses),
          totalPaymentsIn: toNumber(data.summary?.totalPaymentsIn),
          totalReturns: toNumber(data.summary?.totalReturns),
          totalRefunds: toNumber(data.summary?.totalRefunds),
          saleReturnRefunds: toNumber(data.summary?.saleReturnRefunds),
          purchaseReturnRefunds: toNumber(data.summary?.purchaseReturnRefunds),
          cashRevenue: toNumber(data.summary?.cashRevenue),
          netCashFlow: toNumber(data.summary?.netCashFlow),
          salesCount: toNumber(data.summary?.salesCount),
          purchasesCount: toNumber(data.summary?.purchasesCount),
          expensesCount: toNumber(data.summary?.expensesCount),
          deliveriesCount: toNumber(data.summary?.deliveriesCount),
          returnsCount: toNumber(data.summary?.returnsCount),
        },
        sales: (data.sales ?? []).map((s: any) => ({
          id: s.id, time: s.time, customer: s.customer,
          items: (s.items ?? []).map((i: any) => ({
            name: i.name, qty: toNumber(i.qty), unit: i.unit, price: toNumber(i.price),
          })),
          subtotal: toNumber(s.subtotal),
          discount: toNumber(s.discount),
          total: toNumber(s.total),
          paymentMethod: s.paymentMethod,
          status: s.status,
        })),
        purchases: (data.purchases ?? []).map((p: any) => ({
          id: p.id, time: p.time, supplier: p.supplier,
          items: (p.items ?? []).map((i: any) => ({
            name: i.name, qty: toNumber(i.qty), unit: i.unit, costPrice: toNumber(i.costPrice),
          })),
          total: toNumber(p.total),
          status: p.status,
        })),
        expenses: (data.expenses ?? []).map((e: any) => ({
          id: e.id, time: e.time, category: e.category, amount: toNumber(e.amount), notes: e.notes ?? '',
        })),
        deliveries: (data.deliveries ?? []).map((d: any) => ({
          id: d.id, time: d.time, customer: d.customer, product: d.product,
          qty: toNumber(d.qty), unit: d.unit, charge: toNumber(d.charge), status: d.status, address: d.address,
        })),
        payments: (data.payments ?? []).map((p: any) => ({
          id: p.id, time: p.time, customer: p.customer, amount: toNumber(p.amount), notes: p.notes ?? '',
        })),
        returns: (data.returns ?? []).map((r: any) => ({
          id: r.id,
          time: r.time,
          type: r.type,
          referenceId: r.referenceId ?? null,
          party: r.party ?? '-',
          totalAmount: toNumber(r.totalAmount),
          refundAmount: toNumber(r.refundAmount),
          notes: r.notes ?? '',
          items: (r.items ?? []).map((item: any) => ({
            name: item.name,
            qty: toNumber(item.qty),
            unit: item.unit,
            unitPrice: toNumber(item.unitPrice),
          })),
        })),
      });
    } catch {
      setLog(EMPTY_LOG);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { load(date); }, [date, load]);

  const updateSaleStatus = async (saleId: string, status: SaleStatus) => {
    setActionError(null);
    setUpdatingSaleId(saleId);
    try {
      await api.patch(`/sales/${saleId}/status`, { status });
      await load(date);
    } catch (error: any) {
      setActionError(error?.response?.data?.message ?? 'Failed to update sale status');
    } finally {
      setUpdatingSaleId(null);
    }
  };

  const updatePurchaseStatus = async (purchaseId: string, status: PurchaseStatus) => {
    setActionError(null);
    setUpdatingPurchaseId(purchaseId);
    try {
      await api.patch(`/purchases/${purchaseId}/status`, { status });
      await load(date);
    } catch (error: any) {
      setActionError(error?.response?.data?.message ?? 'Failed to update purchase status');
    } finally {
      setUpdatingPurchaseId(null);
    }
  };

  const { summary, sales, purchases, expenses, deliveries, payments, returns } = log;
  const visibleSales = sales.slice(0, visibleCounts.sales);
  const visiblePurchases = purchases.slice(0, visibleCounts.purchases);
  const visibleExpenses = expenses.slice(0, visibleCounts.expenses);
  const visibleDeliveries = deliveries.slice(0, visibleCounts.deliveries);
  const visiblePayments = payments.slice(0, visibleCounts.payments);
  const visibleReturns = returns.slice(0, visibleCounts.returns);

  const increaseVisible = (tab: Tab) => {
    setVisibleCounts((prev) => ({
      ...prev,
      [tab]: prev[tab] + LIST_PAGE_SIZE,
    }));
  };

  const resetVisible = (tab: Tab) => {
    setVisibleCounts((prev) => ({
      ...prev,
      [tab]: LIST_PAGE_SIZE,
    }));
  };

  const renderListControls = (tab: Tab, totalCount: number) => {
    if (totalCount <= LIST_PAGE_SIZE) return null;
    const visible = visibleCounts[tab];
    return (
      <div className="flex items-center justify-center gap-2 pt-2">
        {visible < totalCount && (
          <button
            type="button"
            onClick={() => increaseVisible(tab)}
            className="px-3 py-1.5 text-xs font-semibold rounded-lg border border-border bg-card hover:border-primary/40 hover:text-primary transition-all"
          >
            Show more ({Math.min(LIST_PAGE_SIZE, totalCount - visible)} more)
          </button>
        )}
        {visible > LIST_PAGE_SIZE && (
          <button
            type="button"
            onClick={() => resetVisible(tab)}
            className="px-3 py-1.5 text-xs font-semibold rounded-lg border border-border bg-card hover:border-primary/40 hover:text-primary transition-all"
          >
            Show less
          </button>
        )}
      </div>
    );
  };

  const tabs: { key: Tab; label: string; count: number; icon: React.ReactNode }[] = [
    { key: 'sales', label: 'Sales', count: sales.length, icon: <ShoppingCart className="w-4 h-4" /> },
    { key: 'purchases', label: 'Purchases', count: purchases.length, icon: <Package className="w-4 h-4" /> },
    { key: 'expenses', label: 'Expenses', count: expenses.length, icon: <Receipt className="w-4 h-4" /> },
    { key: 'deliveries', label: 'Deliveries', count: deliveries.length, icon: <Truck className="w-4 h-4" /> },
    { key: 'payments', label: 'Payments In', count: payments.length, icon: <ArrowDownLeft className="w-4 h-4" /> },
    { key: 'returns', label: 'Returns', count: returns.length, icon: <RotateCcw className="w-4 h-4" /> },
  ];

  function handleExportPDF() {
    const rows: Record<string, unknown>[] = [
      ...sales.map((s) => ({ Type: 'Sale', Time: formatTime(s.time), Party: s.customer, Amount: `Rs. ${s.total.toLocaleString()}`, Method: paymentLabel(s.paymentMethod), Notes: s.items.map((i) => `${i.name} x${i.qty}`).join(', ') })),
      ...purchases.map((p) => ({ Type: 'Purchase', Time: formatTime(p.time), Party: p.supplier, Amount: `Rs. ${p.total.toLocaleString()}`, Method: '-', Notes: p.items.map((i) => `${i.name} x${i.qty}`).join(', ') })),
      ...expenses.map((e) => ({ Type: 'Expense', Time: formatTime(e.time), Party: e.category, Amount: `Rs. ${e.amount.toLocaleString()}`, Method: '-', Notes: e.notes })),
      ...payments.map((p) => ({ Type: 'Payment In', Time: formatTime(p.time), Party: p.customer, Amount: `Rs. ${p.amount.toLocaleString()}`, Method: '-', Notes: p.notes })),
      ...deliveries.map((d) => ({ Type: 'Delivery', Time: formatTime(d.time), Party: d.customer, Amount: `Rs. ${d.charge.toLocaleString()}`, Method: d.status, Notes: `${d.product} x${d.qty}` })),
      ...returns.map((r) => ({
        Type: r.type === 'SALE_RETURN' ? 'Sale Return' : 'Purchase Return',
        Time: formatTime(r.time),
        Party: r.party,
        Amount: `Rs. ${r.refundAmount.toLocaleString()}`,
        Method: r.type,
        Notes: r.items.map((i) => `${i.name} x${i.qty}`).join(', '),
      })),
    ];
    exportRecordsToPDF(`Daily Activity Log – ${date}`, rows, `daily_log_${date}`);
  }

  const dateLabel = new Date(date + 'T00:00:00').toLocaleDateString('en-GB', {
    weekday: 'long', day: '2-digit', month: 'long', year: 'numeric',
  });
  const isToday = date === today;

  return (
    <div className="space-y-5">
      {/* ── Header ── */}
      <motion.div className="flex flex-wrap items-center justify-between gap-4" initial={{ opacity: 0, y: -10 }} animate={{ opacity: 1, y: 0 }}>
        <div>
          <div className="flex items-center gap-2 mb-0.5">
            <CalendarDays className="w-5 h-5 text-primary" />
            <h1 className="text-2xl font-bold text-foreground">Daily Log</h1>
            {isToday && (
              <span className="rounded-full bg-green-500/15 px-2.5 py-0.5 text-[11px] font-bold text-green-600 dark:text-green-400 border border-green-500/20">
                TODAY
              </span>
            )}
          </div>
          <p className="text-sm text-muted-foreground">{dateLabel}</p>
        </div>

        <div className="flex items-center gap-2 flex-wrap">
          <div className="flex items-center gap-2 rounded-xl border border-border/70 bg-card px-3 py-2">
            <CalendarDays className="w-4 h-4 text-muted-foreground" />
            <input
              type="date"
              value={date}
              max={today}
              onChange={(e) => setDate(e.target.value)}
              className="bg-transparent text-sm font-medium text-foreground outline-none"
            />
          </div>
          <button
            onClick={() => load(date)}
            disabled={loading}
            className="flex items-center gap-1.5 px-3 py-2 rounded-xl border border-border bg-card text-sm font-semibold hover:border-primary/40 hover:text-primary transition-all disabled:opacity-50"
          >
            <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
            Refresh
          </button>
          <button
            onClick={handleExportPDF}
            className="flex items-center gap-1.5 px-4 py-2 rounded-xl bg-primary text-primary-foreground text-sm font-semibold shadow-lg shadow-primary/25 hover:brightness-110 transition-all"
          >
            <Download className="w-4 h-4" />
            Export PDF
          </button>
        </div>
      </motion.div>

      {/* ── Summary Cards ── */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        {[
          {
            label: 'Total Revenue',
            value: fmt(summary.totalRevenue),
            sub: `${summary.salesCount} sales · ${fmt(summary.totalDiscount)} discounted`,
            icon: <TrendingUp className="w-5 h-5" />,
            color: 'text-green-600 dark:text-green-400',
            bg: 'bg-green-500/10',
          },
          {
            label: 'Total Purchases',
            value: fmt(summary.totalPurchases),
            sub: `${summary.purchasesCount} purchase orders`,
            icon: <Package className="w-5 h-5" />,
            color: 'text-amber-600 dark:text-amber-400',
            bg: 'bg-amber-500/10',
          },
          {
            label: 'Total Expenses',
            value: fmt(summary.totalExpenses),
            sub: `${summary.expensesCount} expense entries`,
            icon: <TrendingDown className="w-5 h-5" />,
            color: 'text-red-500 dark:text-red-400',
            bg: 'bg-red-500/10',
          },
          {
            label: 'Net Cash Flow',
            value: fmt(summary.netCashFlow),
            sub: `Cash in: ${fmt(summary.cashRevenue + summary.totalPaymentsIn)}`,
            icon: <Banknote className="w-5 h-5" />,
            color: summary.netCashFlow >= 0 ? 'text-primary' : 'text-red-500',
            bg: summary.netCashFlow >= 0 ? 'bg-primary/10' : 'bg-red-500/10',
          },
        ].map((card, i) => (
          <motion.div
            key={card.label}
            className="surface-panel rounded-2xl p-4"
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: i * 0.06 }}
          >
            <div className={`w-9 h-9 rounded-xl ${card.bg} flex items-center justify-center ${card.color} mb-3`}>
              {card.icon}
            </div>
            <p className="text-xs font-semibold text-muted-foreground uppercase tracking-wide">{card.label}</p>
            <p className={`text-xl font-extrabold mt-0.5 ${card.color}`}>{card.value}</p>
            <p className="text-[11px] text-muted-foreground mt-1">{card.sub}</p>
          </motion.div>
        ))}
      </div>

      {/* ── Payments In quick strip ── */}
      {summary.totalPaymentsIn > 0 && (
        <motion.div
          className="surface-panel rounded-2xl px-5 py-3 flex items-center gap-4"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
        >
          <div className="flex items-center gap-2 text-blue-500">
            <ArrowDownLeft className="w-4 h-4" />
            <span className="text-sm font-bold">Customer Payments Received</span>
          </div>
          <span className="text-sm font-extrabold text-foreground">{fmt(summary.totalPaymentsIn)}</span>
          <span className="text-xs text-muted-foreground">across {payments.length} payment{payments.length !== 1 ? 's' : ''}</span>
        </motion.div>
      )}

      {summary.returnsCount > 0 && (
        <motion.div
          className="surface-panel rounded-2xl px-5 py-3 flex items-center gap-4"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
        >
          <div className="flex items-center gap-2 text-orange-500">
            <RotateCcw className="w-4 h-4" />
            <span className="text-sm font-bold">Returns Processed</span>
          </div>
          <span className="text-sm font-extrabold text-foreground">{summary.returnsCount}</span>
          <span className="text-xs text-muted-foreground">
            Value: {fmt(summary.totalReturns)} · Refunds: {fmt(summary.totalRefunds)}
          </span>
        </motion.div>
      )}

      {/* ── Tabs ── */}
      <div className="surface-panel rounded-2xl overflow-hidden">
        {actionError && (
          <div className="px-4 py-3 text-sm text-red-600 bg-red-500/10 border-b border-red-500/20">{actionError}</div>
        )}
        {/* Tab bar */}
        <div className="flex items-center gap-0 border-b border-border/60 overflow-x-auto">
          {tabs.map((tab) => (
            <button
              key={tab.key}
              onClick={() => setActiveTab(tab.key)}
              className={`flex items-center gap-2 px-5 py-3.5 text-sm font-semibold whitespace-nowrap border-b-2 transition-all ${
                activeTab === tab.key
                  ? 'border-primary text-primary'
                  : 'border-transparent text-muted-foreground hover:text-foreground'
              }`}
            >
              {tab.icon}
              {tab.label}
              {tab.count > 0 && (
                <span className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${
                  activeTab === tab.key ? 'bg-primary/15 text-primary' : 'bg-muted text-muted-foreground'
                }`}>
                  {tab.count}
                </span>
              )}
            </button>
          ))}
        </div>

        {/* Tab content */}
        <div className="p-4">
          <AnimatePresence mode="wait">
            <motion.div
              key={activeTab}
              initial={{ opacity: 0, y: 6 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -6 }}
              transition={{ duration: 0.14 }}
            >

              {/* SALES */}
              {activeTab === 'sales' && (
                <div className="space-y-2">
                  {sales.length === 0 ? <EmptyState label="No sales recorded today" /> : visibleSales.map((sale) => (
                    <ExpandRow
                      key={sale.id}
                      summary={
                        <div className="flex items-center gap-3 min-w-0 flex-1 pr-2">
                          <div className="flex items-center gap-1.5 text-muted-foreground shrink-0">
                            <Clock className="w-3.5 h-3.5" />
                            <span className="text-xs font-mono">{formatTime(sale.time)}</span>
                          </div>
                          <ShoppingCart className="w-3.5 h-3.5 text-green-500 shrink-0" />
                          <span className="font-semibold text-sm truncate">{sale.customer}</span>
                          <span className={`ml-auto shrink-0 rounded-full px-2 py-0.5 text-[10px] font-bold ${statusColors[sale.status] ?? 'bg-muted text-muted-foreground'}`}>
                            {sale.status}
                          </span>
                          <select
                            value={sale.status}
                            onChange={(event) => updateSaleStatus(sale.id, event.target.value as SaleStatus)}
                            disabled={updatingSaleId === sale.id}
                            className="shrink-0 px-2 py-1 text-[11px] font-semibold rounded-md border border-border bg-background text-foreground disabled:opacity-60"
                          >
                            {SALE_STATUS_OPTIONS.map((status) => (
                              <option key={status} value={status}>
                                {status}
                              </option>
                            ))}
                          </select>
                          <span className={`shrink-0 rounded-full px-2 py-0.5 text-[10px] font-bold ${
                            sale.paymentMethod === 'CASH' ? 'bg-green-500/15 text-green-600 dark:text-green-400' :
                            sale.paymentMethod === 'CREDIT' ? 'bg-amber-500/15 text-amber-500' :
                            'bg-blue-500/15 text-blue-500'}`}>
                            {paymentLabel(sale.paymentMethod)}
                          </span>
                          {updatingSaleId === sale.id && (
                            <RefreshCw className="w-3.5 h-3.5 text-muted-foreground animate-spin shrink-0" />
                          )}
                          <span className="font-extrabold text-sm text-green-600 dark:text-green-400 shrink-0">
                            {fmt(sale.total)}
                          </span>
                        </div>
                      }
                      detail={
                        <div className="space-y-2">
                          <div className="grid grid-cols-2 gap-2 text-xs">
                            {sale.items.map((item, i) => (
                              <div key={i} className="flex justify-between bg-muted/40 rounded-lg px-3 py-1.5">
                                <span className="text-foreground font-medium">{item.name}</span>
                                <span className="text-muted-foreground">{item.qty} {item.unit} × Rs. {item.price.toLocaleString()}</span>
                              </div>
                            ))}
                          </div>
                          <div className="flex gap-4 text-xs text-muted-foreground border-t border-border/40 pt-2 mt-2">
                            <span>Subtotal: <strong className="text-foreground">{fmt(sale.subtotal)}</strong></span>
                            {sale.discount > 0 && <span>Discount: <strong className="text-red-400">- {fmt(sale.discount)}</strong></span>}
                            <span>Total: <strong className="text-green-600 dark:text-green-400">{fmt(sale.total)}</strong></span>
                          </div>
                        </div>
                      }
                    />
                  ))}
                  {renderListControls('sales', sales.length)}
                </div>
              )}

              {/* PURCHASES */}
              {activeTab === 'purchases' && (
                <div className="space-y-2">
                  {purchases.length === 0 ? <EmptyState label="No purchases recorded today" /> : visiblePurchases.map((purchase) => (
                    <ExpandRow
                      key={purchase.id}
                      summary={
                        <div className="flex items-center gap-3 min-w-0 flex-1 pr-2">
                          <div className="flex items-center gap-1.5 text-muted-foreground shrink-0">
                            <Clock className="w-3.5 h-3.5" />
                            <span className="text-xs font-mono">{formatTime(purchase.time)}</span>
                          </div>
                          <Package className="w-3.5 h-3.5 text-amber-500 shrink-0" />
                          <span className="font-semibold text-sm truncate">{purchase.supplier}</span>
                          <span className={`ml-auto shrink-0 rounded-full px-2 py-0.5 text-[10px] font-bold ${statusColors[purchase.status] ?? 'bg-muted text-muted-foreground'}`}>
                            {purchase.status}
                          </span>
                          <select
                            value={purchase.status}
                            onChange={(event) => updatePurchaseStatus(purchase.id, event.target.value as PurchaseStatus)}
                            disabled={updatingPurchaseId === purchase.id}
                            className="shrink-0 px-2 py-1 text-[11px] font-semibold rounded-md border border-border bg-background text-foreground disabled:opacity-60"
                          >
                            {PURCHASE_STATUS_OPTIONS.map((status) => (
                              <option key={status} value={status}>
                                {status}
                              </option>
                            ))}
                          </select>
                          {updatingPurchaseId === purchase.id && (
                            <RefreshCw className="w-3.5 h-3.5 text-muted-foreground animate-spin shrink-0" />
                          )}
                          <span className="font-extrabold text-sm text-amber-600 dark:text-amber-400 shrink-0">
                            {fmt(purchase.total)}
                          </span>
                        </div>
                      }
                      detail={
                        <div className="grid grid-cols-2 gap-2 text-xs">
                          {purchase.items.map((item, i) => (
                            <div key={i} className="flex justify-between bg-muted/40 rounded-lg px-3 py-1.5">
                              <span className="text-foreground font-medium">{item.name}</span>
                              <span className="text-muted-foreground">{item.qty} {item.unit} × Rs. {item.costPrice.toLocaleString()}</span>
                            </div>
                          ))}
                        </div>
                      }
                    />
                  ))}
                  {renderListControls('purchases', purchases.length)}
                </div>
              )}

              {/* EXPENSES */}
              {activeTab === 'expenses' && (
                <div className="space-y-2">
                  {expenses.length === 0 ? <EmptyState label="No expenses recorded today" /> : visibleExpenses.map((expense) => (
                    <div key={expense.id} className="flex items-center gap-3 rounded-xl border border-border/55 bg-background/60 px-4 py-3">
                      <div className="flex items-center gap-1.5 text-muted-foreground shrink-0">
                        <Clock className="w-3.5 h-3.5" />
                        <span className="text-xs font-mono">{formatTime(expense.time)}</span>
                      </div>
                      <Receipt className="w-3.5 h-3.5 text-red-500 shrink-0" />
                      <span className="font-semibold text-sm">{expense.category.replace(/_/g, ' ')}</span>
                      {expense.notes && <span className="text-xs text-muted-foreground truncate">{expense.notes}</span>}
                      <span className="ml-auto font-extrabold text-sm text-red-500 shrink-0">{fmt(expense.amount)}</span>
                    </div>
                  ))}
                  {expenses.length > 0 && (
                    <div className="flex justify-end text-xs font-bold text-foreground pt-1">
                      Total: <span className="text-red-500 ml-1">{fmt(summary.totalExpenses)}</span>
                    </div>
                  )}
                  {renderListControls('expenses', expenses.length)}
                </div>
              )}

              {/* DELIVERIES */}
              {activeTab === 'deliveries' && (
                <div className="space-y-2">
                  {deliveries.length === 0 ? <EmptyState label="No deliveries scheduled today" /> : visibleDeliveries.map((delivery) => (
                    <ExpandRow
                      key={delivery.id}
                      summary={
                        <div className="flex items-center gap-3 min-w-0 flex-1 pr-2">
                          <div className="flex items-center gap-1.5 text-muted-foreground shrink-0">
                            <Clock className="w-3.5 h-3.5" />
                            <span className="text-xs font-mono">{formatTime(delivery.time)}</span>
                          </div>
                          <Truck className="w-3.5 h-3.5 text-cyan-500 shrink-0" />
                          <span className="font-semibold text-sm truncate">{delivery.customer}</span>
                          <span className="text-xs text-muted-foreground truncate">{delivery.product}</span>
                          <span className={`ml-auto shrink-0 rounded-full px-2 py-0.5 text-[10px] font-bold ${statusColors[delivery.status] ?? 'bg-muted text-muted-foreground'}`}>
                            {delivery.status.replace(/_/g, ' ')}
                          </span>
                          {delivery.charge > 0 && (
                            <span className="font-extrabold text-sm text-cyan-600 dark:text-cyan-400 shrink-0">{fmt(delivery.charge)}</span>
                          )}
                        </div>
                      }
                      detail={
                        <div className="flex flex-wrap gap-4 text-xs text-muted-foreground">
                          <span>Product: <strong className="text-foreground">{delivery.product}</strong></span>
                          <span>Qty: <strong className="text-foreground">{delivery.qty} {delivery.unit}</strong></span>
                          <span>Address: <strong className="text-foreground">{delivery.address}</strong></span>
                          {delivery.charge > 0 && <span>Charge: <strong className="text-foreground">{fmt(delivery.charge)}</strong></span>}
                        </div>
                      }
                    />
                  ))}
                  {renderListControls('deliveries', deliveries.length)}
                </div>
              )}

              {/* PAYMENTS IN */}
              {activeTab === 'payments' && (
                <div className="space-y-2">
                  {payments.length === 0 ? <EmptyState label="No customer payments received today" /> : visiblePayments.map((payment) => (
                    <div key={payment.id} className="flex items-center gap-3 rounded-xl border border-border/55 bg-background/60 px-4 py-3">
                      <div className="flex items-center gap-1.5 text-muted-foreground shrink-0">
                        <Clock className="w-3.5 h-3.5" />
                        <span className="text-xs font-mono">{formatTime(payment.time)}</span>
                      </div>
                      <ArrowDownLeft className="w-3.5 h-3.5 text-blue-500 shrink-0" />
                      <span className="font-semibold text-sm">{payment.customer}</span>
                      {payment.notes && <span className="text-xs text-muted-foreground truncate">{payment.notes}</span>}
                      <span className="ml-auto font-extrabold text-sm text-blue-500 shrink-0">{fmt(payment.amount)}</span>
                    </div>
                  ))}
                  {payments.length > 0 && (
                    <div className="flex justify-end text-xs font-bold text-foreground pt-1">
                      Total: <span className="text-blue-500 ml-1">{fmt(summary.totalPaymentsIn)}</span>
                    </div>
                  )}
                  {renderListControls('payments', payments.length)}
                </div>
              )}

              {/* RETURNS */}
              {activeTab === 'returns' && (
                <div className="space-y-2">
                  {returns.length === 0 ? <EmptyState label="No returns recorded today" /> : visibleReturns.map((row) => (
                    <ExpandRow
                      key={row.id}
                      summary={
                        <div className="flex items-center gap-3 min-w-0 flex-1 pr-2">
                          <div className="flex items-center gap-1.5 text-muted-foreground shrink-0">
                            <Clock className="w-3.5 h-3.5" />
                            <span className="text-xs font-mono">{formatTime(row.time)}</span>
                          </div>
                          <RotateCcw className="w-3.5 h-3.5 text-orange-500 shrink-0" />
                          <span className="font-semibold text-sm truncate">{row.party}</span>
                          <span className="text-[10px] font-bold rounded-full px-2 py-0.5 bg-orange-500/15 text-orange-600 dark:text-orange-400">
                            {row.type === 'SALE_RETURN' ? 'SALE RETURN' : 'PURCHASE RETURN'}
                          </span>
                          <span className="ml-auto font-extrabold text-sm text-orange-600 dark:text-orange-400 shrink-0">
                            {fmt(row.refundAmount)}
                          </span>
                        </div>
                      }
                      detail={
                        <div className="space-y-2">
                          <div className="grid grid-cols-2 gap-2 text-xs">
                            {row.items.map((item, i) => (
                              <div key={i} className="flex justify-between bg-muted/40 rounded-lg px-3 py-1.5">
                                <span className="text-foreground font-medium">{item.name}</span>
                                <span className="text-muted-foreground">
                                  {item.qty} {item.unit} × Rs. {item.unitPrice.toLocaleString()}
                                </span>
                              </div>
                            ))}
                          </div>
                          <div className="flex flex-wrap gap-4 text-xs text-muted-foreground border-t border-border/40 pt-2 mt-2">
                            <span>Reference: <strong className="text-foreground">{row.referenceId ?? '-'}</strong></span>
                            <span>Total Value: <strong className="text-foreground">{fmt(row.totalAmount)}</strong></span>
                            <span>Refund: <strong className="text-orange-600 dark:text-orange-400">{fmt(row.refundAmount)}</strong></span>
                            {row.notes && <span>Notes: <strong className="text-foreground">{row.notes}</strong></span>}
                          </div>
                        </div>
                      }
                    />
                  ))}
                  {returns.length > 0 && (
                    <div className="flex justify-end text-xs font-bold text-foreground pt-1">
                      Total refunds: <span className="text-orange-500 ml-1">{fmt(summary.totalRefunds)}</span>
                    </div>
                  )}
                  {renderListControls('returns', returns.length)}
                </div>
              )}

            </motion.div>
          </AnimatePresence>
        </div>
      </div>

      {/* ── Loading overlay ── */}
      <AnimatePresence>
        {loading && (
          <motion.div
            className="fixed inset-0 z-50 bg-background/50 backdrop-blur-sm flex items-center justify-center"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
          >
            <div className="flex items-center gap-3 surface-panel rounded-2xl px-6 py-4 shadow-xl">
              <RefreshCw className="w-5 h-5 text-primary animate-spin" />
              <span className="text-sm font-semibold">Loading daily log…</span>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

function EmptyState({ label }: { label: string }) {
  return (
    <div className="flex flex-col items-center justify-center py-12 text-center">
      <CalendarDays className="w-10 h-10 text-muted-foreground/20 mb-3" />
      <p className="text-sm font-medium text-muted-foreground">{label}</p>
    </div>
  );
}
