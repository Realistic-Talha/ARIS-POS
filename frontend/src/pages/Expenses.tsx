import { useEffect, useMemo, useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { Plus, X, Download } from 'lucide-react';
import { PieChart, Pie, Cell, Tooltip, ResponsiveContainer } from 'recharts';
import { exportRecordsToPDF, exportToCSV } from '@/lib/export';
import { api, formatBackendDate, toNumber } from '@/lib/api';

type Expense = {
  id: string;
  category: string;
  amount: number;
  date: string;
  notes: string;
};

const categoryColors: Record<string, string> = {
  FUEL: '#3b82f6',
  WAGES: '#8b5cf6',
  SHOP_RENT: '#f59e0b',
  MAINTENANCE: '#ef4444',
  UTILITIES: '#10b981',
  OTHER: '#6b7280',
};

export default function Expenses() {
  const [expenses, setExpenses] = useState<Expense[]>([]);
  const [visibleExpenses, setVisibleExpenses] = useState(20);
  const [showAdd, setShowAdd] = useState(false);
  const [form, setForm] = useState({ category: 'OTHER', amount: 0, date: new Date().toISOString().slice(0, 10), notes: '' });

  const loadExpenses = async () => {
    const { data } = await api.get('/expenses');
    setExpenses(
      (data as any[]).map((expense) => ({
        id: expense.id,
        category: expense.category,
        amount: toNumber(expense.amount),
        date: formatBackendDate(expense.date),
        notes: expense.notes ?? '',
      })),
    );    setVisibleExpenses(20);  };

  useEffect(() => {
    loadExpenses().catch(() => undefined);
  }, []);

  const totalExpenses = useMemo(() => expenses.reduce((sum, expense) => sum + expense.amount, 0), [expenses]);

  const categorySummary = useMemo(
    () => Object.entries(
      expenses.reduce((acc, expense) => {
        acc[expense.category] = (acc[expense.category] ?? 0) + expense.amount;
        return acc;
      }, {} as Record<string, number>),
    ).map(([name, value]) => ({ name, value })),
    [expenses],
  );

  return (
    <div className="space-y-5">
      <motion.div className="flex items-center justify-between" initial={{ opacity: 0, y: -10 }} animate={{ opacity: 1, y: 0 }}>
        <div>
          <h1 className="text-2xl font-bold text-foreground">Expenses</h1>
          <p className="text-sm text-muted-foreground mt-0.5">Track store expenditures</p>
        </div>
        <div className="flex items-center gap-2">
          <button
            onClick={() => exportRecordsToPDF('Expense Register', expenses.map((expense) => ({
              id: expense.id,
              category: expense.category,
              amount: expense.amount,
              date: expense.date,
              notes: expense.notes,
            })), 'expense_register')}
            className="flex items-center gap-2 px-4 py-2.5 rounded-lg border border-border bg-card text-sm font-semibold hover:border-primary/40 hover:text-primary transition-all"
          >
            <Download className="w-4 h-4" />
            Export PDF
          </button>
          <button
            onClick={() => exportToCSV('expenses', expenses.map((expense) => ({
              ID: expense.id,
              Category: expense.category,
              Amount: expense.amount,
              Date: expense.date,
              Notes: expense.notes,
            })))}
            className="flex items-center gap-2 px-4 py-2.5 rounded-lg border border-border bg-card text-sm font-semibold hover:border-primary/40 hover:text-primary transition-all"
          >
            <Download className="w-4 h-4" />
            Export CSV
          </button>
          <button onClick={() => setShowAdd(true)} className="flex items-center gap-2 px-4 py-2.5 rounded-lg bg-primary text-primary-foreground text-sm font-semibold shadow-lg shadow-primary/25 hover:brightness-110 transition-all">
            <Plus className="w-4 h-4" />Add Expense
          </button>
        </div>
      </motion.div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        <div className="lg:col-span-1 rounded-xl border border-border bg-card p-5">
          <h3 className="font-semibold text-sm mb-1">Expense Distribution</h3>
          <div className="h-44">
            <ResponsiveContainer width="100%" height="100%">
              <PieChart>
                <Pie data={categorySummary} cx="50%" cy="50%" innerRadius={50} outerRadius={75} paddingAngle={3} dataKey="value" stroke="none">
                  {categorySummary.map((entry, index) => (
                    <Cell key={index} fill={categoryColors[entry.name] ?? '#6b7280'} />
                  ))}
                </Pie>
                <Tooltip formatter={(value: any) => [`Rs. ${Number(value).toLocaleString()}`, '']} />
              </PieChart>
            </ResponsiveContainer>
          </div>
          <p className="text-sm font-semibold text-foreground mt-3">Total: Rs. {totalExpenses.toLocaleString()}</p>
        </div>

        <div className="lg:col-span-2 rounded-xl border border-border bg-card overflow-hidden">
          <div className="divide-y divide-border/50">
            {expenses.slice(0, visibleExpenses).map((expense) => (
              <div key={expense.id} className="flex items-center gap-4 px-4 py-3 hover:bg-muted/20 transition-colors">
                <div className="flex-1 min-w-0">
                  <p className="text-sm font-semibold text-foreground">{expense.category}</p>
                  <p className="text-xs text-muted-foreground truncate">{expense.notes || 'No notes'}</p>
                </div>
                <div className="text-right shrink-0">
                  <p className="text-sm font-bold text-foreground">Rs. {expense.amount.toLocaleString()}</p>
                  <p className="text-[11px] text-muted-foreground">{expense.date}</p>
                </div>
              </div>
            ))}
          </div>
          {expenses.length > 20 && (
            <div className="px-4 py-3 border-t border-border bg-muted/10 flex items-center justify-center gap-2">
              {visibleExpenses < expenses.length && (
                <button
                  type="button"
                  onClick={() => setVisibleExpenses((prev) => prev + 20)}
                  className="px-3 py-1.5 text-xs font-semibold rounded-lg border border-border bg-card hover:border-primary/40 hover:text-primary transition-all"
                >
                  Show more ({Math.min(20, expenses.length - visibleExpenses)} more)
                </button>
              )}
              {visibleExpenses > 20 && (
                <button
                  type="button"
                  onClick={() => setVisibleExpenses(20)}
                  className="px-3 py-1.5 text-xs font-semibold rounded-lg border border-border bg-card hover:border-primary/40 hover:text-primary transition-all"
                >
                  Show less
                </button>
              )}
            </div>
          )}
        </div>
      </div>

      <AnimatePresence>
        {showAdd && (
          <motion.div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
            <motion.div className="bg-card border border-border rounded-2xl shadow-2xl w-full max-w-md mx-4" initial={{ opacity: 0, scale: 0.9 }} animate={{ opacity: 1, scale: 1 }} exit={{ opacity: 0, scale: 0.9 }}>
              <div className="flex items-center justify-between p-5 border-b border-border">
                <h3 className="font-bold text-sm">Add Expense</h3>
                <button onClick={() => setShowAdd(false)}><X className="w-5 h-5 text-muted-foreground" /></button>
              </div>
              <div className="p-5 space-y-4">
                <select value={form.category} onChange={(e) => setForm((prev) => ({ ...prev, category: e.target.value }))} className="w-full px-3 py-2 text-sm rounded-lg border border-border bg-background text-foreground">
                  {['FUEL', 'WAGES', 'SHOP_RENT', 'MAINTENANCE', 'UTILITIES', 'OTHER'].map((category) => <option key={category}>{category}</option>)}
                </select>
                <input type="number" value={form.amount === 0 ? '' : form.amount} onChange={(e) => setForm((prev) => ({ ...prev, amount: Number(e.target.value) || 0 }))} className="w-full px-3 py-2 text-sm rounded-lg border border-border bg-background text-foreground" />
                <input type="date" value={form.date} onChange={(e) => setForm((prev) => ({ ...prev, date: e.target.value }))} className="w-full px-3 py-2 text-sm rounded-lg border border-border bg-background text-foreground" />
                <textarea rows={2} value={form.notes} onChange={(e) => setForm((prev) => ({ ...prev, notes: e.target.value }))} className="w-full px-3 py-2 text-sm rounded-lg border border-border bg-background text-foreground resize-none" />
              </div>
              <div className="p-5 border-t border-border flex gap-3 justify-end">
                <button onClick={() => setShowAdd(false)} className="px-4 py-2 rounded-lg border border-border text-sm font-semibold hover:bg-muted transition-colors">Cancel</button>
                <button
                  onClick={async () => {
                    await api.post('/expenses', form);
                    setShowAdd(false);
                    setForm({ category: 'OTHER', amount: 0, date: new Date().toISOString().slice(0, 10), notes: '' });
                    await loadExpenses();
                  }}
                  className="px-5 py-2 rounded-lg bg-primary text-primary-foreground text-sm font-bold"
                >Save Expense</button>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
