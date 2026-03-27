import { useEffect, useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { Plus, X, Download } from 'lucide-react';
import { exportRecordsToPDF, exportToCSV } from '@/lib/export';
import { api, formatBackendDate, toNumber } from '@/lib/api';

type Delivery = {
  id: string;
  customerId: string;
  customer: string;
  productId: string;
  product: string;
  quantity: number;
  address: string;
  charge: number;
  status: string;
  date: string;
};

type BasicOption = { id: string; name: string };

export default function Deliveries() {
  const [deliveries, setDeliveries] = useState<Delivery[]>([]);
  const [customers, setCustomers] = useState<BasicOption[]>([]);
  const [products, setProducts] = useState<BasicOption[]>([]);
  const [visibleDeliveries, setVisibleDeliveries] = useState(20);
  const [showNew, setShowNew] = useState(false);
  const [form, setForm] = useState({ customerId: '', productId: '', quantity: 1, address: '', deliveryCharge: 0 });

  const loadData = async () => {
    const [deliveriesResponse, customersResponse, productsResponse] = await Promise.all([
      api.get('/deliveries'),
      api.get('/customers'),
      api.get('/products'),
    ]);

    setDeliveries(
      (deliveriesResponse.data as any[]).map((delivery) => ({
        id: delivery.id,
        customerId: delivery.customerId,
        customer: delivery.customer?.name ?? '-',
        productId: delivery.productId,
        product: delivery.product?.name ?? '-',
        quantity: toNumber(delivery.quantity),
        address: delivery.address,
        charge: toNumber(delivery.deliveryCharge),
        status: delivery.status,
        date: formatBackendDate(delivery.date),
      })),
    );

    const customerList = (customersResponse.data as any[]).map((customer) => ({ id: customer.id, name: customer.name }));
    const productList = (productsResponse.data as any[]).map((product) => ({ id: product.id, name: product.name }));

    setCustomers(customerList);
    setProducts(productList);
    setVisibleDeliveries(20);

    if (!form.customerId && customerList.length > 0) {
      setForm((prev) => ({ ...prev, customerId: customerList[0].id }));
    }

    if (!form.productId && productList.length > 0) {
      setForm((prev) => ({ ...prev, productId: productList[0].id }));
    }
  };

  useEffect(() => {
    loadData().catch(() => undefined);
  }, []);

  return (
    <div className="space-y-5">
      <motion.div className="flex items-center justify-between" initial={{ opacity: 0, y: -10 }} animate={{ opacity: 1, y: 0 }}>
        <div>
          <h1 className="text-2xl font-bold text-foreground">Delivery Orders</h1>
          <p className="text-sm text-muted-foreground mt-0.5">Track material deliveries to customers</p>
        </div>
        <div className="flex items-center gap-2">
          <button
            onClick={() => exportRecordsToPDF('Delivery Register', deliveries.map((delivery) => ({
              id: delivery.id,
              customer: delivery.customer,
              product: delivery.product,
              quantity: delivery.quantity,
              address: delivery.address,
              charge: delivery.charge,
              status: delivery.status,
              date: delivery.date,
            })), 'delivery_register')}
            className="flex items-center gap-2 px-4 py-2.5 rounded-lg border border-border bg-card text-sm font-semibold hover:border-primary/40 hover:text-primary transition-all"
          >
            <Download className="w-4 h-4" />
            Export PDF
          </button>
          <button
            onClick={() => exportToCSV('deliveries', deliveries.map((delivery) => ({
              ID: delivery.id,
              Customer: delivery.customer,
              Product: delivery.product,
              Quantity: delivery.quantity,
              Address: delivery.address,
              Charge: delivery.charge,
              Status: delivery.status,
              Date: delivery.date,
            })))}
            className="flex items-center gap-2 px-4 py-2.5 rounded-lg border border-border bg-card text-sm font-semibold hover:border-primary/40 hover:text-primary transition-all"
          >
            <Download className="w-4 h-4" />
            Export CSV
          </button>
          <button onClick={() => setShowNew(true)} className="flex items-center gap-2 px-4 py-2.5 rounded-lg bg-primary text-primary-foreground text-sm font-semibold shadow-lg shadow-primary/25 hover:brightness-110 transition-all">
            <Plus className="w-4 h-4" />New Delivery
          </button>
        </div>
      </motion.div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-3">
        {deliveries.slice(0, visibleDeliveries).map((delivery) => (
          <div key={delivery.id} className="rounded-xl border border-border bg-card p-4">
            <div className="flex items-center justify-between">
              <div>
                <p className="font-mono text-xs text-primary font-semibold">{delivery.id}</p>
                <h3 className="font-semibold text-sm text-foreground mt-1">{delivery.customer}</h3>
                <p className="text-xs text-muted-foreground mt-0.5">{delivery.product} × {delivery.quantity}</p>
              </div>
              <span className="text-[10px] font-semibold px-2 py-0.5 rounded-full border">{delivery.status}</span>
            </div>
            <p className="text-xs text-muted-foreground mt-2">{delivery.address}</p>
            <div className="flex items-center justify-between mt-3">
              <span className="text-xs text-muted-foreground">{delivery.date}</span>
              <span className="text-xs font-semibold text-foreground">Charge: Rs. {delivery.charge.toLocaleString()}</span>
            </div>
            <div className="mt-3 flex gap-2">
              {['PENDING', 'PREPARING', 'OUT_FOR_DELIVERY', 'DELIVERED', 'CANCELLED'].map((status) => (
                <button
                  key={status}
                  onClick={async () => {
                    await api.patch(`/deliveries/${delivery.id}/status`, { status });
                    await loadData();
                  }}
                  className={`text-[10px] px-2 py-1 rounded border ${delivery.status === status ? 'bg-primary text-primary-foreground border-primary' : 'border-border text-muted-foreground'}`}
                >
                  {status}
                </button>
              ))}
            </div>
          </div>
        ))}
      </div>
      {deliveries.length > 20 && (
        <div className="flex justify-center gap-2 pt-4">
          {visibleDeliveries < deliveries.length && (
            <button onClick={() => setVisibleDeliveries((p) => p + 20)} className="px-4 py-2 rounded-lg bg-muted text-sm font-semibold hover:bg-muted/80 transition-colors">
              Show more
            </button>
          )}
          {visibleDeliveries > 20 && (
            <button onClick={() => setVisibleDeliveries(20)} className="px-4 py-2 rounded-lg bg-muted text-sm font-semibold hover:bg-muted/80 transition-colors">
              Show less
            </button>
          )}
        </div>
      )}

      <AnimatePresence>
        {showNew && (
          <motion.div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
            <motion.div className="bg-card border border-border rounded-2xl shadow-2xl w-full max-w-md mx-4" initial={{ opacity: 0, scale: 0.9 }} animate={{ opacity: 1, scale: 1 }} exit={{ opacity: 0, scale: 0.9 }}>
              <div className="flex items-center justify-between p-5 border-b border-border">
                <h3 className="font-bold text-sm">New Delivery Order</h3>
                <button onClick={() => setShowNew(false)}><X className="w-5 h-5 text-muted-foreground" /></button>
              </div>
              <div className="p-5 space-y-3">
                <select value={form.customerId} onChange={(e) => setForm((prev) => ({ ...prev, customerId: e.target.value }))} className="w-full px-3 py-2 text-sm rounded-lg border border-border bg-background text-foreground">
                  {customers.map((customer) => <option key={customer.id} value={customer.id}>{customer.name}</option>)}
                </select>
                <select value={form.productId} onChange={(e) => setForm((prev) => ({ ...prev, productId: e.target.value }))} className="w-full px-3 py-2 text-sm rounded-lg border border-border bg-background text-foreground">
                  {products.map((product) => <option key={product.id} value={product.id}>{product.name}</option>)}
                </select>
                <input type="number" value={form.quantity === 0 ? '' : form.quantity} onChange={(e) => setForm((prev) => ({ ...prev, quantity: Number(e.target.value) || 0 }))} placeholder="Quantity" className="w-full px-3 py-2 text-sm rounded-lg border border-border bg-background text-foreground" />
                <input value={form.address} onChange={(e) => setForm((prev) => ({ ...prev, address: e.target.value }))} placeholder="Delivery address" className="w-full px-3 py-2 text-sm rounded-lg border border-border bg-background text-foreground" />
                <input type="number" value={form.deliveryCharge === 0 ? '' : form.deliveryCharge} onChange={(e) => setForm((prev) => ({ ...prev, deliveryCharge: Number(e.target.value) || 0 }))} placeholder="Delivery charge" className="w-full px-3 py-2 text-sm rounded-lg border border-border bg-background text-foreground" />
              </div>
              <div className="p-5 border-t border-border flex gap-3 justify-end">
                <button onClick={() => setShowNew(false)} className="px-4 py-2 rounded-lg border border-border text-sm font-semibold hover:bg-muted transition-colors">Cancel</button>
                <button
                  onClick={async () => {
                    await api.post('/deliveries', form);
                    setShowNew(false);
                    setForm((prev) => ({ ...prev, quantity: 1, address: '', deliveryCharge: 0 }));
                    await loadData();
                  }}
                  className="px-5 py-2 rounded-lg bg-primary text-primary-foreground text-sm font-bold"
                >Create Delivery</button>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
