import { useEffect, useMemo, useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { Plus, Search, Edit2, X, ChevronUp, ChevronDown, Package, Download, Trash2 } from 'lucide-react';
import { exportRecordsToPDF, exportToCSV } from '@/lib/export';
import { api, toNumber } from '@/lib/api';

const ALL_CATEGORY = '__all__';
const PRODUCTS_PAGE_SIZE = 20;

type UnitType = 'Bag' | 'Ton' | 'Pcs' | 'Cu.Ft' | 'Box' | 'Meter' | 'Kg';

interface Product {
  id: string;
  name: string;
  category: string;
  unit: UnitType;
  costPrice: number;
  sellingPrice: number;
  stock: number;
  minStock: number;
  supplier: string;
  isActive: boolean;
}

interface Category {
  id: string;
  name: string;
}

const unitTypeToLabel: Record<string, UnitType> = {
  PIECE: 'Pcs',
  BAG: 'Bag',
  TON: 'Ton',
  KILOGRAM: 'Kg',
  CUBIC_FEET: 'Cu.Ft',
  METER: 'Meter',
};

function getStockStatus(stock: number, minStock: number): { label: string; className: string } {
  const ratio = stock / minStock;
  if (ratio < 0.5) return { label: 'Critical', className: 'status-danger' };
  if (ratio < 1) return { label: 'Low', className: 'status-warning' };
  return { label: 'Good', className: 'status-success' };
}

export default function Products() {
  const [products, setProducts] = useState<Product[]>([]);
  const [categories, setCategories] = useState<Category[]>([]);
  const [visibleProducts, setVisibleProducts] = useState(PRODUCTS_PAGE_SIZE);
  const [isLoading, setIsLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [categoryFilter, setCategoryFilter] = useState(ALL_CATEGORY);
  const [sortField, setSortField] = useState<keyof Product>('name');
  const [sortDir, setSortDir] = useState<'asc' | 'desc'>('asc');
  const [showModal, setShowModal] = useState(false);
  const [editProduct, setEditProduct] = useState<Product | null>(null);
  const [showArchived, setShowArchived] = useState(false);
  const [showCategoryManager, setShowCategoryManager] = useState(false);
  const [newCategoryName, setNewCategoryName] = useState('');
  const [categoryError, setCategoryError] = useState('');
  const [isCategorySaving, setIsCategorySaving] = useState(false);
  const [form, setForm] = useState<Omit<Product, 'id'>>({
    name: '',
    category: 'General',
    unit: 'Pcs',
    costPrice: 0,
    sellingPrice: 0,
    stock: 0,
    minStock: 0,
    supplier: '',
    isActive: true,
  });

  const loadProducts = async () => {
    setIsLoading(true);
    try {
      const [productsResponse, categoriesResponse] = await Promise.all([
        api.get('/products'),
        api.get('/categories'),
      ]);

      const mapped = (productsResponse.data as any[]).map((product) => ({
        id: product.id,
        name: product.name,
        category: product.category?.name ?? 'General',
        unit: unitTypeToLabel[product.unitType] ?? 'Pcs',
        costPrice: toNumber(product.costPrice),
        sellingPrice: toNumber(product.sellingPrice),
        stock: toNumber(product.currentStock),
        minStock: toNumber(product.minStockLevel),
        supplier: product.supplier?.name ?? '',
        isActive: product.isActive,
      }));
      setProducts(mapped);

      const categoryRows = categoriesResponse.data as any[];
      const mappedCategories = categoryRows.map((category) => ({
        id: category.id,
        name: category.name,
      }));
      setCategories(mappedCategories);
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    loadProducts().catch(() => undefined);
  }, []);

  useEffect(() => {
    setVisibleProducts(PRODUCTS_PAGE_SIZE);
  }, [search, categoryFilter, sortField, sortDir, products.length]);

  const categoryOptions = useMemo(
    () => [
      { value: ALL_CATEGORY, label: 'All' },
      ...categories.map((category) => ({
        value: category.name,
        label: category.name,
      })),
    ],
    [categories],
  );

  useEffect(() => {
    if (categoryFilter === ALL_CATEGORY) {
      return;
    }

    if (!categoryOptions.some((option) => option.value === categoryFilter)) {
      setCategoryFilter(ALL_CATEGORY);
    }
  }, [categoryFilter, categoryOptions]);

  const openCreateModal = () => {
    setEditProduct(null);
    setForm({
      name: '',
      category: categories[0]?.name ?? 'General',
      unit: 'Pcs',
      costPrice: 0,
      sellingPrice: 0,
      stock: 0,
      minStock: 0,
      supplier: '',
      isActive: true,
    });
    setShowCategoryManager(false);
    setCategoryError('');
    setNewCategoryName('');
    setShowModal(true);
  };

  const openEditModal = (product: Product) => {
    setEditProduct(product);
    setForm({
      name: product.name,
      category: product.category,
      unit: product.unit,
      costPrice: product.costPrice,
      sellingPrice: product.sellingPrice,
      stock: product.stock,
      minStock: product.minStock,
      supplier: product.supplier,
      isActive: product.isActive,
    });
    setShowCategoryManager(false);
    setCategoryError('');
    setNewCategoryName('');
    setShowModal(true);
  };

  const addCategory = async () => {
    const name = newCategoryName.trim();
    if (!name) {
      setCategoryError('Category name is required');
      return;
    }

    setIsCategorySaving(true);
    setCategoryError('');
    try {
      const { data } = await api.post('/categories', { name });
      const created = data as any;
      const nextCategories = [...categories, { id: created.id, name: created.name }].sort((a, b) =>
        a.name.localeCompare(b.name),
      );
      setCategories(nextCategories);
      setForm((prev) => ({ ...prev, category: created.name }));
      setNewCategoryName('');
    } catch (error: any) {
      setCategoryError(error?.response?.data?.message ?? 'Failed to create category');
    } finally {
      setIsCategorySaving(false);
    }
  };

  const removeCategory = async (category: Category) => {
    setCategoryError('');
    try {
      await api.delete(`/categories/${category.id}`);
      const nextCategories = categories.filter((row) => row.id !== category.id);
      setCategories(nextCategories);

      if (form.category === category.name) {
        setForm((prev) => ({ ...prev, category: nextCategories[0]?.name ?? 'General' }));
      }
    } catch (error: any) {
      setCategoryError(error?.response?.data?.message ?? 'Failed to delete category');
    }
  };

  const saveProduct = async () => {
    if (!form.category.trim()) {
      setCategoryError('Please select or create a category first');
      return;
    }

    const payload = {
      name: form.name,
      categoryName: form.category,
      unit: form.unit,
      costPrice: form.costPrice,
      sellingPrice: form.sellingPrice,
      stock: form.stock,
      minStock: form.minStock,
      supplierName: form.supplier,
      isActive: form.isActive,
    };

    if (editProduct) {
      await api.patch(`/products/${editProduct.id}`, payload);
    } else {
      await api.post('/products', payload);
    }

    setShowModal(false);
    await loadProducts();
  };

  const handleSort = (field: keyof Product) => {
    if (sortField === field) setSortDir((d) => (d === 'asc' ? 'desc' : 'asc'));
    else { setSortField(field); setSortDir('asc'); }
  };

  const filtered = products
    .filter((p) => {
      const matchesActive = showArchived || p.isActive;
      const matchesCat = categoryFilter === ALL_CATEGORY || p.category === categoryFilter;
      const matchesSearch = p.name.toLowerCase().includes(search.toLowerCase()) ||
        p.id.toLowerCase().includes(search.toLowerCase());
      return matchesActive && matchesCat && matchesSearch;
    })
    .sort((a, b) => {
      const av = a[sortField];
      const bv = b[sortField];
      const dir = sortDir === 'asc' ? 1 : -1;
      if (typeof av === 'number' && typeof bv === 'number') return (av - bv) * dir;
      return String(av).localeCompare(String(bv)) * dir;
    });

  const SortIcon = ({ field }: { field: keyof Product }) =>
    sortField === field ? (
      sortDir === 'asc' ? <ChevronUp className="w-3 h-3 inline ml-1" /> : <ChevronDown className="w-3 h-3 inline ml-1" />
    ) : null;

  const profit = (p: Product) => p.sellingPrice - p.costPrice;
  const margin = (p: Product) => ((profit(p) / p.costPrice) * 100).toFixed(1);

  return (
    <div className="h-[calc(100vh-108px)] min-h-[560px] flex flex-col gap-5">
      {/* Header */}
      <motion.div
        className="flex items-center justify-between"
        initial={{ opacity: 0, y: -10 }}
        animate={{ opacity: 1, y: 0 }}
      >
        <div>
          <h1 className="text-2xl font-bold text-foreground">Products</h1>
          <p className="text-sm text-muted-foreground mt-0.5">{products.length} products in inventory</p>
        </div>
        <div className="flex items-center gap-2">
          <button
            onClick={() => exportRecordsToPDF('Products Catalog', products.map((p) => ({
              id: p.id,
              name: p.name,
              category: p.category,
              unit: p.unit,
              costPrice: p.costPrice,
              sellingPrice: p.sellingPrice,
              stock: p.stock,
              minStock: p.minStock,
              supplier: p.supplier,
            })), 'products_catalog')}
            className="flex items-center gap-2 px-4 py-2.5 rounded-lg border border-border bg-card text-sm font-semibold hover:border-primary/40 hover:text-primary transition-all"
          >
            <Download className="w-4 h-4" />
            Export PDF
          </button>
          <button
            onClick={() => exportToCSV('products', products.map((p) => ({
              ID: p.id, Name: p.name, Category: p.category, Unit: p.unit,
              'Cost Price (Rs.)': p.costPrice, 'Sell Price (Rs.)': p.sellingPrice,
              Stock: p.stock, 'Min Stock': p.minStock, Supplier: p.supplier,
            })))}
            className="flex items-center gap-2 px-4 py-2.5 rounded-lg border border-border bg-card text-sm font-semibold hover:border-primary/40 hover:text-primary transition-all"
          >
            <Download className="w-4 h-4" />
            Export CSV
          </button>
          <motion.button
            onClick={openCreateModal}
            className="flex items-center gap-2 px-4 py-2.5 rounded-lg bg-primary text-primary-foreground text-sm font-semibold shadow-lg shadow-primary/25 hover:brightness-110 transition-all"
            whileHover={{ scale: 1.02 }}
            whileTap={{ scale: 0.97 }}
          >
            <Plus className="w-4 h-4" />
            Add Product
          </motion.button>
        </div>
      </motion.div>

      {/* Filters */}
      <div className="flex gap-3 items-center shrink-0">
        <div className="relative flex-1 max-w-xs">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search products..."
            className="w-full pl-9 pr-4 py-2 text-sm rounded-lg border border-border bg-card text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-2 focus:ring-primary/50"
          />
        </div>
        <button
          onClick={() => setShowArchived(!showArchived)}
          className={`px-3 py-1.5 rounded-lg text-xs font-semibold border transition-all ${
            showArchived
              ? 'bg-muted text-foreground border-border'
              : 'bg-card text-muted-foreground border-border hover:border-primary/40'
          }`}
        >
          {showArchived ? 'Showing All' : 'Show Archived'}
        </button>
        <div className="flex gap-1.5 flex-wrap">
          {categoryOptions.map((cat) => (
            <button
              key={cat.value}
              onClick={() => setCategoryFilter(cat.value)}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold border transition-all ${
                categoryFilter === cat.value
                  ? 'bg-primary text-primary-foreground border-primary'
                  : 'bg-card text-muted-foreground border-border hover:border-primary/40'
              }`}
            >
              {cat.label}
            </button>
          ))}
        </div>
      </div>

      {/* Table */}
      <motion.div
        className="rounded-xl border border-border bg-card overflow-hidden flex-1 min-h-0"
        initial={{ opacity: 0, y: 20 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ delay: 0.1 }}
      >
        <div className="overflow-auto h-full">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-border bg-muted/30">
                {[
                  { label: 'ID', field: 'id' },
                  { label: 'Product Name', field: 'name' },
                  { label: 'Category', field: 'category' },
                  { label: 'Unit', field: 'unit' },
                  { label: 'Cost Price', field: 'costPrice' },
                  { label: 'Sell Price', field: 'sellingPrice' },
                  { label: 'Margin', field: null },
                  { label: 'Stock', field: 'stock' },
                  { label: 'Status', field: null },
                  { label: 'Actions', field: null },
                ].map(({ label, field }) => (
                  <th
                    key={label}
                    className={`text-left px-4 py-3 text-xs font-semibold text-muted-foreground uppercase tracking-wider ${field ? 'cursor-pointer hover:text-foreground select-none' : ''}`}
                    onClick={() => field && handleSort(field as keyof Product)}
                  >
                    {label}
                    {field && <SortIcon field={field as keyof Product} />}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              <AnimatePresence>
                {filtered.slice(0, visibleProducts).map((product, i) => {
                  const status = getStockStatus(product.stock, product.minStock);
                  return (
                    <motion.tr
                      key={product.id}
                      className="border-b border-border/50 hover:bg-muted/20 transition-colors"
                      initial={{ opacity: 0, y: 10 }}
                      animate={{ opacity: 1, y: 0 }}
                      transition={{ delay: i * 0.04 }}
                    >
                      <td className="px-4 py-3 font-mono text-xs text-muted-foreground">{product.id}</td>
                      <td className="px-4 py-3 font-semibold text-foreground">{product.name}</td>
                      <td className="px-4 py-3 text-muted-foreground">{product.category}</td>
                      <td className="px-4 py-3 text-muted-foreground">{product.unit}</td>
                      <td className="px-4 py-3 text-foreground">Rs. {product.costPrice.toLocaleString()}</td>
                      <td className="px-4 py-3 font-semibold text-primary">Rs. {product.sellingPrice.toLocaleString()}</td>
                      <td className="px-4 py-3 text-green-400 font-medium">{margin(product)}%</td>
                      <td className="px-4 py-3 text-foreground">{product.stock.toLocaleString()} {product.unit}</td>
                      <td className="px-4 py-3">
                        <span className={`text-xs font-semibold px-2 py-0.5 rounded-full border ${status.className}`}>
                          {status.label}
                        </span>
                      </td>
                      <td className="px-4 py-3">
                        <div className="flex items-center gap-1.5">
                          <button
                            onClick={() => openEditModal(product)}
                            className="p-1.5 rounded-md hover:bg-primary/10 text-muted-foreground hover:text-primary transition-colors"
                          >
                            <Edit2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </td>
                    </motion.tr>
                  );
                })}
              </AnimatePresence>
            </tbody>
          </table>
          {filtered.length > PRODUCTS_PAGE_SIZE && (
            <div className="px-4 py-3 border-t border-border bg-muted/10 flex items-center justify-center gap-2">
              {visibleProducts < filtered.length && (
                <button
                  type="button"
                  onClick={() => setVisibleProducts((prev) => prev + PRODUCTS_PAGE_SIZE)}
                  className="px-3 py-1.5 text-xs font-semibold rounded-lg border border-border bg-card hover:border-primary/40 hover:text-primary transition-all"
                >
                  Show more ({Math.min(PRODUCTS_PAGE_SIZE, filtered.length - visibleProducts)} more)
                </button>
              )}
              {visibleProducts > PRODUCTS_PAGE_SIZE && (
                <button
                  type="button"
                  onClick={() => setVisibleProducts(PRODUCTS_PAGE_SIZE)}
                  className="px-3 py-1.5 text-xs font-semibold rounded-lg border border-border bg-card hover:border-primary/40 hover:text-primary transition-all"
                >
                  Show less
                </button>
              )}
            </div>
          )}
          {!isLoading && filtered.length === 0 && (
            <div className="flex flex-col items-center justify-center py-12 text-center">
              <Package className="w-10 h-10 text-muted-foreground/20 mb-3" />
              <p className="text-sm text-muted-foreground">No products found</p>
            </div>
          )}
        </div>
      </motion.div>

      {/* Add/Edit Modal */}
      <AnimatePresence>
        {showModal && (
          <motion.div
            className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
          >
            <motion.div
              className="bg-card border border-border rounded-2xl shadow-2xl w-full max-w-lg mx-4 max-h-[90vh] overflow-y-auto"
              initial={{ opacity: 0, scale: 0.9, y: 20 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.9, y: 20 }}
            >
              <div className="flex items-center justify-between p-5 border-b border-border">
                <h3 className="font-bold text-base">{editProduct ? 'Edit Product' : 'Add New Product'}</h3>
                <button onClick={() => setShowModal(false)}>
                  <X className="w-5 h-5 text-muted-foreground hover:text-foreground" />
                </button>
              </div>
              <div className="p-5 grid grid-cols-2 gap-4">
                {[
                  { label: 'Product Name', key: 'name', placeholder: 'e.g. Ambuja Cement' },
                  { label: 'Unit Type', key: 'unit', placeholder: 'e.g. Bag' },
                  { label: 'Supplier', key: 'supplier', placeholder: 'Supplier name' },
                  { label: 'Cost Price (Rs.)', key: 'costPrice', placeholder: '0', type: 'number' },
                  { label: 'Selling Price (Rs.)', key: 'sellingPrice', placeholder: '0', type: 'number' },
                  { label: 'Current Stock', key: 'stock', placeholder: '0', type: 'number' },
                  { label: 'Min Stock Level', key: 'minStock', placeholder: '0', type: 'number' },
                ].map(({ label, key, placeholder, type }) => (
                  <div key={key}>
                    <label className="text-xs font-semibold text-muted-foreground block mb-1.5">{label}</label>
                    <input
                      type={type || 'text'}
                      value={(form as any)[key] ?? ''}
                      onChange={(e) => {
                        const value = type === 'number' ? Number(e.target.value) : e.target.value;
                        setForm((prev) => ({ ...prev, [key]: value }));
                      }}
                      placeholder={placeholder}
                      className="w-full px-3 py-2 text-sm rounded-lg border border-border bg-background text-foreground focus:outline-none focus:ring-2 focus:ring-primary/50"
                    />
                  </div>
                ))}
                <div className="col-span-2">
                  <div className="flex items-center justify-between mb-1.5">
                    <label className="text-xs font-semibold text-muted-foreground">Category</label>
                    <button
                      type="button"
                      onClick={() => setShowCategoryManager((prev) => !prev)}
                      className="text-xs font-semibold text-primary hover:underline"
                    >
                      {showCategoryManager ? 'Hide Manager' : 'Manage Categories'}
                    </button>
                  </div>
                  <select
                    value={form.category}
                    onChange={(e) => setForm((prev) => ({ ...prev, category: e.target.value }))}
                    className="w-full px-3 py-2 text-sm rounded-lg border border-border bg-background text-foreground focus:outline-none focus:ring-2 focus:ring-primary/50"
                  >
                    {categories.length === 0 && <option value="General">General</option>}
                    {categories.length > 0 && !categories.some((category) => category.name === form.category) && (
                      <option value={form.category}>{form.category}</option>
                    )}
                    {categories.map((category) => (
                      <option key={category.id} value={category.name}>
                        {category.name}
                      </option>
                    ))}
                  </select>
                </div>

                {showCategoryManager && (
                  <div className="col-span-2 rounded-xl border border-border p-3 bg-muted/10 space-y-3">
                    <div className="flex gap-2">
                      <input
                        value={newCategoryName}
                        onChange={(e) => setNewCategoryName(e.target.value)}
                        placeholder="New category name"
                        className="flex-1 px-3 py-2 text-sm rounded-lg border border-border bg-background text-foreground focus:outline-none focus:ring-2 focus:ring-primary/50"
                      />
                      <button
                        type="button"
                        onClick={addCategory}
                        disabled={isCategorySaving}
                        className="px-3 py-2 rounded-lg bg-primary text-primary-foreground text-xs font-semibold disabled:opacity-60"
                      >
                        {isCategorySaving ? 'Adding...' : 'Add'}
                      </button>
                    </div>
                    {categoryError && <p className="text-xs text-destructive">{categoryError}</p>}
                    <div className="max-h-32 overflow-auto space-y-1">
                      {categories.map((category) => (
                        <div key={category.id} className="flex items-center justify-between text-xs rounded-lg border border-border px-2.5 py-1.5 bg-card">
                          <span className="font-medium text-foreground">{category.name}</span>
                          <button
                            type="button"
                            onClick={() => removeCategory(category)}
                            className="p-1 rounded hover:bg-destructive/10 text-muted-foreground hover:text-destructive"
                            title="Delete category"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      ))}
                      {categories.length === 0 && (
                        <p className="text-xs text-muted-foreground">No categories yet.</p>
                      )}
                    </div>
                  </div>
                )}

                <div className="col-span-2">
                  <label className="flex items-center gap-3 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={form.isActive}
                      onChange={(e) => setForm((prev) => ({ ...prev, isActive: e.target.checked }))}
                      className="w-4 h-4 rounded border border-border bg-background text-primary focus:ring-primary/50"
                    />
                    <span className="text-sm font-semibold text-foreground">Product is Active</span>
                  </label>
                </div>
              </div>
              <div className="p-5 border-t border-border flex gap-3 justify-end">
                <button
                  onClick={() => setShowModal(false)}
                  className="px-4 py-2 rounded-lg border border-border text-sm font-semibold hover:bg-muted transition-colors"
                >
                  Cancel
                </button>
                <button
                  onClick={saveProduct}
                  className="px-5 py-2 rounded-lg bg-primary text-primary-foreground text-sm font-bold shadow-lg shadow-primary/25 hover:brightness-110 transition-all"
                >
                  {editProduct ? 'Save Changes' : 'Add Product'}
                </button>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
