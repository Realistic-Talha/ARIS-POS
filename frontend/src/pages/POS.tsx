import { useEffect, useMemo, useRef, useState } from 'react';
import { createInvoiceNumber, downloadInvoicePDF, downloadThermalReceiptPDF, printInvoiceDocument } from '@/lib/export';
import { api, isQueuedResponse, toNumber } from '@/lib/api';
import { motion, AnimatePresence } from 'framer-motion';
import {
  Search,
  ShoppingCart,
  Plus,
  Minus,
  Trash2,
  X,
  Check,
  Printer,
  CreditCard,
  Banknote,
  Building2,
  ChevronRight,
  User,
} from 'lucide-react';

interface Product {
  id: string;
  name: string;
  category: string;
  price: number;
  stock: number;
  unit: string;
}

interface CartItem extends Product {
  qty: number;
}

const ALL_CATEGORY = '__all__';

interface AppCustomer {
  id: string;
  name: string;
  phone?: string;
}

const unitTypeToLabel: Record<string, string> = {
  PIECE: 'Pcs',
  BAG: 'Bag',
  TON: 'Ton',
  KILOGRAM: 'Kg',
  CUBIC_FEET: 'Cu.Ft',
  METER: 'Meter',
};

const categoryColors: Record<string, string> = {
  Cement: 'bg-gray-500/10 text-gray-400 border-gray-500/20',
  Steel: 'bg-blue-500/10 text-blue-400 border-blue-500/20',
  Bricks: 'bg-orange-500/10 text-orange-400 border-orange-500/20',
  Sand: 'bg-yellow-500/10 text-yellow-400 border-yellow-500/20',
  Tiles: 'bg-purple-500/10 text-purple-400 border-purple-500/20',
  Pipes: 'bg-green-500/10 text-green-400 border-green-500/20',
  Aggregates: 'bg-red-500/10 text-red-400 border-red-500/20',
};

