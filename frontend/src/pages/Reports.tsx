import { useEffect, useMemo, useState } from 'react';
import { motion } from 'framer-motion';
import {
  BarChart, Bar, AreaChart, Area, XAxis, YAxis, Tooltip, ResponsiveContainer,
  CartesianGrid, PieChart, Pie, Cell,
} from 'recharts';
import { Download } from 'lucide-react';
import { exportRecordsToPDF, exportToCSV } from '@/lib/export';
import { api, toNumber } from '@/lib/api';

type ReportData = {
  kpis: {
    monthRevenue: number;
    monthProfit: number;
    monthTransactions: number;
    inventoryValue: number;
    monthExpenses: number;
    monthReturnsValue: number;
    monthRefunds: number;
    monthReturnsCount: number;
  };
  dailySales: Array<{ day: string; sales: number; profit: number }>;
  monthlyRevenue: Array<{ month: string; revenue: number; profit: number }>;
  monthlyReturns: Array<{ month: string; saleReturns: number; purchaseReturns: number; refunds: number }>;
  topProducts: Array<{ name: string; revenue: number; units: number }>;
  paymentMix: Array<{ name: string; value: number }>;
};

const paymentColors = ['#10b981', '#f59e0b', '#3b82f6'];

export default function Reports() {
  const [report, setReport] = useState<ReportData>({
    kpis: {
      monthRevenue: 0,
      monthProfit: 0,
      monthTransactions: 0,
      inventoryValue: 0,
      monthExpenses: 0,
      monthReturnsValue: 0,
      monthRefunds: 0,
      monthReturnsCount: 0,
    },
    dailySales: [],
    monthlyRevenue: [],
    monthlyReturns: [],
    topProducts: [],
    paymentMix: [],
  });

  useEffect(() => {
    api.get('/reports/summary').then(({ data }) => {
      setReport({
        kpis: {
          monthRevenue: toNumber(data.kpis?.monthRevenue),
          monthProfit: toNumber(data.kpis?.monthProfit),
          monthTransactions: toNumber(data.kpis?.monthTransactions),
          inventoryValue: toNumber(data.kpis?.inventoryValue),
          monthExpenses: toNumber(data.kpis?.monthExpenses),
          monthReturnsValue: toNumber(data.kpis?.monthReturnsValue),
          monthRefunds: toNumber(data.kpis?.monthRefunds),
          monthReturnsCount: toNumber(data.kpis?.monthReturnsCount),
        },
        dailySales: (data.dailySales ?? []).map((entry: any) => ({
          day: entry.day,
          sales: toNumber(entry.sales),
          profit: toNumber(entry.profit),
        })),
        monthlyRevenue: (data.monthlyRevenue ?? []).map((entry: any) => ({
          month: entry.month,
          revenue: toNumber(entry.revenue),
          profit: toNumber(entry.profit),
        })),
        monthlyReturns: (data.monthlyReturns ?? []).map((entry: any) => ({
          month: entry.month,
          saleReturns: toNumber(entry.saleReturns),
          purchaseReturns: toNumber(entry.purchaseReturns),
          refunds: toNumber(entry.refunds),
        })),
        topProducts: (data.topProducts ?? []).map((entry: any) => ({
          name: entry.name,
          revenue: toNumber(entry.revenue),
          units: toNumber(entry.units),
        })),
        paymentMix: (data.paymentMix ?? []).map((entry: any) => ({
          name: entry.name,
          value: toNumber(entry.value),
        })),
      });
    }).catch(() => undefined);
  }, []);

  const rows = useMemo(
    () => [
      ...report.dailySales.map((entry) => ({ Type: 'Daily Sales', Label: entry.day, Sales: entry.sales, Profit: entry.profit })),
      ...report.monthlyRevenue.map((entry) => ({ Type: 'Monthly Revenue', Label: entry.month, Revenue: entry.revenue, Profit: entry.profit })),
      ...report.monthlyReturns.map((entry) => ({
        Type: 'Monthly Returns',
        Label: entry.month,
        SaleReturns: entry.saleReturns,
        PurchaseReturns: entry.purchaseReturns,
        Refunds: entry.refunds,
      })),
      ...report.topProducts.map((entry) => ({ Type: 'Top Product', Label: entry.name, Revenue: entry.revenue, Units: entry.units })),
      ...report.paymentMix.map((entry) => ({ Type: 'Payment Mix', Label: entry.name, Value: entry.value })),
    ],
    [report],
  );

  return (
    <div className="space-y-5">
      <motion.div className="flex items-center justify-between" initial={{ opacity: 0, y: -10 }} animate={{ opacity: 1, y: 0 }}>
        <div>
          <h1 className="text-2xl font-bold text-foreground">Reports & Analytics</h1>
          <p className="text-sm text-muted-foreground mt-0.5">Business performance insights</p>
        </div>
        <div className="flex items-center gap-2">
          <button onClick={() => exportRecordsToPDF('Reports Summary', rows, 'reports_summary')} className="flex items-center gap-2 px-4 py-2.5 rounded-lg border border-border bg-card text-sm font-semibold hover:border-primary/40 hover:text-primary transition-all">
            <Download className="w-4 h-4" />Export PDF
          </button>
          <button onClick={() => exportToCSV('reports_summary', rows)} className="flex items-center gap-2 px-4 py-2.5 rounded-lg border border-border bg-card text-sm font-semibold hover:border-primary/40 hover:text-primary transition-all">
            <Download className="w-4 h-4" />Export CSV
          </button>
        </div>
      </motion.div>

      <div className="grid grid-cols-2 lg:grid-cols-6 gap-4">
        {[
          { label: 'Monthly Revenue', value: report.kpis.monthRevenue },
          { label: 'Monthly Profit', value: report.kpis.monthProfit },
          { label: 'Transactions', value: report.kpis.monthTransactions },
          { label: 'Inventory Value', value: report.kpis.inventoryValue },
          { label: 'Returns Value', value: report.kpis.monthReturnsValue },
          { label: 'Refunds', value: report.kpis.monthRefunds },
        ].map((card) => (
          <div key={card.label} className="rounded-xl border border-border bg-card p-4">
            <p className="text-xs text-muted-foreground font-medium">{card.label}</p>
            <p className="text-lg font-bold text-foreground mt-0.5">{typeof card.value === 'number' && card.value > 999 ? `Rs. ${card.value.toLocaleString()}` : card.value}</p>
          </div>
        ))}
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <div className="rounded-xl border border-border bg-card p-5">
          <h3 className="font-semibold text-sm mb-4">Daily Sales</h3>
          <div className="h-48">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={report.dailySales} margin={{ left: -20 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="hsl(var(--border))" opacity={0.5} />
                <XAxis dataKey="day" stroke="hsl(var(--muted-foreground))" fontSize={10} tickLine={false} axisLine={false} />
                <YAxis stroke="hsl(var(--muted-foreground))" fontSize={10} tickLine={false} axisLine={false} />
                <Tooltip />
                <Area type="monotone" dataKey="sales" stroke="hsl(217,91%,60%)" fill="hsl(217,91%,60%,0.2)" />
                <Area type="monotone" dataKey="profit" stroke="hsl(186,100%,42%)" fill="hsl(186,100%,42%,0.2)" />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="rounded-xl border border-border bg-card p-5">
          <h3 className="font-semibold text-sm mb-4">Monthly Revenue</h3>
          <div className="h-48">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={report.monthlyRevenue} margin={{ left: -20 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="hsl(var(--border))" opacity={0.5} vertical={false} />
                <XAxis dataKey="month" stroke="hsl(var(--muted-foreground))" fontSize={10} tickLine={false} axisLine={false} />
                <YAxis stroke="hsl(var(--muted-foreground))" fontSize={10} tickLine={false} axisLine={false} />
                <Tooltip />
                <Bar dataKey="revenue" fill="hsl(217,91%,60%)" radius={[4, 4, 0, 0]} />
                <Bar dataKey="profit" fill="hsl(186,100%,42%)" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="rounded-xl border border-border bg-card p-5">
          <h3 className="font-semibold text-sm mb-4">Monthly Returns</h3>
          <div className="h-48">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={report.monthlyReturns} margin={{ left: -20 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="hsl(var(--border))" opacity={0.5} vertical={false} />
                <XAxis dataKey="month" stroke="hsl(var(--muted-foreground))" fontSize={10} tickLine={false} axisLine={false} />
                <YAxis stroke="hsl(var(--muted-foreground))" fontSize={10} tickLine={false} axisLine={false} />
                <Tooltip />
                <Bar dataKey="saleReturns" fill="hsl(24, 95%, 53%)" radius={[4, 4, 0, 0]} />
                <Bar dataKey="purchaseReturns" fill="hsl(186, 100%, 42%)" radius={[4, 4, 0, 0]} />
                <Bar dataKey="refunds" fill="hsl(0, 84%, 60%)" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        <div className="lg:col-span-2 rounded-xl border border-border bg-card p-5">
          <h3 className="font-semibold text-sm mb-3">Top Products</h3>
          <div className="space-y-2">
            {report.topProducts.map((product) => (
              <div key={product.name} className="flex items-center justify-between py-1 border-b border-border/40 last:border-0">
                <span className="text-xs text-foreground">{product.name}</span>
                <span className="text-xs font-semibold text-foreground">Rs. {product.revenue.toLocaleString()}</span>
              </div>
            ))}
          </div>
        </div>

        <div className="lg:col-span-1 rounded-xl border border-border bg-card p-5">
          <h3 className="font-semibold text-sm mb-3">Payment Mix</h3>
          <div className="h-40">
            <ResponsiveContainer width="100%" height="100%">
              <PieChart>
                <Pie data={report.paymentMix} cx="50%" cy="50%" innerRadius={40} outerRadius={65} paddingAngle={4} dataKey="value" stroke="none">
                  {report.paymentMix.map((entry, index) => <Cell key={entry.name} fill={paymentColors[index % paymentColors.length]} />)}
                </Pie>
                <Tooltip formatter={(value: any) => [`${value}%`, '']} />
              </PieChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>
    </div>
  );
}
