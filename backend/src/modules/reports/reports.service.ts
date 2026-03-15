import { Injectable } from '@nestjs/common';
import { PrismaService } from '../../prisma/prisma.service';

@Injectable()
export class ReportsService {
	constructor(private readonly prisma: PrismaService) {}

	async getSummary() {
		const now = new Date();
		const startOfMonth = new Date(now.getFullYear(), now.getMonth(), 1);
		const startOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate());
		const last7Days = new Date(startOfToday);
		last7Days.setDate(last7Days.getDate() - 6);

		const [sales, products, expenses] = await Promise.all([
			this.prisma.sale.findMany({
				include: { items: true },
				where: { date: { gte: new Date(now.getFullYear(), now.getMonth() - 6, 1) } },
				orderBy: { date: 'asc' },
			}),
			this.prisma.product.findMany({
				select: { id: true, name: true, currentStock: true, costPrice: true },
			}),
			this.prisma.expense.findMany({ where: { date: { gte: startOfMonth } } }),
		]);

		const salesByDay = new Map<string, { sales: number; profit: number }>();
		for (const sale of sales.filter((s) => s.date >= last7Days)) {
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
		for (const sale of sales) {
			const key = sale.date.toLocaleDateString('en-GB', { month: 'short' });
			const current = salesByMonth.get(key) ?? { revenue: 0, profit: 0 };
			current.revenue += Number(sale.totalAmount);
			current.profit += Number(sale.totalAmount) - Number(sale.subtotal);
			salesByMonth.set(key, current);
		}

		const topProductAgg = await this.prisma.saleItem.groupBy({
			by: ['productId'],
			_sum: { quantity: true, price: true },
			orderBy: { _sum: { quantity: 'desc' } },
			take: 5,
		});
		const productMap = new Map(products.map((p) => [p.id, p.name]));

		const creditSales = sales.filter((s) => s.paymentMethod === 'CREDIT').length;
		const bankSales = sales.filter((s) => s.paymentMethod === 'BANK_TRANSFER').length;
		const cashSales = sales.filter((s) => s.paymentMethod === 'CASH').length;
		const totalPayments = Math.max(1, creditSales + bankSales + cashSales);

		const monthSales = sales.filter((sale) => sale.date >= startOfMonth);
		const monthRevenue = monthSales.reduce((sum, sale) => sum + Number(sale.totalAmount), 0);
		const monthProfit = monthSales.reduce(
			(sum, sale) => sum + Number(sale.totalAmount) - Number(sale.subtotal),
			0,
		);

		const inventoryValue = products.reduce(
			(sum, product) => sum + Number(product.currentStock) * Number(product.costPrice),
			0,
		);
		const monthTransactions = monthSales.length;
		const monthExpenses = expenses.reduce((sum, expense) => sum + Number(expense.amount), 0);

		return {
			kpis: {
				monthRevenue,
				monthProfit,
				monthTransactions,
				inventoryValue,
				monthExpenses,
			},
			dailySales: Array.from(salesByDay.entries()).map(([day, value]) => ({ day, ...value })),
			monthlyRevenue: Array.from(salesByMonth.entries()).map(([month, value]) => ({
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
	}
}
