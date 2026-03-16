import { useEffect, useMemo, useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { CreditCard, X, DollarSign, Download } from 'lucide-react';
import { exportToCSV } from '@/lib/export';
import { api, formatBackendDate, toNumber } from '@/lib/api';

type LedgerEntry = {
  id: string;
  customer: string;
  phone: string;
  balance: number;
};

type PaymentEntry = {
  customer: string;
  amount: number;
  date: string;
  note: string;
};

export default function CreditLedger() {
  const [ledger, setLedger] = useState<LedgerEntry[]>([]);
  const [payments, setPayments] = useState<PaymentEntry[]>([]);
  const [showPayment, setShowPayment] = useState(false);
  const [selectedCustomerId, setSelectedCustomerId] = useState('');
  const [amount, setAmount] = useState(0);
  const [notes, setNotes] = useState('');

  const loadData = async () => {
    const [customersResponse, paymentsResponse] = await Promise.all([
      api.get('/customers'),
      api.get('/customers/payments/recent'),
    ]);

    const customers = (customersResponse.data as any[]).map((customer) => ({
      id: customer.id,
      customer: customer.name,
      phone: customer.phone ?? '-',
      balance: toNumber(customer.creditBalance),
    }));

    setLedger(customers.filter((customer) => customer.balance > 0));
    setPayments(
      (paymentsResponse.data as any[]).map((payment) => ({
        customer: payment.customer?.name ?? '-',
        amount: toNumber(payment.amount),
        date: formatBackendDate(payment.date),
        note: payment.notes ?? '',
      })),
    );

    if (!selectedCustomerId && customers.length > 0) {
      setSelectedCustomerId(customers[0].id);
    }
  };

  useEffect(() => {
    loadData().catch(() => undefined);
  }, []);

  const totalOutstanding = useMemo(
    () => ledger.reduce((sum, entry) => sum + entry.balance, 0),
    [ledger],
  );

  return (
    <div className="space-y-5">
      <motion.div className="flex items-center justify-between" initial={{ opacity: 0, y: -10 }} animate={{ opacity: 1, y: 0 }}>
        <div>
          <h1 className="text-2xl font-bold text-foreground">Credit Ledger</h1>
          <p className="text-sm text-muted-foreground mt-0.5">Track customer debts and payments</p>
        </div>
        <div className="flex items-center gap-2">
          <button
            onClick={() => exportToCSV('credit-ledger', ledger.map((entry) => ({
              ID: entry.id,
              Customer: entry.customer,
              Phone: entry.phone,
              Balance: entry.balance,
            })))}
            className="flex items-center gap-2 px-4 py-2.5 rounded-lg border border-border bg-card text-sm font-semibold hover:border-primary/40 hover:text-primary transition-all"
          >
            <Download className="w-4 h-4" />
            Export CSV
          </button>
          <button onClick={() => setShowPayment(true)} className="flex items-center gap-2 px-4 py-2.5 rounded-lg bg-primary text-primary-foreground text-sm font-semibold shadow-lg shadow-primary/25 hover:brightness-110 transition-all">
            <DollarSign className="w-4 h-4" />Record Payment
          </button>
        </div>
      </motion.div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <div className="space-y-3">
          {ledger.map((entry) => (
            <div key={entry.id} className="rounded-xl border border-border bg-card p-4">
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-sm font-semibold text-foreground">{entry.customer}</p>
                  <p className="text-xs text-muted-foreground">{entry.phone}</p>
                </div>
                <p className="text-lg font-black text-orange-400">Rs. {entry.balance.toLocaleString()}</p>
              </div>
            </div>
          ))}
        </div>

        <div className="rounded-xl border border-border bg-card p-4">
          <h3 className="font-semibold text-sm text-foreground mb-3">Recent Payments</h3>
          <div className="space-y-2">
            {payments.map((payment, index) => (
              <div key={index} className="flex items-center justify-between py-2 border-b border-border/40 last:border-0">
                <div>
                  <p className="text-xs font-semibold text-foreground">{payment.customer}</p>
                  <p className="text-[11px] text-muted-foreground">{payment.date}{payment.note ? ` · ${payment.note}` : ''}</p>
                </div>
                <p className="text-xs font-bold text-green-400">+Rs. {payment.amount.toLocaleString()}</p>
              </div>
            ))}
          </div>
          <div className="mt-4 pt-4 border-t border-border text-sm font-semibold text-foreground">
            Total Outstanding: <span className="text-orange-400">Rs. {totalOutstanding.toLocaleString()}</span>
          </div>
        </div>
      </div>

      <AnimatePresence>
        {showPayment && (
          <motion.div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
            <motion.div className="bg-card border border-border rounded-2xl shadow-2xl w-full max-w-md mx-4" initial={{ opacity: 0, scale: 0.9 }} animate={{ opacity: 1, scale: 1 }} exit={{ opacity: 0, scale: 0.9 }}>
              <div className="flex items-center justify-between p-5 border-b border-border">
                <h3 className="font-bold">Record Payment</h3>
                <button onClick={() => setShowPayment(false)}><X className="w-5 h-5 text-muted-foreground" /></button>
              </div>
              <div className="p-5 space-y-3">
                <label className="text-xs font-semibold text-muted-foreground">Customer</label>
                <select value={selectedCustomerId} onChange={(e) => setSelectedCustomerId(e.target.value)} className="w-full px-3 py-2 text-sm rounded-lg border border-border bg-background text-foreground">
                  {ledger.map((entry) => <option key={entry.id} value={entry.id}>{entry.customer}</option>)}
                </select>
                <label className="text-xs font-semibold text-muted-foreground">Amount (Rs.)</label>
                <input type="number" value={amount} onChange={(e) => setAmount(Number(e.target.value))} className="w-full px-3 py-2 text-sm rounded-lg border border-border bg-background text-foreground" />
                <label className="text-xs font-semibold text-muted-foreground">Notes</label>
                <input value={notes} onChange={(e) => setNotes(e.target.value)} className="w-full px-3 py-2 text-sm rounded-lg border border-border bg-background text-foreground" />
              </div>
              <div className="p-5 border-t border-border flex gap-3 justify-end">
                <button onClick={() => setShowPayment(false)} className="px-4 py-2 rounded-lg border border-border text-sm font-semibold hover:bg-muted transition-colors">Cancel</button>
                <button
                  onClick={async () => {
                    if (!selectedCustomerId || amount <= 0) return;
                    await api.post(`/customers/${selectedCustomerId}/payments`, { amount, notes });
                    setShowPayment(false);
                    setAmount(0);
                    setNotes('');
                    await loadData();
                  }}
                  className="px-5 py-2 rounded-lg bg-green-600 text-white text-sm font-bold shadow-lg shadow-green-600/25 flex items-center gap-2"
                >
                  <CreditCard className="w-4 h-4" />Record
                </button>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
