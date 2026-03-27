import { useEffect, useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { Plus, ShoppingBag, X, Check, Download } from 'lucide-react';
import { exportRecordsToPDF, exportToCSV } from '@/lib/export';
import { api, formatBackendDate, toNumber } from '@/lib/api';

type Purchase = {
  id: string;
  supplier: string;
  date: string;
  items: number;
  total: number;
  status: string;
};

type PurchaseStatus = 'PENDING' | 'COMPLETED' | 'CANCELLED';
const PURCHASE_STATUS_OPTIONS: PurchaseStatus[] = ['PENDING', 'COMPLETED', 'CANCELLED'];

type Supplier = { id: string; name: string };
type Product = { id: string; name: string };
const PURCHASES_PAGE_SIZE = 20;

export default function Purchases() {
  const [purchases, setPurchases] = useState<Purchase[]>([]);
  const [visiblePurchases, setVisiblePurchases] = useState(PURCHASES_PAGE_SIZE);
  const [suppliers, setSuppliers] = useState<Supplier[]>([]);
  const [products, setProducts] = useState<Product[]>([]);
  const [showNew, setShowNew] = useState(false);
  const [updatingPurchaseId, setUpdatingPurchaseId] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [supplierId, setSupplierId] = useState('');
  const [purchaseDate, setPurchaseDate] = useState(new Date().toISOString().slice(0, 10));
  const [purchaseStatus, setPurchaseStatus] = useState<PurchaseStatus>('COMPLETED');
  const [items, setItems] = useState([{ productId: '', quantity: 1, costPrice: 0 }]);

  const loadData = async () => {
    const [purchaseResponse, supplierResponse, productResponse] = await Promise.all([
      api.get('/purchases'),
      api.get('/suppliers'),
      api.get('/products'),
    ]);

    setPurchases(
      (purchaseResponse.data as any[]).map((purchase) => ({
        id: purchase.id,
        supplier: purchase.supplier?.name ?? '-',
        date: formatBackendDate(purchase.date),
        items: Array.isArray(purchase.items) ? purchase.items.length : 0,
        total: toNumber(purchase.totalAmount),
        status: purchase.status,
      })),
    );
    setVisiblePurchases(PURCHASES_PAGE_SIZE);

    setSuppliers((supplierResponse.data as any[]).map((supplier) => ({ id: supplier.id, name: supplier.name })));
    setProducts((productResponse.data as any[]).map((product) => ({ id: product.id, name: product.name })));

    if (!supplierId && Array.isArray(supplierResponse.data) && supplierResponse.data.length > 0) {
      setSupplierId((supplierResponse.data[0] as any).id);
    }
  };

  useEffect(() => {
    loadData().catch(() => undefined);
  }, []);

  const updatePurchaseStatus = async (purchaseId: string, status: PurchaseStatus) => {
    setActionError(null);
    setUpdatingPurchaseId(purchaseId);
    try {
      await api.patch(`/purchases/${purchaseId}/status`, { status });
      await loadData();
    } catch (error: any) {
      setActionError(error?.response?.data?.message ?? 'Failed to update purchase status');
    } finally {
      setUpdatingPurchaseId(null);
    }
  };

  const addItem = () => setItems((prev) => [...prev, { productId: '', quantity: 1, costPrice: 0 }]);
  const removeItem = (index: number) => setItems((prev) => prev.filter((_, itemIndex) => itemIndex !== index));

  return (
    <div className="space-y-5">
      <motion.div className="flex items-center justify-between" initial={{ opacity: 0, y: -10 }} animate={{ opacity: 1, y: 0 }}>
        <div>
          <h1 className="text-2xl font-bold text-foreground">Purchases</h1>
          <p className="text-sm text-muted-foreground mt-0.5">Manage stock procurement from suppliers</p>
        </div>
        <div className="flex items-center gap-2">
          <button
            onClick={() => exportRecordsToPDF('Purchase Register', purchases.map((purchase) => ({
              id: purchase.id,
              supplier: purchase.supplier,
              date: purchase.date,
              items: purchase.items,
              totalAmount: purchase.total,
              status: purchase.status,
            })), 'purchase_register')}
            className="flex items-center gap-2 px-4 py-2.5 rounded-lg border border-border bg-card text-sm font-semibold hover:border-primary/40 hover:text-primary transition-all"
          >
            <Download className="w-4 h-4" />
            Export PDF
          </button>
          <button
            onClick={() => exportToCSV('purchases', purchases.map((purchase) => ({
              ID: purchase.id,
              Supplier: purchase.supplier,
              Date: purchase.date,
              Items: purchase.items,
              'Total Amount (Rs.)': purchase.total,
              Status: purchase.status,
            })))}
            className="flex items-center gap-2 px-4 py-2.5 rounded-lg border border-border bg-card text-sm font-semibold hover:border-primary/40 hover:text-primary transition-all"
          >
            <Download className="w-4 h-4" />
            Export CSV
          </button>
          <button onClick={() => setShowNew(true)} className="flex items-center gap-2 px-4 py-2.5 rounded-lg bg-primary text-primary-foreground text-sm font-semibold shadow-lg shadow-primary/25 hover:brightness-110 transition-all">
            <Plus className="w-4 h-4" />New Purchase
          </button>
        </div>
      </motion.div>

      <motion.div className="rounded-xl border border-border bg-card overflow-hidden" initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }}>
        {actionError && (
          <div className="px-4 py-3 text-sm text-red-600 bg-red-500/10 border-b border-red-500/20">{actionError}</div>
        )}
        <table className="w-full text-sm">
          <thead>
            <tr className="border-b border-border bg-muted/30">
              {['Purchase ID', 'Supplier', 'Date', 'Items', 'Total Amount', 'Status'].map((header) => (
                <th key={header} className="text-left px-4 py-3 text-xs font-semibold text-muted-foreground uppercase tracking-wider">{header}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {purchases.slice(0, visiblePurchases).map((purchase) => (
              <tr key={purchase.id} className="border-b border-border/50 hover:bg-muted/20 transition-colors">
                <td className="px-4 py-3 font-mono text-xs text-primary font-semibold">{purchase.id}</td>
                <td className="px-4 py-3 font-medium text-foreground">{purchase.supplier}</td>
                <td className="px-4 py-3 text-muted-foreground">{purchase.date}</td>
                <td className="px-4 py-3 text-foreground">{purchase.items} items</td>
                <td className="px-4 py-3 font-bold text-foreground">Rs. {purchase.total.toLocaleString()}</td>
                <td className="px-4 py-3">
                  <div className="flex items-center gap-2">
                    <select
                      value={purchase.status}
                      disabled={updatingPurchaseId === purchase.id}
                      onChange={(event) => updatePurchaseStatus(purchase.id, event.target.value as PurchaseStatus)}
                      className="px-2 py-1 text-xs rounded-md border border-border bg-background text-foreground disabled:opacity-60"
                    >
                      {PURCHASE_STATUS_OPTIONS.map((status) => (
                        <option key={status} value={status}>
                          {status}
                        </option>
                      ))}
                    </select>
                    {updatingPurchaseId === purchase.id && <span className="text-xs text-muted-foreground">Updating...</span>}
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
        {purchases.length > PURCHASES_PAGE_SIZE && (
          <div className="px-4 py-3 border-t border-border bg-muted/10 flex items-center justify-center gap-2">
            {visiblePurchases < purchases.length && (
              <button
                type="button"
                onClick={() => setVisiblePurchases((prev) => prev + PURCHASES_PAGE_SIZE)}
                className="px-3 py-1.5 text-xs font-semibold rounded-lg border border-border bg-card hover:border-primary/40 hover:text-primary transition-all"
              >
                Show more ({Math.min(PURCHASES_PAGE_SIZE, purchases.length - visiblePurchases)} more)
              </button>
            )}
            {visiblePurchases > PURCHASES_PAGE_SIZE && (
              <button
                type="button"
                onClick={() => setVisiblePurchases(PURCHASES_PAGE_SIZE)}
                className="px-3 py-1.5 text-xs font-semibold rounded-lg border border-border bg-card hover:border-primary/40 hover:text-primary transition-all"
              >
                Show less
              </button>
            )}
          </div>
        )}
      </motion.div>

      <AnimatePresence>
        {showNew && (
          <motion.div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
            <motion.div className="bg-card border border-border rounded-2xl shadow-2xl w-full max-w-2xl mx-4 max-h-[90vh] overflow-y-auto" initial={{ opacity: 0, scale: 0.9, y: 20 }} animate={{ opacity: 1, scale: 1, y: 0 }} exit={{ opacity: 0, scale: 0.9 }}>
              <div className="flex items-center justify-between p-5 border-b border-border">
                <div className="flex items-center gap-2"><ShoppingBag className="w-5 h-5 text-primary" /><h3 className="font-bold">New Purchase Order</h3></div>
                <button onClick={() => setShowNew(false)}><X className="w-5 h-5 text-muted-foreground" /></button>
              </div>
              <div className="p-5 space-y-4">
                <div className="grid grid-cols-2 gap-4">
                  <div>
                    <label className="text-xs font-semibold text-muted-foreground block mb-1.5">Supplier</label>
                    <select value={supplierId} onChange={(e) => setSupplierId(e.target.value)} className="w-full px-3 py-2 text-sm rounded-lg border border-border bg-background text-foreground">
                      {suppliers.map((supplier) => <option key={supplier.id} value={supplier.id}>{supplier.name}</option>)}
                    </select>
                  </div>
                  <div>
                    <label className="text-xs font-semibold text-muted-foreground block mb-1.5">Purchase Date</label>
                    <input type="date" value={purchaseDate} onChange={(e) => setPurchaseDate(e.target.value)} className="w-full px-3 py-2 text-sm rounded-lg border border-border bg-background text-foreground" />
                  </div>
                </div>
                <div>
                  <label className="text-xs font-semibold text-muted-foreground block mb-1.5">Status</label>
                  <select
                    value={purchaseStatus}
                    onChange={(event) => setPurchaseStatus(event.target.value as PurchaseStatus)}
                    className="w-full px-3 py-2 text-sm rounded-lg border border-border bg-background text-foreground"
                  >
                    {PURCHASE_STATUS_OPTIONS.map((status) => (
                      <option key={status} value={status}>
                        {status}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <div className="flex items-center justify-between mb-3">
                    <h4 className="text-sm font-semibold text-foreground">Purchase Items</h4>
                    <button onClick={addItem} className="text-xs text-primary font-semibold">Add Item</button>
                  </div>
                  <div className="grid grid-cols-12 gap-2 mb-2 px-3 py-2 border border-border/50 bg-muted/20 rounded-lg">
                    <div className="col-span-6 text-xs font-semibold text-muted-foreground">Product</div>
                    <div className="col-span-2 text-xs font-semibold text-muted-foreground">Quantity</div>
                    <div className="col-span-3 text-xs font-semibold text-muted-foreground">Cost Price (Rs.)</div>
                  </div>
                  <div className="space-y-2">
                    {items.map((item, index) => (
                      <div key={index} className="flex gap-2 items-start">
                        <select value={item.productId} onChange={(e) => setItems((prev) => prev.map((row, rowIndex) => rowIndex === index ? { ...row, productId: e.target.value } : row))} className="flex-1 px-3 py-2 text-sm rounded-lg border border-border bg-background text-foreground">
                          <option value="">Select product...</option>
                          {products.map((product) => <option key={product.id} value={product.id}>{product.name}</option>)}
                        </select>
                        <input type="number" value={item.quantity === 0 ? '' : item.quantity} onChange={(e) => setItems((prev) => prev.map((row, rowIndex) => rowIndex === index ? { ...row, quantity: Number(e.target.value) || 0 } : row))} className="w-20 px-3 py-2 text-sm rounded-lg border border-border bg-background text-foreground" />
                        <input type="number" value={item.costPrice === 0 ? '' : item.costPrice} onChange={(e) => setItems((prev) => prev.map((row, rowIndex) => rowIndex === index ? { ...row, costPrice: Number(e.target.value) || 0 } : row))} className="w-28 px-3 py-2 text-sm rounded-lg border border-border bg-background text-foreground" />
                        {items.length > 1 && <button onClick={() => removeItem(index)} className="p-2 text-muted-foreground hover:text-destructive">×</button>}
                      </div>
                    ))}
                  </div>
                </div>
              </div>
              <div className="p-5 border-t border-border flex gap-3 justify-end">
                <button onClick={() => setShowNew(false)} className="px-4 py-2 rounded-lg border border-border text-sm font-semibold hover:bg-muted transition-colors">Cancel</button>
                <button
                  onClick={async () => {
                    await api.post('/purchases', {
                      supplierId,
                      date: purchaseDate,
                      status: purchaseStatus,
                      items: items.filter((item) => item.productId && item.quantity > 0 && item.costPrice > 0),
                    });
                    setShowNew(false);
                    setItems([{ productId: '', quantity: 1, costPrice: 0 }]);
                    setPurchaseStatus('COMPLETED');
                    await loadData();
                  }}
                  className="px-5 py-2 rounded-lg bg-primary text-primary-foreground text-sm font-bold shadow-lg shadow-primary/25 flex items-center gap-2"
                >
                  <Check className="w-4 h-4" />Save Purchase
                </button>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
