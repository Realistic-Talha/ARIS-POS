import { Injectable } from '@nestjs/common';
import { PrismaService } from '../../prisma/prisma.service';

@Injectable()
export class ReportsService {
	constructor(private readonly prisma: PrismaService) {}
	private summaryCache: { expiresAt: number; value: any } | null = null;

	async getSummary() {
		if (this.summaryCache && this.summaryCache.expiresAt > Date.now()) {
			return this.summaryCache.value;
		}

		const now = new Date();
		const startOfMonth = new Date(now.getFullYear(), now.getMonth(), 1);
		const startOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate());
		const last7Days = new Date(startOfToday);
		last7Days.setDate(last7Days.getDate() - 6);

		const [sales, products, expenses, returns] = await Promise.all([
			this.prisma.sale.findMany({
				where: { date: { gte: new Date(now.getFullYear(), now.getMonth() - 6, 1) } },
				select: {
					date: true,
					totalAmount: true,
					subtotal: true,
					paymentMethod: true,
					status: true,
				},
			}),
			this.prisma.product.findMany({
				select: { id: true, name: true, currentStock: true, costPrice: true },
			}),
			this.prisma.expense.findMany({ where: { date: { gte: startOfMonth } } }),
			(this.prisma as any).return.findMany({
				where: { date: { gte: new Date(now.getFullYear(), now.getMonth() - 6, 1) } },
				select: {
					date: true,
					type: true,
					totalAmount: true,
					refundAmount: true,
				},
			}),
		]);

		const completedSales = sales.filter((sale) => sale.status === 'COMPLETED');

		const salesByDay = new Map<string, { sales: number; profit: number }>();
		for (const sale of completedSales.filter((s) => s.date >= last7Days)) {
			const key = sale.date.toLocaleDateString('en-GB', {
				day: '2-digit',
				month: 'short',
			});
			const current = salesByDay.get(key) ?? { sales: 0, profit: 0 };
			current.sales += Number(sale.totalAmount);
			current.profit += Number(sale.totalAmount) - Number(sale.subtotal);
			salesByDay.set(key, current);
		}

		const salesByMonth = new Map<string, { revenue: number; profit: number }>();
		for (const sale of completedSales) {
			const key = sale.date.toLocaleDateString('en-GB', { month: 'short' });
			const current = salesByMonth.get(key) ?? { revenue: 0, profit: 0 };
			current.revenue += Number(sale.totalAmount);
			current.profit += Number(sale.totalAmount) - Number(sale.subtotal);
			salesByMonth.set(key, current);
		}

		const returnsByMonth = new Map<
			string,
			{ saleReturns: number; purchaseReturns: number; refunds: number }
		>();
		for (const row of returns) {
			const key = row.date.toLocaleDateString('en-GB', { month: 'short' });
			const current = returnsByMonth.get(key) ?? {
				saleReturns: 0,
				purchaseReturns: 0,
				refunds: 0,
			};
			if (row.type === 'SALE_RETURN') {
				current.saleReturns += Number(row.totalAmount);
			} else {
				current.purchaseReturns += Number(row.totalAmount);
			}
			current.refunds += Number(row.refundAmount);
			returnsByMonth.set(key, current);
		}

		const topProductAgg = await this.prisma.saleItem.groupBy({
			by: ['productId'],
			_sum: { quantity: true, price: true },
			orderBy: { _sum: { quantity: 'desc' } },
			take: 5,
		});
		const productMap = new Map(products.map((p) => [p.id, p.name]));

		const creditSales = completedSales.filter((s) => s.paymentMethod === 'CREDIT').length;
		const bankSales = completedSales.filter((s) => s.paymentMethod === 'BANK_TRANSFER').length;
		const cashSales = completedSales.filter((s) => s.paymentMethod === 'CASH').length;
		const totalPayments = Math.max(1, creditSales + bankSales + cashSales);

		const monthSales = completedSales.filter((sale) => sale.date >= startOfMonth);
		const monthRevenue = monthSales.reduce((sum, sale) => sum + Number(sale.totalAmount), 0);
		const monthProfit = monthSales.reduce(
			(sum, sale) => sum + Number(sale.totalAmount) - Number(sale.subtotal),
			0,
		);
		const monthReturns = returns.filter((row: any) => row.date >= startOfMonth);
		const monthReturnsValue = monthReturns.reduce(
			(sum: number, row: any) => sum + Number(row.totalAmount),
			0,
		);
		const monthRefunds = monthReturns.reduce(
			(sum: number, row: any) => sum + Number(row.refundAmount),
			0,
		);

