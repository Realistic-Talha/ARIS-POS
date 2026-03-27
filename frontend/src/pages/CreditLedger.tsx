import { useEffect, useMemo, useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { CreditCard, X, DollarSign, Download } from 'lucide-react';
import { exportCustomerLedgerPDF, exportRecordsToPDF, exportToCSV } from '@/lib/export';
import { api, formatBackendDate, toNumber } from '@/lib/api';

type LedgerEntry = {
  id: string;
  customer: string;
  phone: string;
  balance: number;
};

type CustomerOption = {
  id: string;
  name: string;
};

type PaymentEntry = {
  customer: string;
  amount: number;
  date: string;
  note: string;
};

type CustomerLedgerRecord = {
  date: string;
  type: 'Sale' | 'Payment';
  reference: string;
  narration: string;
  debit: number;
  credit: number;
  balance: number;
};

type CustomerLedgerDetails = {
  customer: LedgerEntry;
  records: CustomerLedgerRecord[];
  openingBalance: number;
  closingBalance: number;
};

export default function CreditLedger() {
  const [ledger, setLedger] = useState<LedgerEntry[]>([]);
  const [payments, setPayments] = useState<PaymentEntry[]>([]);
  const [paymentCustomers, setPaymentCustomers] = useState<CustomerOption[]>([]);
  const [visibleLedger, setVisibleLedger] = useState(20);
  const [visiblePayments, setVisiblePayments] = useState(20);
  const [visibleRecords, setVisibleRecords] = useState(20);
  const [showPayment, setShowPayment] = useState(false);
  const [showLedgerDetails, setShowLedgerDetails] = useState(false);
  const [activeLedger, setActiveLedger] = useState<CustomerLedgerDetails | null>(null);
  const [isLedgerLoading, setIsLedgerLoading] = useState(false);
  const [statusMessage, setStatusMessage] = useState('');
  const [selectedCustomerId, setSelectedCustomerId] = useState('');
  const [amount, setAmount] = useState(0);
  const [notes, setNotes] = useState('');

  const loadData = async () => {
    const [customersResponse, paymentsResponse] = await Promise.all([
      api.get('/customers'),
      api.get('/customers/payments/recent'),
    ]);

    const customersRaw = customersResponse.data as any[];
    const customers = customersRaw.map((customer) => ({
      id: customer.id,
      customer: customer.name,
      phone: customer.phone ?? '-',
      balance: toNumber(customer.creditBalance),
    }));

    const customersWithCredit = customers.filter((customer) => customer.balance > 0);

    setLedger(customersWithCredit);
    setPayments(
      (paymentsResponse.data as any[]).map((payment) => ({
        customer: payment.customer?.name ?? '-',
        amount: toNumber(payment.amount),
        date: formatBackendDate(payment.date),
        note: payment.notes ?? '',
      })),
    );
    setPaymentCustomers(
      customersWithCredit.map((customer) => ({
        id: customer.id,
        name: customer.customer,
      })),
    );
    setVisibleLedger(20);
    setVisiblePayments(20);

    // Keep selected payment customer in sync with customers having credit.
    if (customersWithCredit.length > 0) {
      const hasSelectedCustomer = customersWithCredit.some((customer) => customer.id === selectedCustomerId);
      if (!selectedCustomerId || !hasSelectedCustomer) {
        setSelectedCustomerId(customersWithCredit[0].id);
      }
    } else {
      setSelectedCustomerId('');
    }
  };

  const buildCustomerLedger = async (entry: LedgerEntry) => {
    setIsLedgerLoading(true);
    setStatusMessage('');

    try {
      const [purchasesResponse, paymentsResponse] = await Promise.all([
        api.get(`/customers/${entry.id}/purchases`),
        api.get(`/customers/${entry.id}/payments`),
      ]);

      const salesRows = (purchasesResponse.data as any[]).map((sale) => ({
        timestamp: new Date(sale.date).getTime(),
        date: formatBackendDate(sale.date),
        type: 'Sale' as const,
        reference: sale.id,
        narration: `Sale (${sale.paymentMethod ?? 'N/A'})`,
        debit: toNumber(sale.totalAmount),
        credit: 0,
      }));

      const paymentRows = (paymentsResponse.data as any[]).map((payment) => ({
        timestamp: new Date(payment.date).getTime(),
        date: formatBackendDate(payment.date),
        type: 'Payment' as const,
        reference: payment.id,
        narration: payment.notes ?? 'Customer payment',
        debit: 0,
        credit: toNumber(payment.amount),
      }));

      const merged = [...salesRows, ...paymentRows].sort((a, b) => a.timestamp - b.timestamp);

      let runningBalance = 0;
      const records: CustomerLedgerRecord[] = merged.map((row) => {
        runningBalance += row.debit - row.credit;
        return {
          date: row.date,
          type: row.type,
          reference: row.reference,
          narration: row.narration,
          debit: row.debit,
          credit: row.credit,
          balance: runningBalance,
        };
      });

      setActiveLedger({
        customer: entry,
        records,
        openingBalance: 0,
        closingBalance: entry.balance,
      });
      setVisibleRecords(20);
      setShowLedgerDetails(true);
    } catch {
      setStatusMessage('Failed to load detailed customer ledger.');
    } finally {
      setIsLedgerLoading(false);
    }
  };

  const exportActiveCustomerLedger = () => {
    if (!activeLedger) return;

    exportCustomerLedgerPDF({
      customerName: activeLedger.customer.customer,
      customerPhone: activeLedger.customer.phone,
      generatedAt: new Date().toLocaleString('en-GB'),
      openingBalance: activeLedger.openingBalance,
      closingBalance: activeLedger.closingBalance,
      records: activeLedger.records,
    });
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
          {statusMessage && <p className="text-xs mt-1.5 text-primary">{statusMessage}</p>}
        </div>
        <div className="flex items-center gap-2">
          <button
            onClick={() => exportRecordsToPDF('Credit Ledger', ledger.map((entry) => ({
              id: entry.id,
              customer: entry.customer,
              phone: entry.phone,
              balance: entry.balance,
            })), 'credit_ledger')}
            className="flex items-center gap-2 px-4 py-2.5 rounded-lg border border-border bg-card text-sm font-semibold hover:border-primary/40 hover:text-primary transition-all"
          >
            <Download className="w-4 h-4" />
            Export PDF
          </button>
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
          <button
            onClick={() => {
              if (!selectedCustomerId && paymentCustomers.length > 0) {
                setSelectedCustomerId(paymentCustomers[0].id);
              }
              setShowPayment(true);
            }}
            className="flex items-center gap-2 px-4 py-2.5 rounded-lg bg-primary text-primary-foreground text-sm font-semibold shadow-lg shadow-primary/25 hover:brightness-110 transition-all"
          >
            <DollarSign className="w-4 h-4" />Record Payment
          </button>
        </div>
      </motion.div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <div className="space-y-3">
          {ledger.slice(0, visibleLedger).map((entry) => (
            <div key={entry.id} className="rounded-xl border border-border bg-card p-4">
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-sm font-semibold text-foreground">{entry.customer}</p>
                  <p className="text-xs text-muted-foreground">{entry.phone}</p>
                </div>
                <p className="text-lg font-black text-orange-400">Rs. {entry.balance.toLocaleString()}</p>
              </div>
              <div className="mt-3 flex justify-end">
                <button
                  onClick={() => buildCustomerLedger(entry)}
                  disabled={isLedgerLoading}
                  className="text-xs font-semibold px-3 py-1.5 rounded-lg border border-border hover:border-primary/40 hover:text-primary transition-colors disabled:opacity-60"
                >
                  {isLedgerLoading ? 'Loading...' : 'View / Export Ledger'}
                </button>
              </div>
            </div>
          ))}
          {ledger.length > 20 && (
            <div className="flex justify-center gap-2 pt-4">
              {visibleLedger < ledger.length && (
                <button onClick={() => setVisibleLedger((p) => p + 20)} className="px-4 py-2 rounded-lg bg-muted text-sm font-semibold hover:bg-muted/80 transition-colors">
                  Show more
                </button>
              )}
              {visibleLedger > 20 && (
                <button onClick={() => setVisibleLedger(20)} className="px-4 py-2 rounded-lg bg-muted text-sm font-semibold hover:bg-muted/80 transition-colors">
                  Show less
                </button>
              )}
            </div>
          )}
        </div>

        <div className="rounded-xl border border-border bg-card p-4">
          <h3 className="font-semibold text-sm text-foreground mb-3">Recent Payments</h3>
          <div className="space-y-2">
            {payments.slice(0, visiblePayments).map((payment, index) => (
              <div key={index} className="flex items-center justify-between py-2 border-b border-border/40 last:border-0">
                <div>
                  <p className="text-xs font-semibold text-foreground">{payment.customer}</p>
                  <p className="text-[11px] text-muted-foreground">{payment.date}{payment.note ? ` · ${payment.note}` : ''}</p>
                </div>
                <p className="text-xs font-bold text-green-400">+Rs. {payment.amount.toLocaleString()}</p>
              </div>
            ))}
          </div>
          {payments.length > 20 && (
            <div className="flex justify-center gap-2 pt-3 mt-3 border-t border-border/40">
              {visiblePayments < payments.length && (
                <button onClick={() => setVisiblePayments((p) => p + 20)} className="text-xs font-semibold px-3 py-1.5 rounded-lg bg-muted hover:bg-muted/80 transition-colors mt-2">
                  Show more
                </button>
              )}
              {visiblePayments > 20 && (
                <button onClick={() => setVisiblePayments(20)} className="text-xs font-semibold px-3 py-1.5 rounded-lg bg-muted hover:bg-muted/80 transition-colors mt-2">
                  Show less
                </button>
              )}
            </div>
          )}
          <div className="mt-4 pt-4 border-t border-border text-sm font-semibold text-foreground">
            Total Outstanding: <span className="text-orange-400">Rs. {totalOutstanding.toLocaleString()}</span>
          </div>
        </div>
      </div>

      <AnimatePresence>
        {showLedgerDetails && activeLedger && (
          <motion.div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
            <motion.div className="bg-card border border-border rounded-2xl shadow-2xl w-full max-w-4xl mx-4 max-h-[90vh] overflow-y-auto" initial={{ opacity: 0, scale: 0.95 }} animate={{ opacity: 1, scale: 1 }} exit={{ opacity: 0, scale: 0.95 }}>
              <div className="flex items-center justify-between p-5 border-b border-border">
                <div>
                  <h3 className="font-bold text-sm">Customer Ledger - {activeLedger.customer.customer}</h3>
                  <p className="text-xs text-muted-foreground mt-0.5">Phone: {activeLedger.customer.phone}</p>
                </div>
                <button onClick={() => setShowLedgerDetails(false)}><X className="w-5 h-5 text-muted-foreground" /></button>
              </div>

              <div className="p-5 space-y-4">
                <div className="grid grid-cols-3 gap-3">
                  <div className="rounded-lg border border-border bg-muted/20 p-3">
                    <p className="text-xs text-muted-foreground">Opening</p>
                    <p className="text-sm font-bold text-foreground">Rs. {activeLedger.openingBalance.toLocaleString()}</p>
                  </div>
                  <div className="rounded-lg border border-border bg-muted/20 p-3">
                    <p className="text-xs text-muted-foreground">Closing</p>
                    <p className="text-sm font-bold text-orange-400">Rs. {activeLedger.closingBalance.toLocaleString()}</p>
                  </div>
                  <div className="rounded-lg border border-border bg-muted/20 p-3">
                    <p className="text-xs text-muted-foreground">Records</p>
                    <p className="text-sm font-bold text-foreground">{activeLedger.records.length}</p>
                  </div>
                </div>

                <div className="rounded-xl border border-border overflow-hidden">
                  <table className="w-full text-sm">
                    <thead>
                      <tr className="border-b border-border bg-muted/30">
                        {['Date', 'Type', 'Reference', 'Narration', 'Debit', 'Credit', 'Balance'].map((header) => (
                          <th key={header} className="text-left px-3 py-2 text-[11px] font-semibold text-muted-foreground uppercase tracking-wider">{header}</th>
                        ))}
                      </tr>
                    </thead>
                    <tbody>
                      {activeLedger.records.slice(0, visibleRecords).map((record, index) => (
                        <tr key={`${record.reference}-${index}`} className="border-b border-border/50 hover:bg-muted/20">
                          <td className="px-3 py-2 text-xs text-muted-foreground">{record.date}</td>
                          <td className="px-3 py-2 text-xs font-semibold text-foreground">{record.type}</td>
                          <td className="px-3 py-2 font-mono text-[11px] text-primary">{record.reference}</td>
                          <td className="px-3 py-2 text-xs text-muted-foreground">{record.narration}</td>
                          <td className="px-3 py-2 text-xs text-red-500 dark:text-red-400">{record.debit ? `Rs. ${record.debit.toLocaleString()}` : '-'}</td>
                          <td className="px-3 py-2 text-xs text-green-600 dark:text-green-400">{record.credit ? `Rs. ${record.credit.toLocaleString()}` : '-'}</td>
                          <td className="px-3 py-2 text-xs font-semibold text-foreground">Rs. {record.balance.toLocaleString()}</td>
                        </tr>
                      ))}
                      {activeLedger.records.length === 0 && (
                        <tr>
                          <td colSpan={7} className="px-3 py-8 text-center text-xs text-muted-foreground">No ledger records found for this customer.</td>
                        </tr>
                      )}
                    </tbody>
                  </table>
                </div>
                {activeLedger.records.length > 20 && (
                  <div className="flex justify-center gap-2 pt-3 mt-3">
                    {visibleRecords < activeLedger.records.length && (
                      <button onClick={() => setVisibleRecords((p) => p + 20)} className="px-4 py-2 rounded-lg bg-muted text-sm font-semibold hover:bg-muted/80 transition-colors">
                        Show more
                      </button>
                    )}
                    {visibleRecords > 20 && (
                      <button onClick={() => setVisibleRecords(20)} className="px-4 py-2 rounded-lg bg-muted text-sm font-semibold hover:bg-muted/80 transition-colors">
                        Show less
                      </button>
                    )}
                  </div>
                )}
              </div>

              <div className="p-5 border-t border-border flex gap-3 justify-end">
                <button onClick={() => setShowLedgerDetails(false)} className="px-4 py-2 rounded-lg border border-border text-sm font-semibold hover:bg-muted transition-colors">Close</button>
                <button
                  onClick={exportActiveCustomerLedger}
                  className="px-5 py-2 rounded-lg bg-primary text-primary-foreground text-sm font-bold shadow-lg shadow-primary/25 flex items-center gap-2"
                >
                  <Download className="w-4 h-4" />Export Ledger PDF
                </button>
              </div>
            </motion.div>
          </motion.div>
        )}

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
                  {paymentCustomers.map((customer) => <option key={customer.id} value={customer.id}>{customer.name}</option>)}
                </select>
                <label className="text-xs font-semibold text-muted-foreground">Amount (Rs.)</label>
                <input type="number" value={amount === 0 ? '' : amount} onChange={(e) => setAmount(Number(e.target.value) || 0)} className="w-full px-3 py-2 text-sm rounded-lg border border-border bg-background text-foreground" />
                <label className="text-xs font-semibold text-muted-foreground">Notes</label>
                <input value={notes} onChange={(e) => setNotes(e.target.value)} className="w-full px-3 py-2 text-sm rounded-lg border border-border bg-background text-foreground" />
              </div>
              <div className="p-5 border-t border-border flex gap-3 justify-end">
                <button onClick={() => setShowPayment(false)} className="px-4 py-2 rounded-lg border border-border text-sm font-semibold hover:bg-muted transition-colors">Cancel</button>
                <button
                  onClick={async () => {
                    const isValidCustomer = paymentCustomers.some((customer) => customer.id === selectedCustomerId);
                    if (!isValidCustomer || amount <= 0) return;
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
