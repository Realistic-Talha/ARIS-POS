import { PrismaClient, Prisma, PaymentMethod, Role, UnitType, PurchaseStatus, SaleStatus, InventoryType, DeliveryStatus, ExpenseCategory } from '@prisma/client';

const prisma = new PrismaClient();

const appSettings = {
  store: {
    storeName: 'Al-Rajput Iron Store',
    ownerName: 'M. Rajput',
    phoneNumber: '0300-0000000',
    emailAddress: 'store@alrajput.com',
    ntnNumber: '1234567-8',
    city: 'Lahore',
    address: 'Main Bazar, Near Faisal Town, Lahore, Punjab',
    invoiceFooterNote: 'Thank you for your business! Returns accepted within 7 days.',
  },
  notifications: {
    lowStockAlerts: true,
    newSaleNotification: false,
    creditReminders: true,
    dailySalesSummary: true,
    purchaseReminders: false,
  },
  appearance: {
    darkMode: false,
    primaryColor: '#3b82f6',
    fontSize: 'Medium',
  },
  security: {
    requirePinForPos: true,
    autoLockAfterInactivity: true,
  },
};

const daysAgo = (days: number) => new Date(Date.now() - days * 24 * 60 * 60 * 1000);

async function clearDatabase() {
  await prisma.saleItem.deleteMany();
  await prisma.purchaseItem.deleteMany();
  await prisma.payment.deleteMany();
  await prisma.delivery.deleteMany();
  await prisma.inventoryLog.deleteMany();
  await prisma.sale.deleteMany();
  await prisma.purchase.deleteMany();
  await prisma.expense.deleteMany();
  await prisma.product.deleteMany();
  await prisma.customer.deleteMany();
  await prisma.supplier.deleteMany();
  await prisma.category.deleteMany();
  await prisma.user.deleteMany();
  await prisma.setting.deleteMany();
}

