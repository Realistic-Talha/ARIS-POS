import { useEffect, useMemo, useState } from 'react';
import { motion } from 'framer-motion';
import { RotateCcw, Save, RefreshCw } from 'lucide-react';
import { api, formatBackendDate, toNumber } from '@/lib/api';

type ReturnType = 'SALE_RETURN' | 'PURCHASE_RETURN';

type TransactionItem = {
  productId: string;
  productName: string;
  unit: string;
  quantity: number;
  price: number;
};

type SaleOption = {
  id: string;
  customer: string;
  date: string;
  status: string;
  items: TransactionItem[];
};

type PurchaseOption = {
  id: string;
  supplier: string;
  date: string;
  status: string;
  items: TransactionItem[];
};

type ReturnRecord = {
  id: string;
  type: ReturnType;
  date: string;
  reference: string;
  totalAmount: number;
  refundAmount: number;
  notes: string;
};

type DraftItem = {
  productId: string;
  productName: string;
  unit: string;
  maxQty: number;
  quantity: number;
  unitPrice: number;
};

const RETURNS_PAGE_SIZE = 20;

export default function Returns() {
  const [type, setType] = useState<ReturnType>('SALE_RETURN');
  const [referenceId, setReferenceId] = useState('');
  const [draftItems, setDraftItems] = useState<DraftItem[]>([]);
  const [refundAmount, setRefundAmount] = useState('');
  const [notes, setNotes] = useState('');
  const [sales, setSales] = useState<SaleOption[]>([]);
  const [purchases, setPurchases] = useState<PurchaseOption[]>([]);
  const [returns, setReturns] = useState<ReturnRecord[]>([]);
  const [visibleReturns, setVisibleReturns] = useState(RETURNS_PAGE_SIZE);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  const loadData = async () => {
    const [salesResponse, purchasesResponse, returnsResponse] = await Promise.all([
      api.get('/sales'),
      api.get('/purchases'),
      api.get('/returns'),
    ]);

    setSales(
      (salesResponse.data as any[])
        .filter((sale) => sale.status === 'COMPLETED')
        .map((sale) => ({
          id: sale.id,
          customer: sale.customer?.name ?? 'Walk-in Customer',
          date: formatBackendDate(sale.date),
          status: sale.status,
          items: (sale.items ?? []).map((item: any) => ({
            productId: item.productId,
            productName: item.product?.name ?? item.productId,
            unit: item.product?.unitType ?? 'PIECE',
            quantity: toNumber(item.quantity),
            price: toNumber(item.price),
          })),
        })),
    );

    setPurchases(
      (purchasesResponse.data as any[])
        .filter((purchase) => purchase.status === 'COMPLETED')
        .map((purchase) => ({
          id: purchase.id,
          supplier: purchase.supplier?.name ?? '-',
          date: formatBackendDate(purchase.date),
          status: purchase.status,
          items: (purchase.items ?? []).map((item: any) => ({
            productId: item.productId,
            productName: item.product?.name ?? item.productId,
            unit: item.product?.unitType ?? 'PIECE',
            quantity: toNumber(item.quantity),
            price: toNumber(item.costPrice),
          })),
        })),
    );

    setReturns(
      (returnsResponse.data as any[]).map((row) => ({
        id: row.id,
        type: row.type,
        date: formatBackendDate(row.date),
        reference: row.type === 'SALE_RETURN' ? row.saleId ?? '-' : row.purchaseId ?? '-',
        totalAmount: toNumber(row.totalAmount),
        refundAmount: toNumber(row.refundAmount),
        notes: row.notes ?? '',
      })),
    );
    setVisibleReturns(RETURNS_PAGE_SIZE);
  };

  useEffect(() => {
    loadData().catch(() => {
      setError('Unable to load returns data.');
    });
  }, []);

  const referenceOptions = type === 'SALE_RETURN' ? sales : purchases;

  const selectedReference = useMemo(() => {
    if (!referenceId) return null;
    return referenceOptions.find((item) => item.id === referenceId) ?? null;
  }, [referenceId, referenceOptions]);

  const calculatedTotal = useMemo(
    () => draftItems.reduce((sum, item) => sum + item.quantity * item.unitPrice, 0),
    [draftItems],
  );

  const setReference = (id: string) => {
    setReferenceId(id);
    setError('');

    const source = referenceOptions.find((row) => row.id === id);
    if (!source) {
      setDraftItems([]);
      return;
    }

    setDraftItems(
      source.items.map((item) => ({
        productId: item.productId,
        productName: item.productName,
        unit: item.unit,
        maxQty: item.quantity,
        quantity: 0,
        unitPrice: item.price,
      })),
    );
  };

  const submitReturn = async () => {
    if (!selectedReference) {
      setError('Select a sale or purchase reference first.');
      return;
    }

    const payloadItems = draftItems
      .filter((item) => item.quantity > 0)
      .map((item) => ({
        productId: item.productId,
        quantity: item.quantity,
        unitPrice: item.unitPrice,
      }));

    if (!payloadItems.length) {
      setError('Enter return quantity for at least one item.');
      return;
    }

    setSubmitting(true);
    setError('');
    try {
      await api.post('/returns', {
        type,
        saleId: type === 'SALE_RETURN' ? selectedReference.id : undefined,
        purchaseId: type === 'PURCHASE_RETURN' ? selectedReference.id : undefined,
        items: payloadItems,
        refundAmount: refundAmount.trim() ? Number(refundAmount) : undefined,
        notes: notes.trim() || undefined,
      });

      setReferenceId('');
      setDraftItems([]);
      setRefundAmount('');
      setNotes('');
      await loadData();
    } catch (err: any) {
      setError(err?.response?.data?.message ?? 'Failed to save return.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="space-y-5">
      <motion.div className="flex items-center justify-between" initial={{ opacity: 0, y: -10 }} animate={{ opacity: 1, y: 0 }}>
        <div>
          <h1 className="text-2xl font-bold text-foreground">Returns & Refunds</h1>
          <p className="text-sm text-muted-foreground mt-0.5">Record customer returns and supplier returns with stock and refund impact</p>
        </div>
        <button
          onClick={() => loadData().catch(() => setError('Failed to refresh returns data.'))}
          className="flex items-center gap-2 px-4 py-2.5 rounded-lg border border-border bg-card text-sm font-semibold hover:border-primary/40 hover:text-primary transition-all"
        >
          <RefreshCw className="w-4 h-4" />
          Refresh
        </button>
      </motion.div>

      <motion.div className="rounded-xl border border-border bg-card p-4 space-y-4" initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }}>
        <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
          <div>
            <label className="text-xs font-semibold text-muted-foreground block mb-1.5">Return Type</label>
            <select
              value={type}
              onChange={(event) => {
                setType(event.target.value as ReturnType);
                setReferenceId('');
                setDraftItems([]);
                setError('');
              }}
              className="w-full px-3 py-2 text-sm rounded-lg border border-border bg-background text-foreground"
            >
              <option value="SALE_RETURN">Sale Return</option>
              <option value="PURCHASE_RETURN">Purchase Return</option>
            </select>
          </div>

          <div className="md:col-span-2">
            <label className="text-xs font-semibold text-muted-foreground block mb-1.5">
              {type === 'SALE_RETURN' ? 'Completed Sale' : 'Completed Purchase'}
            </label>
            <select
              value={referenceId}
              onChange={(event) => setReference(event.target.value)}
              className="w-full px-3 py-2 text-sm rounded-lg border border-border bg-background text-foreground"
            >
              <option value="">Select reference...</option>
              {referenceOptions.map((row) => (
                <option key={row.id} value={row.id}>
                  {row.id} - {'customer' in row ? row.customer : row.supplier} - {row.date}
                </option>
              ))}
            </select>
          </div>
        </div>

        {!!draftItems.length && (
          <div className="space-y-2">
            <h3 className="text-sm font-semibold text-foreground">Return Items</h3>
            {draftItems.map((item) => (
              <div key={item.productId} className="grid grid-cols-1 md:grid-cols-5 gap-2 items-center rounded-lg border border-border/60 p-2.5">
                <div className="md:col-span-2">
                  <p className="text-sm font-medium text-foreground">{item.productName}</p>
                  <p className="text-xs text-muted-foreground">Max: {item.maxQty} {item.unit}</p>
                </div>
                <input
                  type="number"
                  min={0}
                  max={item.maxQty}
                  value={item.quantity === 0 ? '' : item.quantity}
                  onChange={(event) => {
                    const quantity = Number(event.target.value) || 0;
                    setDraftItems((prev) =>
                      prev.map((row) =>
                        row.productId === item.productId
                          ? { ...row, quantity: Math.min(row.maxQty, Math.max(0, quantity)) }
                          : row,
                      ),
                    );
                  }}
                  className="px-3 py-2 text-sm rounded-lg border border-border bg-background text-foreground"
                  placeholder="Qty"
                />
                <input
                  type="number"
                  min={0}
                  value={item.unitPrice === 0 ? '' : item.unitPrice}
                  onChange={(event) => {
                    const unitPrice = Number(event.target.value) || 0;
                    setDraftItems((prev) =>
                      prev.map((row) =>
                        row.productId === item.productId
                          ? { ...row, unitPrice: Math.max(0, unitPrice) }
                          : row,
                      ),
                    );
                  }}
                  className="px-3 py-2 text-sm rounded-lg border border-border bg-background text-foreground"
                  placeholder="Unit price"
                />
                <div className="text-sm font-semibold text-foreground text-right">
                  Rs. {(item.quantity * item.unitPrice).toLocaleString()}
                </div>
              </div>
            ))}

            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              <div>
                <label className="text-xs font-semibold text-muted-foreground block mb-1.5">Refund Amount (optional override)</label>
                <input
                  type="number"
                  min={0}
                  value={refundAmount}
                  onChange={(event) => setRefundAmount(event.target.value)}
                  className="w-full px-3 py-2 text-sm rounded-lg border border-border bg-background text-foreground"
                  placeholder={`Default ${calculatedTotal.toFixed(2)}`}
                />
              </div>
              <div>
                <label className="text-xs font-semibold text-muted-foreground block mb-1.5">Notes</label>
                <input
                  type="text"
                  value={notes}
                  onChange={(event) => setNotes(event.target.value)}
                  className="w-full px-3 py-2 text-sm rounded-lg border border-border bg-background text-foreground"
                  placeholder="Reason or remarks"
                />
              </div>
            </div>

            <div className="flex items-center justify-between pt-1">
              <span className="text-sm text-muted-foreground">Calculated total: <strong className="text-foreground">Rs. {calculatedTotal.toLocaleString()}</strong></span>
              <button
                onClick={submitReturn}
                disabled={submitting}
                className="px-4 py-2 rounded-lg bg-primary text-primary-foreground text-sm font-semibold shadow-lg shadow-primary/25 flex items-center gap-2 disabled:opacity-70"
              >
                <Save className="w-4 h-4" />
                {submitting ? 'Saving...' : 'Save Return'}
              </button>
            </div>
          </div>
        )}

        {error && <div className="rounded-lg border border-red-500/30 bg-red-500/10 px-3 py-2 text-sm text-red-600">{error}</div>}
      </motion.div>

      <motion.div className="rounded-xl border border-border bg-card overflow-hidden" initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }}>
        <div className="px-4 py-3 border-b border-border bg-muted/30 flex items-center gap-2 text-sm font-semibold text-foreground">
          <RotateCcw className="w-4 h-4 text-primary" />
          Recent Returns
        </div>
        <table className="w-full text-sm">
          <thead>
            <tr className="border-b border-border bg-muted/20">
              {['Return ID', 'Type', 'Reference', 'Date', 'Total', 'Refund', 'Notes'].map((header) => (
                <th key={header} className="text-left px-4 py-3 text-xs font-semibold text-muted-foreground uppercase tracking-wider">{header}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {returns.slice(0, visibleReturns).map((row) => (
              <tr key={row.id} className="border-b border-border/50 hover:bg-muted/20 transition-colors">
                <td className="px-4 py-3 font-mono text-xs text-primary font-semibold">{row.id}</td>
                <td className="px-4 py-3">{row.type === 'SALE_RETURN' ? 'Sale Return' : 'Purchase Return'}</td>
                <td className="px-4 py-3 font-mono text-xs">{row.reference}</td>
                <td className="px-4 py-3 text-muted-foreground">{row.date}</td>
                <td className="px-4 py-3 font-semibold">Rs. {row.totalAmount.toLocaleString()}</td>
                <td className="px-4 py-3 font-semibold">Rs. {row.refundAmount.toLocaleString()}</td>
                <td className="px-4 py-3 text-muted-foreground">{row.notes || '-'}</td>
              </tr>
            ))}
            {returns.length === 0 && (
              <tr>
                <td className="px-4 py-8 text-center text-muted-foreground" colSpan={7}>
                  No returns recorded yet.
                </td>
              </tr>
            )}
          </tbody>
        </table>
        {returns.length > RETURNS_PAGE_SIZE && (
          <div className="px-4 py-3 border-t border-border bg-muted/10 flex items-center justify-center gap-2">
            {visibleReturns < returns.length && (
              <button
                type="button"
                onClick={() => setVisibleReturns((prev) => prev + RETURNS_PAGE_SIZE)}
                className="px-3 py-1.5 text-xs font-semibold rounded-lg border border-border bg-card hover:border-primary/40 hover:text-primary transition-all"
              >
                Show more ({Math.min(RETURNS_PAGE_SIZE, returns.length - visibleReturns)} more)
              </button>
            )}
            {visibleReturns > RETURNS_PAGE_SIZE && (
              <button
                type="button"
                onClick={() => setVisibleReturns(RETURNS_PAGE_SIZE)}
                className="px-3 py-1.5 text-xs font-semibold rounded-lg border border-border bg-card hover:border-primary/40 hover:text-primary transition-all"
              >
                Show less
              </button>
            )}
          </div>
        )}
      </motion.div>
    </div>
  );
}
