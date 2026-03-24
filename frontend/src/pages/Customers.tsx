import { useEffect, useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { Plus, Search, Phone, Building2, CreditCard, X, Download } from 'lucide-react';
import { exportRecordsToPDF, exportToCSV } from '@/lib/export';
import { api, formatBackendDate, toNumber } from '@/lib/api';

type Customer = {
  id: string;
  name: string;
  phone: string;
  company: string;
  address: string;
  creditBalance: number;
  totalPurchases: number;
  lastPurchase: string;
};

type Purchase = {
  id: string;
  date: string;
  items: number;
  total: number;
  method: string;
};

const CUSTOMERS_PAGE_SIZE = 20;
const HISTORY_PAGE_SIZE = 20;

export default function Customers() {
  const [customers, setCustomers] = useState<Customer[]>([]);
  const [visibleCustomers, setVisibleCustomers] = useState(CUSTOMERS_PAGE_SIZE);
  const [search, setSearch] = useState('');
  const [selectedCustomer, setSelectedCustomer] = useState<Customer | null>(null);
  const [purchaseHistory, setPurchaseHistory] = useState<Purchase[]>([]);
  const [customerHistory, setCustomerHistory] = useState<any[]>([]);
  const [visibleHistory, setVisibleHistory] = useState(HISTORY_PAGE_SIZE);
  const [loadingHistory, setLoadingHistory] = useState(false);
  const [showAdd, setShowAdd] = useState(false);
  const [newCustomer, setNewCustomer] = useState({
    name: '',
    phone: '',
    companyName: '',
    address: '',
  });

  const loadCustomers = async () => {
    const { data } = await api.get('/customers');
    setCustomers(
      (data as any[]).map((customer) => ({
        id: customer.id,
        name: customer.name,
        phone: customer.phone ?? '',
        company: customer.companyName ?? '',
        address: customer.address ?? '',
        creditBalance: toNumber(customer.creditBalance),
        totalPurchases: toNumber(customer.totalPurchases),
        lastPurchase: customer.lastPurchaseDate ? formatBackendDate(customer.lastPurchaseDate) : '-',
      })),
    );
  };

  useEffect(() => {
    loadCustomers().catch(() => undefined);
  }, []);

  useEffect(() => {
    setVisibleCustomers(CUSTOMERS_PAGE_SIZE);
  }, [search, customers.length]);

  const filtered = customers.filter((customer) => {
    const query = search.toLowerCase();
    return (
      customer.name.toLowerCase().includes(query) ||
      customer.phone.includes(search) ||
      customer.company.toLowerCase().includes(query)
    );
  });

  return (
    <div className="space-y-5">
      <motion.div className="page-hero px-6 py-6" initial={{ opacity: 0, y: -10 }} animate={{ opacity: 1, y: 0 }}>
        <div className="relative space-y-5">
          <div className="flex flex-wrap items-center gap-2">
            <span className="hero-chip">Customer directory</span>
            <span className="hero-chip">Credit tracking</span>
            <span className="hero-chip">Purchase history</span>
          </div>
          <div className="flex flex-col gap-5 xl:flex-row xl:items-end xl:justify-between">
            <div>
              <h1 className="text-3xl font-extrabold text-foreground">Customers</h1>
              <p className="mt-1.5 max-w-2xl text-sm text-muted-foreground">
                Review customer relationships, open balances, and purchase activity in a cleaner operational view.
              </p>
            </div>
            <div className="grid grid-cols-2 gap-3 sm:min-w-[320px]">
              <div className="metric-tile px-4 py-3">
                <p className="text-[11px] font-semibold uppercase tracking-[0.18em] text-muted-foreground">Customers</p>
                <p className="mt-1 text-lg font-extrabold text-foreground">{customers.length}</p>
              </div>
              <div className="metric-tile px-4 py-3">
                <p className="text-[11px] font-semibold uppercase tracking-[0.18em] text-muted-foreground">With Credit</p>
                <p className="mt-1 text-lg font-extrabold text-foreground">{customers.filter((customer) => customer.creditBalance > 0).length}</p>
              </div>
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button
              onClick={() => exportRecordsToPDF('Customer Directory', customers.map((customer) => ({
                id: customer.id,
                name: customer.name,
                phone: customer.phone,
                company: customer.company,
                address: customer.address,
                creditBalance: customer.creditBalance,
                totalPurchases: customer.totalPurchases,
                lastPurchase: customer.lastPurchase,
              })), 'customer_directory')}
              className="hero-chip text-foreground hover:border-primary/35 hover:text-primary transition-colors"
            >
              <Download className="w-4 h-4" />
              Export PDF
            </button>
            <button
              onClick={() => exportToCSV('customers', customers.map((customer) => ({
                ID: customer.id,
                Name: customer.name,
                Phone: customer.phone,
                Company: customer.company,
                Address: customer.address,
                'Credit Balance (Rs.)': customer.creditBalance,
                'Total Purchases (Rs.)': customer.totalPurchases,
                'Last Purchase': customer.lastPurchase,
              })))}
              className="hero-chip text-foreground hover:border-primary/35 hover:text-primary transition-colors"
            >
              <Download className="w-4 h-4" />
              Export CSV
            </button>
            <button
              onClick={() => setShowAdd(true)}
              className="inline-flex items-center gap-2 rounded-full bg-primary px-4 py-2 text-sm font-semibold text-primary-foreground shadow-lg shadow-primary/25 transition-all hover:brightness-110"
            >
              <Plus className="w-4 h-4" />
              Add Customer
            </button>
          </div>
        </div>
      </motion.div>

      <div className="surface-panel max-w-xs rounded-[24px] p-2">
        <div className="relative">
        <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
        <input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search customers..." className="w-full rounded-2xl border border-border/60 bg-background/60 py-2.5 pl-9 pr-4 text-sm text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-2 focus:ring-primary/40" />
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-3">
        {filtered.slice(0, visibleCustomers).map((customer, index) => (
          <motion.div
            key={customer.id}
            className="group relative cursor-pointer overflow-hidden rounded-[24px] border border-border/70 bg-card/88 p-4 transition-all card-hover"
            initial={{ opacity: 0, y: 15 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: index * 0.04 }}
            onClick={async () => {
              setSelectedCustomer(customer);
              setVisibleHistory(HISTORY_PAGE_SIZE);
              setLoadingHistory(true);
              try {
                const response = await api.get(`/customers/${customer.id}/history`);
                setCustomerHistory(
                  (response.data as any[]).map((event) => ({
                    ...event,
                    date: formatBackendDate(event.date),
                  }))
                );
              } finally {
                setLoadingHistory(false);
              }
              // Optionally, still load purchase history for legacy UI
              const resp = await api.get(`/customers/${customer.id}/purchases`);
              setPurchaseHistory(
                (resp.data as any[]).map((purchase) => ({
                  id: purchase.id,
                  date: formatBackendDate(purchase.date),
                  items: Array.isArray(purchase.items) ? purchase.items.length : 0,
                  total: toNumber(purchase.totalAmount),
                  method: purchase.paymentMethod,
                }))
              );
            }}
          >
            <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(circle_at_top_right,hsl(var(--primary)/0.14),transparent_30%),radial-gradient(circle_at_bottom_left,hsl(var(--accent)/0.10),transparent_34%)] opacity-0 transition-opacity duration-300 group-hover:opacity-100" />
            <div className="flex items-start justify-between">
              <div className="flex items-center gap-3">
                <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl bg-gradient-to-br from-primary to-accent text-sm font-bold text-white shadow-lg shadow-primary/20">
                  {customer.name.charAt(0)}
                </div>
                <div>
                  <p className="font-semibold text-sm text-foreground">{customer.name}</p>
                  <p className="text-xs text-muted-foreground">{customer.company || '-'}</p>
                </div>
              </div>
              {customer.creditBalance > 0 ? (
                <span className="rounded-full px-2.5 py-1 text-xs font-semibold status-warning">
                  Credit: Rs. {(customer.creditBalance / 1000).toFixed(0)}k
                </span>
              ) : (
                <span className="rounded-full px-2.5 py-1 text-xs font-semibold status-success">Cleared</span>
              )}
            </div>
            <div className="flex items-center gap-4 mt-3 text-xs text-muted-foreground">
              <div className="flex items-center gap-1"><Phone className="w-3 h-3" />{customer.phone || '-'}</div>
              <div className="flex items-center gap-1"><Building2 className="w-3 h-3" />{(customer.address || '-').split(',')[0]}</div>
            </div>
            <div className="mt-3 border-t border-border/50 pt-3 text-xs text-muted-foreground">
              Total Purchases: <span className="font-semibold text-foreground">Rs. {(customer.totalPurchases / 1000).toFixed(0)}k</span>
            </div>
          </motion.div>
        ))}
        {filtered.length === 0 && <div className="empty-state text-sm text-muted-foreground lg:col-span-2">No customers match the current search.</div>}
      </div>
      {filtered.length > CUSTOMERS_PAGE_SIZE && (
        <div className="flex items-center justify-center gap-2">
          {visibleCustomers < filtered.length && (
            <button
              type="button"
              onClick={() => setVisibleCustomers((prev) => prev + CUSTOMERS_PAGE_SIZE)}
              className="px-3 py-1.5 text-xs font-semibold rounded-lg border border-border bg-card hover:border-primary/40 hover:text-primary transition-all"
            >
              Show more ({Math.min(CUSTOMERS_PAGE_SIZE, filtered.length - visibleCustomers)} more)
            </button>
          )}
          {visibleCustomers > CUSTOMERS_PAGE_SIZE && (
            <button
              type="button"
              onClick={() => setVisibleCustomers(CUSTOMERS_PAGE_SIZE)}
              className="px-3 py-1.5 text-xs font-semibold rounded-lg border border-border bg-card hover:border-primary/40 hover:text-primary transition-all"
            >
              Show less
            </button>
          )}
        </div>
      )}

      <AnimatePresence>
        {selectedCustomer && (
          <motion.div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
            <motion.div className="glass-strong w-full max-w-xl mx-4 max-h-[90vh] overflow-y-auto rounded-[28px]" initial={{ opacity: 0, scale: 0.9 }} animate={{ opacity: 1, scale: 1 }} exit={{ opacity: 0, scale: 0.9 }}>
              <div className="flex items-center justify-between p-5 border-b border-border">
                <h3 className="font-bold text-sm">{selectedCustomer.name}</h3>
                <button onClick={() => setSelectedCustomer(null)}><X className="w-5 h-5 text-muted-foreground" /></button>
              </div>
              <div className="p-5 space-y-4">
                <div className="grid grid-cols-2 gap-3">
                  <div className="rounded-2xl border border-border/55 bg-background/55 p-3"><p className="text-xs text-muted-foreground">Phone</p><p className="mt-0.5 text-sm font-semibold">{selectedCustomer.phone || '-'}</p></div>
                  <div className="rounded-2xl border border-border/55 bg-background/55 p-3"><p className="text-xs text-muted-foreground">Address</p><p className="mt-0.5 text-sm font-semibold">{selectedCustomer.address || '-'}</p></div>
                  <div className="rounded-2xl border border-border/55 bg-background/55 p-3"><p className="text-xs text-muted-foreground">Total Purchases</p><p className="mt-0.5 text-sm font-semibold">Rs. {selectedCustomer.totalPurchases.toLocaleString()}</p></div>
                  <div className="rounded-2xl border border-border/55 bg-background/55 p-3"><p className="text-xs text-muted-foreground">Credit Balance</p><p className="mt-0.5 text-sm font-semibold text-orange-500 dark:text-orange-400">Rs. {selectedCustomer.creditBalance.toLocaleString()}</p></div>
                </div>
                <div>
                  <div className="flex items-center justify-between mb-2">
                    <h4 className="font-semibold text-sm">Customer History</h4>
                    <button
                      className="inline-flex items-center gap-1 px-2 py-1 rounded bg-primary text-primary-foreground text-xs font-semibold hover:brightness-110"
                      onClick={() => {
                        if (!customerHistory.length) return;
                        exportRecordsToPDF(
                          `Customer History - ${selectedCustomer?.name}`,
                          customerHistory.map((event) => ({
                            Date: event.date,
                            Type: event.type.charAt(0).toUpperCase() + event.type.slice(1),
                            Amount: event.amount,
                            Reference: event.id,
                          })),
                          `customer_history_${selectedCustomer?.name || ''}`
                        );
                      }}
                      disabled={!customerHistory.length}
                    >
                      <Download className="w-3 h-3" /> Export PDF
                    </button>
                  </div>
                  {loadingHistory ? (
                    <div className="text-xs text-muted-foreground">Loading history...</div>
                  ) : customerHistory.length === 0 ? (
                    <div className="text-xs text-muted-foreground">No history found for this customer.</div>
                  ) : (
                    <div className="space-y-2">
                      {customerHistory.slice(0, visibleHistory).map((event) => (
                        <div key={event.type + '-' + event.id} className="flex items-center justify-between rounded-2xl border border-border/50 bg-background/50 px-3 py-2">
                          <div>
                            <p className="text-xs font-semibold text-foreground">{event.type.charAt(0).toUpperCase() + event.type.slice(1)}</p>
                            <p className="text-[11px] text-muted-foreground">{event.date}</p>
                          </div>
                          <div className="text-right">
                            <p className="text-xs font-bold text-foreground">Rs. {event.amount?.toLocaleString?.() ?? '-'}</p>
                            <span className="text-[10px] font-medium text-muted-foreground">{event.id}</span>
                          </div>
                        </div>
                      ))}
                      {customerHistory.length > HISTORY_PAGE_SIZE && (
                        <div className="flex items-center justify-center gap-2 pt-1">
                          {visibleHistory < customerHistory.length && (
                            <button
                              type="button"
                              onClick={() => setVisibleHistory((prev) => prev + HISTORY_PAGE_SIZE)}
                              className="px-3 py-1.5 text-xs font-semibold rounded-lg border border-border bg-card hover:border-primary/40 hover:text-primary transition-all"
                            >
                              Show more ({Math.min(HISTORY_PAGE_SIZE, customerHistory.length - visibleHistory)} more)
                            </button>
                          )}
                          {visibleHistory > HISTORY_PAGE_SIZE && (
                            <button
                              type="button"
                              onClick={() => setVisibleHistory(HISTORY_PAGE_SIZE)}
                              className="px-3 py-1.5 text-xs font-semibold rounded-lg border border-border bg-card hover:border-primary/40 hover:text-primary transition-all"
                            >
                              Show less
                            </button>
                          )}
                        </div>
                      )}
                    </div>
                  )}
                </div>
                {selectedCustomer.creditBalance > 0 && (
                  <div className="rounded-2xl border border-orange-500/20 bg-orange-500/10 p-4">
                    <div className="flex items-center gap-2"><CreditCard className="w-4 h-4 text-orange-500 dark:text-orange-400" /><span className="text-sm font-semibold text-orange-500 dark:text-orange-400">Outstanding Balance</span></div>
                    <p className="mt-2 text-2xl font-black text-orange-500 dark:text-orange-400">Rs. {selectedCustomer.creditBalance.toLocaleString()}</p>
                  </div>
                )}
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      <AnimatePresence>
        {showAdd && (
          <motion.div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
            <motion.div className="glass-strong w-full max-w-md mx-4 rounded-[28px]" initial={{ opacity: 0, scale: 0.9 }} animate={{ opacity: 1, scale: 1 }} exit={{ opacity: 0, scale: 0.9 }}>
              <div className="flex items-center justify-between p-5 border-b border-border">
                <h3 className="font-bold text-sm">Add New Customer</h3>
                <button onClick={() => setShowAdd(false)}><X className="w-5 h-5 text-muted-foreground" /></button>
              </div>
              <div className="p-5 space-y-4">
                <div><label className="text-xs font-semibold text-muted-foreground block mb-1.5">Full Name</label><input value={newCustomer.name} onChange={(e) => setNewCustomer((prev) => ({ ...prev, name: e.target.value }))} placeholder="Customer name" className="w-full px-3 py-2 text-sm rounded-lg border border-border bg-background text-foreground focus:outline-none focus:ring-2 focus:ring-primary/50" /></div>
                <div><label className="text-xs font-semibold text-muted-foreground block mb-1.5">Phone No.</label><input value={newCustomer.phone} onChange={(e) => setNewCustomer((prev) => ({ ...prev, phone: e.target.value }))} placeholder="0300-0000000" className="w-full px-3 py-2 text-sm rounded-lg border border-border bg-background text-foreground focus:outline-none focus:ring-2 focus:ring-primary/50" /></div>
                <div><label className="text-xs font-semibold text-muted-foreground block mb-1.5">Company Name</label><input value={newCustomer.companyName} onChange={(e) => setNewCustomer((prev) => ({ ...prev, companyName: e.target.value }))} placeholder="Company name" className="w-full px-3 py-2 text-sm rounded-lg border border-border bg-background text-foreground focus:outline-none focus:ring-2 focus:ring-primary/50" /></div>
                <div><label className="text-xs font-semibold text-muted-foreground block mb-1.5">Address</label><input value={newCustomer.address} onChange={(e) => setNewCustomer((prev) => ({ ...prev, address: e.target.value }))} placeholder="Full address" className="w-full px-3 py-2 text-sm rounded-lg border border-border bg-background text-foreground focus:outline-none focus:ring-2 focus:ring-primary/50" /></div>
              </div>
              <div className="p-5 border-t border-border flex gap-3 justify-end">
                <button onClick={() => setShowAdd(false)} className="px-4 py-2 rounded-lg border border-border text-sm font-semibold hover:bg-muted transition-colors">Cancel</button>
                <button
                  onClick={async () => {
                    await api.post('/customers', newCustomer);
                    setShowAdd(false);
                    setNewCustomer({ name: '', phone: '', companyName: '', address: '' });
                    await loadCustomers();
                  }}
                  className="px-5 py-2 rounded-lg bg-primary text-primary-foreground text-sm font-bold shadow-lg shadow-primary/25"
                >Add Customer</button>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