async function main() {
  await clearDatabase();

  await prisma.user.createMany({
    data: [
      {
        name: 'M. Rajput',
        email: 'admin@alrajput.com',
        password: 'admin123',
        role: Role.ADMIN,
      },
      {
        name: 'Asif Khan',
        email: 'cashier@alrajput.com',
        password: 'cashier123',
        role: Role.USER,
      },
    ],
  });

  const [cement, steel, bricks, sand, tiles, pipes] = await Promise.all([
    prisma.category.create({ data: { name: 'Cement' } }),
    prisma.category.create({ data: { name: 'Steel' } }),
    prisma.category.create({ data: { name: 'Bricks' } }),
    prisma.category.create({ data: { name: 'Sand' } }),
    prisma.category.create({ data: { name: 'Tiles' } }),
    prisma.category.create({ data: { name: 'Pipes' } }),
  ]);

  const [pakCem, ittehadSteel, royalBricks] = await Promise.all([
    prisma.supplier.create({
      data: {
        name: 'PakCem Distributors',
        phone: '0301-5550001',
        address: 'Multan Road, Lahore',
        productsSupplied: 'Cement, Sand',
        notes: 'Weekly credit cycle available',
      },
    }),
    prisma.supplier.create({
      data: {
        name: 'Ittehad Steel Traders',
        phone: '0302-5550002',
        address: 'Badami Bagh, Lahore',
        productsSupplied: 'Steel Bars, Binding Wire',
      },
    }),
    prisma.supplier.create({
      data: {
        name: 'Royal Bricks Co.',
        phone: '0303-5550003',
        address: 'Raiwind Road, Lahore',
        productsSupplied: 'Bricks, Tiles',
      },
    }),
  ]);

  const products = await Promise.all([
    prisma.product.create({
      data: {
        name: 'Bestway Cement 50kg',
        categoryId: cement.id,
        unitType: UnitType.BAG,
        costPrice: new Prisma.Decimal(1220),
        sellingPrice: new Prisma.Decimal(1290),
        currentStock: 165,
        minStockLevel: 60,
        supplierId: pakCem.id,
      },
    }),
    prisma.product.create({
      data: {
        name: 'Mughal Steel Bar 60 Grade',
        categoryId: steel.id,
        unitType: UnitType.KILOGRAM,
        costPrice: new Prisma.Decimal(258),
        sellingPrice: new Prisma.Decimal(272),
        currentStock: 2400,
        minStockLevel: 900,
        supplierId: ittehadSteel.id,
      },
    }),
    prisma.product.create({
      data: {
        name: 'Awwal Brick',
        categoryId: bricks.id,
        unitType: UnitType.PIECE,
        costPrice: new Prisma.Decimal(14.2),
        sellingPrice: new Prisma.Decimal(16),
        currentStock: 5200,
        minStockLevel: 2000,
        supplierId: royalBricks.id,
      },
    }),
    prisma.product.create({
      data: {
        name: 'Chenab Sand',
        categoryId: sand.id,
        unitType: UnitType.CUBIC_FEET,
        costPrice: new Prisma.Decimal(58),
        sellingPrice: new Prisma.Decimal(66),
        currentStock: 980,
        minStockLevel: 450,
        supplierId: pakCem.id,
      },
    }),
    prisma.product.create({
      data: {
        name: 'Master Tile 24x24',
        categoryId: tiles.id,
        unitType: UnitType.PIECE,
        costPrice: new Prisma.Decimal(175),
        sellingPrice: new Prisma.Decimal(205),
        currentStock: 760,
        minStockLevel: 320,
        supplierId: royalBricks.id,
      },
    }),
    prisma.product.create({
      data: {
        name: 'PVC Pipe 1 inch',
        categoryId: pipes.id,
        unitType: UnitType.METER,
        costPrice: new Prisma.Decimal(115),
        sellingPrice: new Prisma.Decimal(138),
        currentStock: 430,
        minStockLevel: 180,
      },
    }),
  ]);

  const [ahmadBuilders, usmanContractor, fazalHardware] = await Promise.all([
    prisma.customer.create({
      data: {
        name: 'Ahmad Builders',
        phone: '0311-2223301',
        companyName: 'Ahmad Builders Pvt',
        address: 'Johar Town, Lahore',
        creditBalance: new Prisma.Decimal(78500),
      },
    }),
    prisma.customer.create({
      data: {
        name: 'Usman Contractor',
        phone: '0311-2223302',
        address: 'Wapda Town, Lahore',
        creditBalance: new Prisma.Decimal(19400),
      },
    }),
    prisma.customer.create({
      data: {
        name: 'Fazal Hardware',
        phone: '0311-2223303',
        companyName: 'Fazal Hardware & Paint',
        address: 'Township, Lahore',
        creditBalance: new Prisma.Decimal(0),
      },
    }),
  ]);

  const purchaseOne = await prisma.purchase.create({
    data: {
      supplierId: pakCem.id,
      totalAmount: new Prisma.Decimal(182000),
      date: daysAgo(6),
      status: PurchaseStatus.COMPLETED,
    },
  });

  const purchaseTwo = await prisma.purchase.create({
    data: {
      supplierId: ittehadSteel.id,
      totalAmount: new Prisma.Decimal(226000),
      date: daysAgo(3),
      status: PurchaseStatus.COMPLETED,
    },
  });

  await prisma.purchaseItem.createMany({
    data: [
      {
        purchaseId: purchaseOne.id,
        productId: products[0].id,
        quantity: 100,
        costPrice: new Prisma.Decimal(1220),
      },
      {
        purchaseId: purchaseOne.id,
        productId: products[3].id,
        quantity: 1200,
        costPrice: new Prisma.Decimal(58),
      },
      {
        purchaseId: purchaseTwo.id,
        productId: products[1].id,
        quantity: 800,
        costPrice: new Prisma.Decimal(258),
      },
    ],
  });

  const saleOne = await prisma.sale.create({
    data: {
      customerId: ahmadBuilders.id,
      subtotal: new Prisma.Decimal(90300),
      discount: new Prisma.Decimal(1800),
      totalAmount: new Prisma.Decimal(88500),
      paymentMethod: PaymentMethod.CREDIT,
      date: daysAgo(2),
      status: SaleStatus.COMPLETED,
    },
  });

  const saleTwo = await prisma.sale.create({
    data: {
      customerId: usmanContractor.id,
      subtotal: new Prisma.Decimal(48200),
      discount: new Prisma.Decimal(700),
      totalAmount: new Prisma.Decimal(47500),
      paymentMethod: PaymentMethod.BANK_TRANSFER,
      date: daysAgo(1),
      status: SaleStatus.COMPLETED,
    },
  });

  const saleThree = await prisma.sale.create({
    data: {
      customerId: fazalHardware.id,
      subtotal: new Prisma.Decimal(23600),
      discount: new Prisma.Decimal(0),
      totalAmount: new Prisma.Decimal(23600),
      paymentMethod: PaymentMethod.CASH,
      date: daysAgo(0),
      status: SaleStatus.COMPLETED,
    },
  });

  await prisma.saleItem.createMany({
    data: [
      {
        saleId: saleOne.id,
        productId: products[0].id,
        quantity: 40,
        price: new Prisma.Decimal(1290),
      },
      {
        saleId: saleOne.id,
        productId: products[3].id,
        quantity: 420,
        price: new Prisma.Decimal(66),
      },
      {
        saleId: saleTwo.id,
        productId: products[1].id,
        quantity: 110,
        price: new Prisma.Decimal(272),
      },
      {
        saleId: saleTwo.id,
        productId: products[5].id,
        quantity: 130,
        price: new Prisma.Decimal(138),
      },
      {
        saleId: saleThree.id,
        productId: products[2].id,
        quantity: 900,
        price: new Prisma.Decimal(16),
      },
      {
        saleId: saleThree.id,
        productId: products[4].id,
        quantity: 45,
        price: new Prisma.Decimal(205),
      },
    ],
  });

  await prisma.payment.createMany({
    data: [
      {
        customerId: ahmadBuilders.id,
        amount: new Prisma.Decimal(25000),
        date: daysAgo(1),
        notes: 'Part payment against site material bill',
      },
      {
        customerId: usmanContractor.id,
        amount: new Prisma.Decimal(18000),
        date: daysAgo(0),
        notes: 'Bank transfer received',
      },
    ],
  });

  await prisma.delivery.createMany({
    data: [
      {
        customerId: ahmadBuilders.id,
        productId: products[0].id,
        quantity: 30,
        address: 'Plot 22, Block B, Johar Town, Lahore',
        deliveryCharge: new Prisma.Decimal(2500),
        status: DeliveryStatus.DELIVERED,
        date: daysAgo(1),
      },
      {
        customerId: usmanContractor.id,
        productId: products[1].id,
        quantity: 85,
        address: 'Street 14, Wapda Town, Lahore',
        deliveryCharge: new Prisma.Decimal(3200),
        status: DeliveryStatus.OUT_FOR_DELIVERY,
        date: daysAgo(0),
      },
    ],
  });

  await prisma.expense.createMany({
    data: [
      {
        category: ExpenseCategory.FUEL,
        amount: new Prisma.Decimal(9800),
        date: daysAgo(4),
        notes: 'Loader and delivery fuel expense',
      },
      {
        category: ExpenseCategory.WAGES,
        amount: new Prisma.Decimal(21500),
        date: daysAgo(3),
        notes: 'Weekly labor wages',
      },
      {
        category: ExpenseCategory.UTILITIES,
        amount: new Prisma.Decimal(7600),
        date: daysAgo(2),
        notes: 'Electricity and water bills',
      },
      {
        category: ExpenseCategory.MAINTENANCE,
        amount: new Prisma.Decimal(5400),
        date: daysAgo(1),
        notes: 'Shop shutter and rack maintenance',
      },
    ],
  });

  await prisma.inventoryLog.createMany({
    data: [
      {
        productId: products[0].id,
        type: InventoryType.PURCHASE,
        quantity: 100,
        notes: 'Stock received from PakCem',
        date: daysAgo(6),
      },
      {
        productId: products[1].id,
        type: InventoryType.PURCHASE,
        quantity: 800,
        notes: 'Steel stock received',
        date: daysAgo(3),
      },
      {
        productId: products[0].id,
        type: InventoryType.SALE,
        quantity: 40,
        notes: 'Sold in credit invoice',
        date: daysAgo(2),
      },
      {
        productId: products[3].id,
        type: InventoryType.SALE,
        quantity: 420,
        notes: 'Bulk sand sale for site',
        date: daysAgo(2),
      },
      {
        productId: products[2].id,
        type: InventoryType.SALE,
        quantity: 900,
        notes: 'Walk-in bulk sale',
        date: daysAgo(0),
      },
      {
        productId: products[5].id,
        type: InventoryType.ADJUSTMENT,
        quantity: 12,
        notes: 'Manual stock correction',
        date: daysAgo(1),
      },
    ],
  });

  await prisma.setting.create({
    data: {
      key: 'app_settings',
      value: JSON.stringify(appSettings),
    },
  });

  console.log('Mock data seeded successfully.');
}

main()
  .catch((error) => {
    console.error('Seeding failed:', error);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