		const inventoryValue = products.reduce(
			(sum, product) => sum + Number(product.currentStock) * Number(product.costPrice),
			0,
		);
		const monthTransactions = monthSales.length;
		const monthExpenses = expenses.reduce((sum, expense) => sum + Number(expense.amount), 0);

		const payload = {
			kpis: {
				monthRevenue,
				monthProfit,
				monthTransactions,
				inventoryValue,
				monthExpenses,
				monthReturnsValue,
				monthRefunds,
				monthReturnsCount: monthReturns.length,
			},
			dailySales: Array.from(salesByDay.entries()).map(([day, value]) => ({ day, ...value })),
			monthlyRevenue: Array.from(salesByMonth.entries()).map(([month, value]) => ({
				month,
				...value,
			})),
			monthlyReturns: Array.from(returnsByMonth.entries()).map(([month, value]) => ({
				month,
				...value,
			})),
			topProducts: topProductAgg.map((item) => ({
				id: item.productId,
				name: productMap.get(item.productId) ?? 'Unknown',
				revenue: Number(item._sum.price ?? 0),
				units: Number(item._sum.quantity ?? 0),
			})),
			paymentMix: [
				{ name: 'Cash', value: Math.round((cashSales / totalPayments) * 100) },
				{ name: 'Credit', value: Math.round((creditSales / totalPayments) * 100) },
				{ name: 'Bank', value: Math.round((bankSales / totalPayments) * 100) },
			],
		};

		this.summaryCache = {
			expiresAt: Date.now() + 20000,
			value: payload,
		};