export default function POS() {
  const [selectedCategory, setSelectedCategory] = useState(ALL_CATEGORY);
  const [search, setSearch] = useState('');
  const [products, setProducts] = useState<Product[]>([]);
  const [cart, setCart] = useState<CartItem[]>([]);
  const [discount, setDiscount] = useState(0);
  const [paymentMethod, setPaymentMethod] = useState<'Cash' | 'Credit' | 'Bank'>('Cash');
  const [showCheckout, setShowCheckout] = useState(false);
  const [checkoutSuccess, setCheckoutSuccess] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [checkoutError, setCheckoutError] = useState('');
  const [customers, setCustomers] = useState<AppCustomer[]>([]);
  const [selectedCustomerId, setSelectedCustomerId] = useState('walk-in');
  const [walkInName, setWalkInName] = useState('');
  const invoiceRef = useRef(createInvoiceNumber());

  useEffect(() => {
    const loadProductsAndCustomers = async () => {
      const [productsResponse, customersResponse] = await Promise.all([
        api.get('/products'),
        api.get('/customers'),
      ]);

      const mapped = (productsResponse.data as any[]).map((product) => ({
        id: product.id,
        name: product.name,
        category: product.category?.name ?? 'General',
        price: toNumber(product.sellingPrice),
        stock: toNumber(product.currentStock),
        unit: unitTypeToLabel[product.unitType] ?? product.unitType,
      }));
      setProducts(mapped);

      const mappedCustomers = (customersResponse.data as any[]).map((customer) => ({
        id: customer.id,
        name: customer.name,
        phone: customer.phone ?? '',
      }));
      setCustomers(mappedCustomers);
    };

    loadProductsAndCustomers().catch(() => {
      setCheckoutError('Unable to load products from backend.');
    });
  }, []);

  const selectedCustomer = useMemo(
    () => customers.find((customer) => customer.id === selectedCustomerId),
    [customers, selectedCustomerId],
  );

  const resolvedCustomerName = selectedCustomer?.name ?? (walkInName.trim() || 'Walk-in Customer');
  const resolvedCustomerPhone = selectedCustomer?.phone || '-';

  const categories = useMemo(
    () => [
      { value: ALL_CATEGORY, label: 'All' },
      ...Array.from(new Set(products.map((product) => product.category))).map((category) => ({
        value: category,
        label: category,
      })),
    ],
    [products],
  );

  const filteredProducts = useMemo(() => {
    return products.filter((p) => {
      const matchesCat = selectedCategory === ALL_CATEGORY || p.category === selectedCategory;
      const matchesSearch = p.name.toLowerCase().includes(search.toLowerCase());
      return matchesCat && matchesSearch;
    });
  }, [products, selectedCategory, search]);

  const addToCart = (product: Product) => {
    setCart((prev) => {
      const existing = prev.find((item) => item.id === product.id);
      if (existing) {
        return prev.map((item) =>
          item.id === product.id ? { ...item, qty: item.qty + 1 } : item
        );
      }
      return [...prev, { ...product, qty: 1 }];
    });
  };

  const updateQty = (id: string, delta: number) => {
    setCart((prev) =>
      prev
        .map((item) => (item.id === id ? { ...item, qty: Math.max(0, item.qty + delta) } : item))
        .filter((item) => item.qty > 0)
    );
  };

  const removeFromCart = (id: string) => {
    setCart((prev) => prev.filter((item) => item.id !== id));
  };

  const subtotal = cart.reduce((sum, item) => sum + item.price * item.qty, 0);
  const discountAmount = Math.min(subtotal, Math.max(0, discount));
  const total = Math.max(0, subtotal - discountAmount);

  const invoiceNum = invoiceRef.current;
  const invoiceDate = new Date().toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' });

  const mapPaymentMethod = (method: 'Cash' | 'Credit' | 'Bank') => {
    if (method === 'Credit') return 'CREDIT';
    if (method === 'Bank') return 'BANK_TRANSFER';
    return 'CASH';
  };

  const mapUnitToType = (unit: string) => {
    if (unit === 'Bag') return 'BAG';
    if (unit === 'Ton') return 'TON';
    if (unit === 'Cu.Ft') return 'CUBIC_FEET';
    if (unit === 'Meter') return 'METER';
    if (unit === 'Kg') return 'KILOGRAM';
    return 'PIECE';
  };

  const handlePrintInvoice = () => {
    if (!cart.length) return;

    const invoicePayload = {
      invoiceNum,
      invoiceDate,
      customerName: resolvedCustomerName,
      customerPhone: resolvedCustomerPhone,
      paymentMethod,
      subtotal,
      discount,
      discountAmount,
      total,
      items: cart.map((item) => ({
        name: item.name,
        sku: item.id,
        qty: item.qty,
        unit: item.unit,
        rate: item.price,
        amount: item.price * item.qty,
      })),
    };

    printInvoiceDocument(invoicePayload);
  };

  const handleDownloadInvoice = () => {
    if (!cart.length) return;
    const invoicePayload = {
      invoiceNum,
      invoiceDate,
      customerName: resolvedCustomerName,
      customerPhone: resolvedCustomerPhone,
      paymentMethod,
      subtotal,
      discount,
      discountAmount,
      total,
      items: cart.map((item) => ({
        name: item.name,
        sku: item.id,
        qty: item.qty,
        unit: item.unit,
        rate: item.price,
        amount: item.price * item.qty,
      })),
    };

    downloadInvoicePDF(invoicePayload);
  };

  const handleDownloadReceipt = () => {
    if (!cart.length) return;

    downloadThermalReceiptPDF({
      invoiceNum,
      invoiceDate,
      customerName: resolvedCustomerName,
      customerPhone: resolvedCustomerPhone,
      paymentMethod,
      subtotal,
      discount,
      discountAmount,
      total,
      items: cart.map((item) => ({
        name: item.name,
        sku: item.id,
        qty: item.qty,
        unit: item.unit,
        rate: item.price,
        amount: item.price * item.qty,
      })),
    });
  };

  const handleCheckout = async () => {
    if (!cart.length || isSubmitting) return;

    setCheckoutError('');
    setIsSubmitting(true);

    try {
      const response = await api.post('/sales', {
        customerId: selectedCustomer?.id,
        customerName: resolvedCustomerName,
        subtotal,
        discount,
        totalAmount: total,
        paymentMethod: mapPaymentMethod(paymentMethod),
        items: cart.map((item) => ({
          productId: item.id,
          productName: item.name,
          categoryName: item.category,
          unitType: mapUnitToType(item.unit),
          quantity: item.qty,
          price: item.price,
        })),
      });

      if (isQueuedResponse(response)) {
        setCheckoutError('Sale queued offline. It will sync automatically when connection is restored.');
        setShowCheckout(false);
        return;
      }

      handleDownloadInvoice();
      setCheckoutSuccess(true);

      setTimeout(() => {
        setCart([]);
        setDiscount(0);
        setSelectedCustomerId('walk-in');
        setWalkInName('');
        setShowCheckout(false);
        setCheckoutSuccess(false);
        invoiceRef.current = createInvoiceNumber();
      }, 2000);
      const refreshed = await api.get('/products');
      setProducts(
        (refreshed.data as any[]).map((product) => ({
          id: product.id,
          name: product.name,
          category: product.category?.name ?? 'General',
          price: toNumber(product.sellingPrice),
          stock: toNumber(product.currentStock),
          unit: unitTypeToLabel[product.unitType] ?? product.unitType,
        })),
      );
    } catch {
      setCheckoutError('Checkout failed. Please ensure backend is running and try again.');
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="flex h-[calc(100vh-88px)] flex-col gap-4 overflow-hidden xl:flex-row">
      {/* Left: Products */}
      <div className="flex min-w-0 flex-1 flex-col gap-3">
        {/* Header */}
        <div className="page-hero px-4 py-3 lg:px-5">
          <div className="relative space-y-3">
            <div className="flex flex-col gap-3 xl:flex-row xl:items-end xl:justify-between">
              <div>
                <h1 className="text-xl font-extrabold tracking-tight text-foreground">Point of Sale</h1>
                <p className="mt-1 text-xs text-muted-foreground">
                  Search products, build a cart, and complete transactions with live backend stock updates.
                </p>
              </div>
              <div className="grid grid-cols-2 gap-2 sm:min-w-[250px]">
                <div className="metric-tile px-3 py-2">
                  <p className="text-[10px] font-semibold uppercase tracking-[0.14em] text-muted-foreground">Products</p>
                  <p className="mt-0.5 text-base font-extrabold text-foreground">{products.length}</p>
                </div>
                <div className="metric-tile px-3 py-2">
                  <p className="text-[10px] font-semibold uppercase tracking-[0.14em] text-muted-foreground">Current Total</p>
                  <p className="mt-0.5 text-base font-extrabold text-foreground">Rs. {total.toLocaleString()}</p>
                </div>
              </div>
            </div>
            <div className="relative flex-1">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search products... (Cement, Steel, Tiles)"
              className="w-full rounded-2xl border border-border/70 bg-background/70 py-3 pl-10 pr-4 text-sm text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-2 focus:ring-primary/40 transition-all"
            />
            {search && (
              <button onClick={() => setSearch('')} className="absolute right-3 top-1/2 -translate-y-1/2">
                <X className="w-3.5 h-3.5 text-muted-foreground hover:text-foreground" />
              </button>
            )}
            </div>
          </div>
        </div>

        {/* Categories */}
        <div className="flex gap-2 overflow-x-auto pb-1 shrink-0">
          {categories.map((cat) => (
            <button
              key={cat.value}
              onClick={() => setSelectedCategory(cat.value)}
              className={`shrink-0 rounded-full px-4 py-2 text-xs font-semibold transition-all duration-200 border ${
                selectedCategory === cat.value
                  ? 'bg-primary text-primary-foreground border-primary shadow-md shadow-primary/25'
                  : 'bg-card/85 text-muted-foreground border-border/70 hover:border-primary/50 hover:text-foreground'
              }`}
            >
              {cat.label}
            </button>
          ))}
        </div>

        {/* Products Grid */}
        <div className="flex-1 overflow-y-auto">
          <div className="grid grid-cols-2 xl:grid-cols-3 gap-3 pb-2">
            <AnimatePresence>
              {filteredProducts.map((product, i) => (
                <motion.button
                  key={product.id}
                  onClick={() => addToCart(product)}
                  className="group relative overflow-hidden rounded-[24px] border border-border/70 bg-card/88 p-4 text-left backdrop-blur-sm transition-all duration-200 hover:-translate-y-0.5 hover:border-primary/45 hover:shadow-xl hover:shadow-primary/10"
                  initial={{ opacity: 0, scale: 0.95 }}
                  animate={{ opacity: 1, scale: 1 }}
                  exit={{ opacity: 0, scale: 0.95 }}
                  transition={{ delay: i * 0.03 }}
                  whileTap={{ scale: 0.97 }}
                >
                  <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(circle_at_top_right,hsl(var(--primary)/0.16),transparent_32%),radial-gradient(circle_at_bottom_left,hsl(var(--accent)/0.12),transparent_34%)] opacity-80" />
                  <div className="absolute top-3 right-3">
                    <span className={`text-[10px] font-semibold px-2 py-1 rounded-full border backdrop-blur-md ${categoryColors[product.category] || 'bg-muted text-muted-foreground border-border'}`}>
                      {product.category}
                    </span>
                  </div>
                  <div className="relative mb-4 mt-2">
                    <p className="pr-16 text-sm font-bold leading-tight text-foreground">{product.name}</p>
                    <p className={`mt-1 text-[11px] ${product.stock < 20 ? 'text-red-500 dark:text-red-400' : 'text-muted-foreground'}`}>
                      {product.stock < 20 ? '⚠ Low: ' : ''}{product.stock} {product.unit} in stock
                    </p>
                  </div>
                  <div className="relative flex items-center justify-between">
                    <span className="text-base font-extrabold text-primary">
                      Rs. {product.price.toLocaleString()}
                    </span>
                    <div className="flex h-8 w-8 items-center justify-center rounded-full bg-primary/10 transition-colors group-hover:bg-primary">
                      <Plus className="w-3 h-3 text-primary group-hover:text-primary-foreground transition-colors" />
                    </div>
                  </div>
                  <p className="relative mt-1 text-[10px] text-muted-foreground">per {product.unit}</p>
                </motion.button>
              ))}
            </AnimatePresence>
          </div>

          {filteredProducts.length === 0 && (
            <div className="flex flex-col items-center justify-center py-16 text-center">
              <Search className="w-10 h-10 text-muted-foreground/30 mb-3" />
              <p className="text-sm font-medium text-muted-foreground">No products found</p>
              <p className="text-xs text-muted-foreground/60 mt-1">Try a different search or category</p>
            </div>
          )}
        </div>
      </div>

      {/* Right: Cart */}
      <div className="surface-panel flex h-[78vh] min-h-[420px] w-full shrink-0 flex-col overflow-hidden rounded-[28px] xl:h-full xl:min-h-0 xl:w-[368px]">
        {/* Cart Header */}
        <div className="shrink-0 flex items-center justify-between border-b border-border/60 bg-background/55 px-4 py-3.5">
          <div className="flex items-center gap-2">
            <ShoppingCart className="w-4 h-4 text-foreground" />
            <span className="text-sm font-bold">Current Order</span>
          </div>
          {cart.length > 0 && (
            <div className="flex items-center gap-2">
              <span className="rounded-full bg-primary/12 px-2.5 py-1 text-[11px] font-semibold text-primary">
                {cart.length} items
              </span>
              <button
                onClick={() => setCart([])}
                className="text-[11px] text-muted-foreground hover:text-destructive transition-colors"
              >
                Clear
              </button>
            </div>
          )}
        </div>

        <div className="flex-1 overflow-y-auto">
          {/* Customer */}
          <div className="border-b border-border/50 px-4 py-2.5">
            <div className="space-y-1.5">
              <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-muted-foreground">
                Customer
              </p>
              <div className="flex items-center gap-2">
                <User className="w-3.5 h-3.5 text-muted-foreground shrink-0" />
                <select
                  value={selectedCustomerId}
                  onChange={(e) => setSelectedCustomerId(e.target.value)}
                  className="flex-1 rounded-xl border border-border/70 bg-background/85 px-3 py-2 text-xs font-medium text-foreground shadow-sm outline-none transition-colors focus:ring-2 focus:ring-primary/40 dark:bg-background/70"
                >
                  <option value="walk-in">Walk-in Customer</option>
                  {customers.map((customer) => (
                    <option key={customer.id} value={customer.id}>
                      {customer.name}
                    </option>
                  ))}
                </select>
              </div>
              {selectedCustomerId === 'walk-in' && (
                <div className="flex items-center gap-2">
                  <User className="w-3.5 h-3.5 text-muted-foreground shrink-0" />
                  <input
                    type="text"
                    value={walkInName}
                    onChange={(e) => setWalkInName(e.target.value)}
                    placeholder="Customer name (optional)"
                    className="flex-1 rounded-xl border border-border/70 bg-background/85 px-3 py-2 text-xs font-medium text-foreground shadow-sm outline-none transition-colors placeholder:text-muted-foreground/70 focus:ring-2 focus:ring-primary/40 dark:bg-background/70"
                  />
                </div>
              )}
            </div>
          </div>

          {/* Cart Items */}
          <div className="border-b border-border/50 px-4 py-3">
            <div className="mb-2 flex items-center justify-between">
              <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-muted-foreground">Items</p>
              <span className="text-[11px] text-muted-foreground">{cart.length} in cart</span>
            </div>
            <div className="max-h-[220px] min-h-[160px] overflow-y-auto rounded-2xl border border-border/55 bg-background/35 p-2 pr-1 xl:max-h-[280px]">
              <AnimatePresence>
                {cart.length === 0 ? (
                  <motion.div
                    className="flex h-full flex-col items-center justify-center px-6 py-8 text-center"
                    initial={{ opacity: 0 }}
                    animate={{ opacity: 1 }}
                  >
                    <ShoppingCart className="mb-3 w-10 h-10 text-muted-foreground/20" />
                    <p className="text-sm font-medium text-muted-foreground">Cart is empty</p>
                    <p className="mt-1 text-xs text-muted-foreground/60">Click products to add them</p>
                  </motion.div>
                ) : (
                  <div className="space-y-2">
                    {cart.map((item) => (
                      <motion.div
                        key={item.id}
                        className="flex items-center gap-2 rounded-2xl border border-border/55 bg-background/80 px-3 py-2.5 transition-colors hover:bg-background"
                        initial={{ opacity: 0, x: 20 }}
                        animate={{ opacity: 1, x: 0 }}
                        exit={{ opacity: 0, x: -20, height: 0 }}
                        layout
                      >
                        <div className="min-w-0 flex-1">
                          <p className="truncate text-[13px] font-semibold text-foreground">{item.name}</p>
                          <div className="mt-0.5 flex items-center justify-between gap-2 text-[11px]">
                            <span className="text-muted-foreground">Rs. {item.price.toLocaleString()} x {item.qty}</span>
                            <span className="font-semibold text-primary">Rs. {(item.price * item.qty).toLocaleString()}</span>
                          </div>
                        </div>
                        <div className="flex items-center gap-1.5 shrink-0">
                          <button
                            onClick={() => updateQty(item.id, -1)}
                            className="flex h-7 w-7 items-center justify-center rounded-full border border-border hover:bg-muted transition-colors"
                          >
                            <Minus className="w-3 h-3" />
                          </button>
                          <span className="w-6 text-center text-xs font-bold">{item.qty}</span>
                          <button
                            onClick={() => updateQty(item.id, 1)}
                            className="flex h-7 w-7 items-center justify-center rounded-full border border-border hover:bg-muted transition-colors"
                          >
                            <Plus className="w-3 h-3" />
                          </button>
                          <button
                            onClick={() => removeFromCart(item.id)}
                            className="ml-1 flex h-7 w-7 items-center justify-center rounded-full text-muted-foreground transition-colors hover:bg-destructive/10 hover:text-destructive"
                          >
                            <Trash2 className="w-3 h-3" />
                          </button>
                        </div>
                      </motion.div>
                    ))}
                  </div>
                )}
              </AnimatePresence>
            </div>
          </div>

          {/* Summary & Checkout */}
          {cart.length > 0 && (
            <div className="border-t border-border p-4 space-y-3">
            {/* Payment Method */}
            <div className="grid grid-cols-3 gap-2">
              <button
                onClick={() => setPaymentMethod('Cash')}
                className={`flex-1 flex items-center justify-center gap-1.5 py-2 rounded-lg text-xs font-semibold border transition-all ${
                  paymentMethod === 'Cash'
                    ? 'bg-green-500/15 text-green-600 dark:text-green-400 border-green-500/30'
                    : 'bg-background/65 text-muted-foreground border-border/65 hover:border-primary/30'
                }`}
              >
                <Banknote className="w-3.5 h-3.5" />
                Cash
              </button>
              <button
                onClick={() => setPaymentMethod('Credit')}
                className={`flex-1 flex items-center justify-center gap-1.5 py-2 rounded-lg text-xs font-semibold border transition-all ${
                  paymentMethod === 'Credit'
                    ? 'bg-orange-500/15 text-orange-500 dark:text-orange-400 border-orange-500/30'
                    : 'bg-background/65 text-muted-foreground border-border/65 hover:border-primary/30'
                }`}
              >
                <CreditCard className="w-3.5 h-3.5" />
                Credit
              </button>
              <button
                onClick={() => setPaymentMethod('Bank')}
                className={`flex-1 flex items-center justify-center gap-1.5 py-2 rounded-lg text-xs font-semibold border transition-all ${
                  paymentMethod === 'Bank'
                    ? 'bg-blue-500/15 text-blue-600 dark:text-blue-400 border-blue-500/30'
                    : 'bg-background/65 text-muted-foreground border-border/65 hover:border-primary/30'
                }`}
              >
                <Building2 className="w-3.5 h-3.5" />
                Bank
              </button>
            </div>

            {/* Discount */}
            <div className="rounded-2xl border border-border/55 bg-background/55 p-3 space-y-2">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-semibold text-muted-foreground">Discount (PKR)</span>
                <span className="text-xs font-semibold text-foreground">Rs. {discountAmount.toLocaleString()}</span>
              </div>
              <div className="flex items-center gap-2">
                <span className="text-xs font-medium text-muted-foreground">Rs.</span>
                <input
                  type="number"
                  min={0}
                  max={subtotal}
                  value={discount === 0 ? '' : discount}
                  onChange={(e) => setDiscount(Number(e.target.value) || 0)}
                  placeholder="0"
                  className="flex-1 rounded-xl border border-border/70 bg-background/85 px-3 py-2 text-sm font-semibold text-foreground shadow-sm outline-none transition-colors focus:ring-2 focus:ring-primary/40 dark:bg-background/70"
                />
              </div>
              <div className="flex flex-wrap gap-1.5">
                {[0, 500, 1000, 2000].map((d) => (
                  <button
                    key={d}
                    onClick={() => setDiscount(d)}
                    className={`rounded-lg px-2.5 py-1.5 text-[11px] font-semibold border transition-all ${
                      discount === d
                        ? 'bg-primary text-primary-foreground border-primary'
                        : 'bg-card text-muted-foreground border-border hover:border-primary/40'
                    }`}
                  >
                    Rs. {d.toLocaleString()}
                  </button>
                ))}
              </div>
            </div>

            {/* Totals */}
            <div className="rounded-2xl border border-border/55 bg-background/55 p-3 space-y-2">
              <div className="flex justify-between text-xs text-muted-foreground">
                <span>Subtotal</span>
                <span className="font-medium text-foreground">Rs. {subtotal.toLocaleString()}</span>
              </div>
              {discount > 0 && (
                <div className="flex justify-between text-xs text-green-400">
                  <span>Discount</span>
                  <span>- Rs. {discountAmount.toLocaleString()}</span>
                </div>
              )}
              <div className="flex justify-between border-t border-border/55 pt-2 text-sm font-bold text-foreground">
                <span>Total</span>
                <span className="text-primary text-base">Rs. {total.toLocaleString()}</span>
              </div>
            </div>

            {/* Checkout Button */}
            <motion.button
              onClick={() => setShowCheckout(true)}
              className="w-full py-3 rounded-2xl bg-primary text-primary-foreground font-bold text-sm flex items-center justify-center gap-2 shadow-lg shadow-primary/30 hover:shadow-primary/50 hover:brightness-110 transition-all"
              whileHover={{ scale: 1.02 }}
              whileTap={{ scale: 0.98 }}
            >
              <Check className="w-4 h-4" />
              Charge Rs. {total.toLocaleString()}
              <ChevronRight className="w-4 h-4" />
            </motion.button>
            </div>
          )}
        </div>
      </div>

      {/* Checkout Modal */}
      <AnimatePresence>
        {showCheckout && (
          <motion.div
            className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
          >
            <motion.div
              className="glass-strong w-full max-w-sm mx-4 overflow-hidden rounded-[28px]"
              initial={{ opacity: 0, scale: 0.9, y: 20 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.9, y: 20 }}
              transition={{ type: 'spring', damping: 25, stiffness: 300 }}
            >
              <AnimatePresence mode="wait">
                {checkoutSuccess ? (
                  <motion.div
                    key="success"
                    className="p-8 text-center"
                    initial={{ opacity: 0, scale: 0.8 }}
                    animate={{ opacity: 1, scale: 1 }}
                  >
                    <motion.div
                      className="w-16 h-16 rounded-full bg-green-500/20 flex items-center justify-center mx-auto mb-4"
                      initial={{ scale: 0 }}
                      animate={{ scale: 1 }}
                      transition={{ type: 'spring', damping: 15, stiffness: 300, delay: 0.1 }}
                    >
                      <Check className="w-8 h-8 text-green-400" />
                    </motion.div>
                    <h3 className="text-lg font-bold text-foreground mb-1">Payment Successful!</h3>
                    <p className="text-sm text-muted-foreground">
                      Rs. {total.toLocaleString()} collected via {paymentMethod}
                    </p>
                  </motion.div>
                ) : (
                  <motion.div key="confirm" initial={{ opacity: 1 }} exit={{ opacity: 0 }}>
                    <div className="flex items-center justify-between border-b border-border/60 p-4">
                      <h3 className="font-bold text-sm">Confirm Payment</h3>
                      <button onClick={() => setShowCheckout(false)} className="text-muted-foreground hover:text-foreground">
                        <X className="w-4 h-4" />
                      </button>
                    </div>
                    <div className="p-4 space-y-3">
                      <div className="rounded-2xl border border-border/55 bg-background/55 p-3">
                        <div className="text-xs text-muted-foreground">Customer</div>
                        <div className="text-sm font-semibold mt-0.5">{resolvedCustomerName}</div>
                      </div>
                      <div className="rounded-2xl border border-border/55 bg-background/55 p-3">
                        <div className="text-xs text-muted-foreground mb-2">Order Summary</div>
                        {cart.slice(0, 3).map((item) => (
                          <div key={item.id} className="flex justify-between text-xs py-0.5">
                            <span className="text-foreground">{item.name} × {item.qty}</span>
                            <span className="font-medium">Rs. {(item.price * item.qty).toLocaleString()}</span>
                          </div>
                        ))}
                        {cart.length > 3 && (
                          <div className="text-[11px] text-muted-foreground mt-1">+{cart.length - 3} more items</div>
                        )}
                      </div>
                      <div className="flex justify-between items-center px-1">
                        <span className="text-sm text-muted-foreground">Total Amount</span>
                        <span className="text-xl font-black text-primary">Rs. {total.toLocaleString()}</span>
                      </div>
                      {discountAmount > 0 && (
                        <div className="flex justify-between items-center px-1 text-xs">
                          <span className="text-muted-foreground">Discount Applied</span>
                          <span className="font-semibold text-green-600 dark:text-green-400">Rs. {discountAmount.toLocaleString()}</span>
                        </div>
                      )}
                      <div className="flex justify-between items-center px-1 text-xs">
                        <span className="text-muted-foreground">Payment Method</span>
                        <span className={`font-semibold ${paymentMethod === 'Credit' ? 'text-orange-400' : 'text-green-400'}`}>
                          {paymentMethod}
                        </span>
                      </div>
                    </div>
                    <div className="flex gap-3 border-t border-border/60 p-4">
                      <button
                        onClick={() => setShowCheckout(false)}
                        className="flex-1 py-2.5 rounded-lg border border-border text-sm font-semibold text-foreground hover:bg-muted transition-colors"
                      >
                        Back
                      </button>
                      <motion.button
                        onClick={handleCheckout}
                        disabled={isSubmitting}
                        className="flex-1 py-2.5 rounded-lg bg-primary text-primary-foreground text-sm font-bold flex items-center justify-center gap-2 shadow-lg shadow-primary/30 disabled:opacity-70"
                        whileHover={{ scale: 1.02 }}
                        whileTap={{ scale: 0.98 }}
                      >
                        <Check className="w-4 h-4" />
                        {isSubmitting ? 'Processing...' : 'Confirm & Charge'}
                      </motion.button>
                    </div>
                    {checkoutError && (
                      <div className="px-4 pb-2 text-xs text-red-400">{checkoutError}</div>
                    )}
                    <div className="grid w-full grid-cols-3 border-t border-border/60">
                      <button
                        onClick={handleDownloadInvoice}
                        className="py-2.5 text-xs text-primary font-semibold hover:bg-primary/10 flex items-center justify-center gap-1.5 transition-colors"
                      >
                        <CreditCard className="w-3.5 h-3.5" />
                        Download PDF
                      </button>
                      <button
                        onClick={handleDownloadReceipt}
                        className="py-2.5 text-xs text-primary font-semibold hover:bg-primary/10 flex items-center justify-center gap-1.5 border-l border-border transition-colors"
                      >
                        <Printer className="w-3.5 h-3.5" />
                        Thermal
                      </button>
                      <button
                        onClick={handlePrintInvoice}
                        className="py-2.5 text-xs text-primary font-semibold hover:bg-primary/10 flex items-center justify-center gap-1.5 border-l border-border transition-colors"
                      >
                        <Printer className="w-3.5 h-3.5" />
                        Print
                      </button>
                    </div>
                  </motion.div>
                )}
              </AnimatePresence>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
