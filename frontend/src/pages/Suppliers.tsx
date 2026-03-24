import { useEffect, useState } from 'react';
import { motion } from 'framer-motion';
import { Plus, Search, Download } from 'lucide-react';
import { exportRecordsToPDF, exportToCSV } from '@/lib/export';
import { api, toNumber } from '@/lib/api';

type Supplier = {
  id: string;
  name: string;
  phone: string;
  address: string;
  productsSupplied: string;
  outstanding: number;
  totalOrders: number;
};

export default function Suppliers() {
  const [suppliers, setSuppliers] = useState<Supplier[]>([]);
  const [visibleSuppliers, setVisibleSuppliers] = useState(20);
  const [search, setSearch] = useState('');
  const [showAdd, setShowAdd] = useState(false);
  const [form, setForm] = useState({ name: '', phone: '', address: '', productsSupplied: '', notes: '' });

  const loadSuppliers = async () => {
    const { data } = await api.get('/suppliers');
    setSuppliers(
      (data as any[]).map((supplier) => ({
        id: supplier.id,
        name: supplier.name,
        phone: supplier.phone ?? '',
        address: supplier.address ?? '',
        productsSupplied: supplier.productsSupplied ?? '',
        outstanding: toNumber(supplier.outstanding),
        totalOrders: supplier.totalOrders ?? 0,
      })),
    );
    setVisibleSuppliers(20);
  };

  useEffect(() => {
    loadSuppliers().catch(() => undefined);
  }, []);

  const filtered = suppliers.filter((supplier) => {
    const query = search.toLowerCase();
    return (
      supplier.name.toLowerCase().includes(query) ||
      supplier.productsSupplied.toLowerCase().includes(query)
    );
  });

  return (
    <div className="space-y-5">
      <motion.div className="flex items-center justify-between" initial={{ opacity: 0, y: -10 }} animate={{ opacity: 1, y: 0 }}>
        <div>
          <h1 className="text-2xl font-bold text-foreground">Suppliers</h1>
          <p className="text-sm text-muted-foreground mt-0.5">{suppliers.length} active suppliers</p>
        </div>
        <div className="flex items-center gap-2">
          <button
            onClick={() => exportRecordsToPDF('Supplier Directory', suppliers.map((supplier) => ({
              id: supplier.id,
              name: supplier.name,
              phone: supplier.phone,
              address: supplier.address,
              products: supplier.productsSupplied,
              outstanding: supplier.outstanding,
              totalOrders: supplier.totalOrders,
            })), 'supplier_directory')}
            className="flex items-center gap-2 px-4 py-2.5 rounded-lg border border-border bg-card text-sm font-semibold hover:border-primary/40 hover:text-primary transition-all"
          >
            <Download className="w-4 h-4" />
            Export PDF
          </button>
          <button
            onClick={() => exportToCSV('suppliers', suppliers.map((supplier) => ({
              ID: supplier.id,
              Name: supplier.name,
              Phone: supplier.phone,
              Address: supplier.address,
              Products: supplier.productsSupplied,
              Outstanding: supplier.outstanding,
              'Total Orders': supplier.totalOrders,
            })))}
            className="flex items-center gap-2 px-4 py-2.5 rounded-lg border border-border bg-card text-sm font-semibold hover:border-primary/40 hover:text-primary transition-all"
          >
            <Download className="w-4 h-4" />
            Export CSV
          </button>
          <button onClick={() => setShowAdd(true)} className="flex items-center gap-2 px-4 py-2.5 rounded-lg bg-primary text-primary-foreground text-sm font-semibold shadow-lg shadow-primary/25 hover:brightness-110 transition-all">
            <Plus className="w-4 h-4" />Add Supplier
          </button>
        </div>
      </motion.div>

      <div className="relative max-w-xs">
        <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
        <input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search suppliers..." className="w-full pl-9 pr-4 py-2 text-sm rounded-lg border border-border bg-card text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-2 focus:ring-primary/50" />
      </div>

      <motion.div className="rounded-xl border border-border bg-card overflow-hidden" initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }}>
        <table className="w-full text-sm">
          <thead>
            <tr className="border-b border-border bg-muted/30">
              {['Name', 'Phone', 'Products', 'Outstanding', 'Orders'].map((header) => (
                <th key={header} className="text-left px-4 py-3 text-xs font-semibold text-muted-foreground uppercase tracking-wider">{header}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {filtered.slice(0, visibleSuppliers).map((supplier) => (
              <tr key={supplier.id} className="border-b border-border/50 hover:bg-muted/20 transition-colors">
                <td className="px-4 py-3 font-medium text-foreground">{supplier.name}</td>
                <td className="px-4 py-3 text-muted-foreground">{supplier.phone || '-'}</td>
                <td className="px-4 py-3 text-muted-foreground">{supplier.productsSupplied || '-'}</td>
                <td className="px-4 py-3 text-foreground">Rs. {supplier.outstanding.toLocaleString()}</td>
                <td className="px-4 py-3 font-semibold text-foreground">{supplier.totalOrders}</td>
              </tr>
            ))}
          </tbody>
        </table>
        {filtered.length > 20 && (
          <div className="px-4 py-3 border-t border-border bg-muted/10 flex items-center justify-center gap-2">
            {visibleSuppliers < filtered.length && (
              <button
                type="button"
                onClick={() => setVisibleSuppliers((prev) => prev + 20)}
                className="px-3 py-1.5 text-xs font-semibold rounded-lg border border-border bg-card hover:border-primary/40 hover:text-primary transition-all"
              >
                Show more ({Math.min(20, filtered.length - visibleSuppliers)} more)
              </button>
            )}
            {visibleSuppliers > 20 && (
              <button
                type="button"
                onClick={() => setVisibleSuppliers(20)}
                className="px-3 py-1.5 text-xs font-semibold rounded-lg border border-border bg-card hover:border-primary/40 hover:text-primary transition-all"
              >
                Show less
              </button>
            )}
          </div>
        )}
      </motion.div>

      {showAdd && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm">
          <div className="bg-card border border-border rounded-2xl shadow-2xl w-full max-w-md mx-4">
            <div className="p-5 border-b border-border">
              <h3 className="font-bold text-sm">Add Supplier</h3>
            </div>
            <div className="p-5 space-y-3">
              <input value={form.name} onChange={(e) => setForm((prev) => ({ ...prev, name: e.target.value }))} placeholder="Supplier Name" className="w-full px-3 py-2 text-sm rounded-lg border border-border bg-background" />
              <input value={form.phone} onChange={(e) => setForm((prev) => ({ ...prev, phone: e.target.value }))} placeholder="Phone Number" className="w-full px-3 py-2 text-sm rounded-lg border border-border bg-background" />
              <input value={form.address} onChange={(e) => setForm((prev) => ({ ...prev, address: e.target.value }))} placeholder="Address" className="w-full px-3 py-2 text-sm rounded-lg border border-border bg-background" />
              <input value={form.productsSupplied} onChange={(e) => setForm((prev) => ({ ...prev, productsSupplied: e.target.value }))} placeholder="Products Supplied" className="w-full px-3 py-2 text-sm rounded-lg border border-border bg-background" />
              <input value={form.notes} onChange={(e) => setForm((prev) => ({ ...prev, notes: e.target.value }))} placeholder="Notes" className="w-full px-3 py-2 text-sm rounded-lg border border-border bg-background" />
            </div>
            <div className="p-5 border-t border-border flex gap-3 justify-end">
              <button onClick={() => setShowAdd(false)} className="px-4 py-2 rounded-lg border border-border text-sm font-semibold hover:bg-muted transition-colors">Cancel</button>
              <button
                onClick={async () => {
                  await api.post('/suppliers', form);
                  setShowAdd(false);
                  setForm({ name: '', phone: '', address: '', productsSupplied: '', notes: '' });
                  await loadSuppliers();
                }}
                className="px-5 py-2 rounded-lg bg-primary text-primary-foreground text-sm font-bold"
              >Add Supplier</button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