		return payload;
	}

	async getDailyLog(dateStr?: string, tzOffsetMinutesRaw?: string) {
		const now = new Date();
		const selected = dateStr ? new Date(`${dateStr}T00:00:00`) : now;
		const offsetMinutesParsed = Number(tzOffsetMinutesRaw);
		const tzOffsetMinutes = Number.isFinite(offsetMinutesParsed)
			? offsetMinutesParsed
			: selected.getTimezoneOffset();

		// Convert selected local-day midnight into UTC bounds using client timezone offset.
		const dayStartUtcMs = Date.UTC(
			selected.getFullYear(),
			selected.getMonth(),
			selected.getDate(),
			0,
			0,
			0,
			0,
		) + tzOffsetMinutes * 60_000;
		const dayEndUtcMs = dayStartUtcMs + 24 * 60 * 60 * 1000 - 1;
		const dayStart = new Date(dayStartUtcMs);
		const dayEnd = new Date(dayEndUtcMs);

		const [sales, purchases, expenses, deliveries, payments, returns] = await Promise.all([
			this.prisma.sale.findMany({
				where: { date: { gte: dayStart, lte: dayEnd } },
				include: {
					customer: true,
					items: { include: { product: true } },
				},
				orderBy: { date: 'asc' },
			}),
			this.prisma.purchase.findMany({
				where: { date: { gte: dayStart, lte: dayEnd } },
				include: {
					supplier: true,
					items: { include: { product: true } },
				},
				orderBy: { date: 'asc' },
			}),
			this.prisma.expense.findMany({
				where: { date: { gte: dayStart, lte: dayEnd } },
				orderBy: { date: 'asc' },
			}),
			this.prisma.delivery.findMany({
				where: { date: { gte: dayStart, lte: dayEnd } },
				include: { customer: true, product: true },
				orderBy: { date: 'asc' },
			}),
			this.prisma.payment.findMany({
				where: { date: { gte: dayStart, lte: dayEnd } },
				include: { customer: true },
				orderBy: { date: 'asc' },
			}),
			(this.prisma as any).return.findMany({
				where: { date: { gte: dayStart, lte: dayEnd } },
				include: {
					sale: { include: { customer: true } },
					purchase: { include: { supplier: true } },
					items: { include: { product: true } },
				},
				orderBy: { date: 'asc' },
			}),
		]);

		const completedSales = sales.filter((sale) => sale.status === 'COMPLETED');

		const grossRevenue = completedSales.reduce((sum, sale) => sum + Number(sale.totalAmount), 0);
		const totalDiscount = completedSales.reduce((sum, sale) => sum + Number(sale.discount), 0);
		const totalPurchases = purchases.reduce((sum, p) => sum + Number(p.totalAmount), 0);
		const totalExpenses = expenses.reduce((sum, e) => sum + Number(e.amount), 0);
		const totalPaymentsIn = payments.reduce((sum, p) => sum + Number(p.amount), 0);
		const totalReturns = returns.reduce((sum: number, row: any) => sum + Number(row.totalAmount), 0);
		const totalRefunds = returns.reduce((sum: number, row: any) => sum + Number(row.refundAmount), 0);
		const saleReturnRefunds = returns
			.filter((row: any) => row.type === 'SALE_RETURN')
			.reduce((sum: number, row: any) => sum + Number(row.refundAmount), 0);
		const purchaseReturnRefunds = returns
			.filter((row: any) => row.type === 'PURCHASE_RETURN')
			.reduce((sum: number, row: any) => sum + Number(row.refundAmount), 0);
		const totalRevenue = Math.max(0, grossRevenue - saleReturnRefunds);
		const cashRevenue = completedSales
			.filter((s) => s.paymentMethod === 'CASH')
			.reduce((sum, s) => sum + Number(s.totalAmount), 0);

		// Upsert the daily log summary in the database
		const summary = {
			totalRevenue,
			totalDiscount,
			totalPurchases,
			totalExpenses,
			totalPaymentsIn,
			totalReturns,
			totalRefunds,
			saleReturnRefunds,
			purchaseReturnRefunds,
			cashRevenue,
			netCashFlow:
				cashRevenue +
				totalPaymentsIn +
				purchaseReturnRefunds -
				totalPurchases -
				totalExpenses -
				saleReturnRefunds,
			salesCount: sales.length,
			purchasesCount: purchases.length,
			expensesCount: expenses.length,
			deliveriesCount: deliveries.length,
			returnsCount: returns.length,
		};
		return {
			date: dayStart.toISOString(),
			summary,
			sales: sales.map((sale) => ({
				id: sale.id,
				time: sale.date,
				customer: sale.customer?.name ?? 'Walk-in Customer',
				items: sale.items.map((item) => ({
					name: item.product.name,
					qty: Number(item.quantity),
					unit: item.product.unitType,
					price: Number(item.price),
				})),
				subtotal: Number(sale.subtotal),
				discount: Number(sale.discount),
				total: Number(sale.totalAmount),
				paymentMethod: sale.paymentMethod,
				status: sale.status,
			})),
			purchases: purchases.map((purchase) => ({
				id: purchase.id,
				time: purchase.date,
				supplier: purchase.supplier.name,
				items: purchase.items.map((item) => ({
					name: item.product.name,
					qty: Number(item.quantity),
					unit: item.product.unitType,
					costPrice: Number(item.costPrice),
				})),
				total: Number(purchase.totalAmount),
				status: purchase.status,
			})),
			expenses: expenses.map((expense) => ({
				id: expense.id,
				time: expense.date,
				category: expense.category,
				amount: Number(expense.amount),
				notes: expense.notes ?? '',
			})),
			deliveries: deliveries.map((delivery) => ({
				id: delivery.id,
				time: delivery.date,
				customer: delivery.customer.name,
				product: delivery.product.name,
				qty: Number(delivery.quantity),
				unit: delivery.product.unitType,
				charge: Number(delivery.deliveryCharge),
				status: delivery.status,
				address: delivery.address,
			})),
			payments: payments.map((payment) => ({
				id: payment.id,
				time: payment.date,
				customer: payment.customer.name,
				amount: Number(payment.amount),
				notes: payment.notes ?? '',
			})),
			returns: returns.map((row: any) => ({
				id: row.id,
				time: row.date,
				type: row.type,
				referenceId: row.type === 'SALE_RETURN' ? row.saleId : row.purchaseId,
				party:
					row.type === 'SALE_RETURN'
						? row.sale?.customer?.name ?? 'Walk-in Customer'
						: row.purchase?.supplier?.name ?? 'Unknown Supplier',
				totalAmount: Number(row.totalAmount),
				refundAmount: Number(row.refundAmount),
				notes: row.notes ?? '',
				items: row.items.map((item: any) => ({
					name: item.product?.name ?? item.productId,
					qty: Number(item.quantity),
					unit: item.product?.unitType ?? 'PIECE',
					unitPrice: Number(item.unitPrice),
				})),
			})),
		};
	}
}
