import { Injectable } from '@nestjs/common';
import { PrismaService } from '../../prisma/prisma.service';

@Injectable()
export class DashboardService {
	constructor(private readonly prisma: PrismaService) {}
	private overviewCache: { expiresAt: number; value: any } | null = null;

	async getOverview() {
		if (this.overviewCache && this.overviewCache.expiresAt > Date.now()) {
			return this.overviewCache.value;
		}

		const now = new Date();
		const startOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate());
		const startOfMonth = new Date(now.getFullYear(), now.getMonth(), 1);
		const sevenDaysAgo = new Date(startOfToday);
		sevenDaysAgo.setDate(sevenDaysAgo.getDate() - 6);

		const [
			todaySales,
			monthSales,
			inventoryValue,
			pendingCredit,
			products,
			recentSales,
			weeklySales,
			topProducts,
		] = await Promise.all([
			this.prisma.sale.findMany({
				where: { date: { gte: startOfToday } },
				select: { totalAmount: true, subtotal: true },
			}),
			this.prisma.sale.findMany({
				where: { date: { gte: startOfMonth } },
				select: { totalAmount: true, subtotal: true },
			}),
			this.prisma.product.findMany({ select: { currentStock: true, costPrice: true } }),
			this.prisma.customer.aggregate({ _sum: { creditBalance: true } }),
			this.prisma.product.findMany({
				select: { id: true, name: true, currentStock: true, minStockLevel: true, unitType: true },
			}),
			this.prisma.sale.findMany({
				select: {
					id: true,
					totalAmount: true,
					paymentMethod: true,
					date: true,
					customer: { select: { name: true } },
					_count: { select: { items: true } },
				},
				orderBy: { date: 'desc' },
				take: 5,
			}),
			this.prisma.sale.findMany({
				where: { date: { gte: sevenDaysAgo } },
				select: { date: true, totalAmount: true, subtotal: true },
			}),
			this.prisma.saleItem.groupBy({
				by: ['productId'],
				_sum: { quantity: true, price: true },
				orderBy: { _sum: { quantity: 'desc' } },
				take: 5,
			}),
		]);

		const todayRevenue = todaySales.reduce(
			(sum, sale) => sum + Number(sale.totalAmount),
			0,
		);
		const todayProfit = todaySales.reduce(
			(sum, sale) => sum + Number(sale.totalAmount) - Number(sale.subtotal),
			0,
		);

		const monthlyRevenue = monthSales.reduce(
			(sum, sale) => sum + Number(sale.totalAmount),
			0,
		);

		const totalInventoryValue = inventoryValue.reduce(
			(sum, item) => sum + Number(item.currentStock) * Number(item.costPrice),
			0,
		);

		const topProductIds = topProducts.map((item) => item.productId);
		const topProductEntities = topProductIds.length
			? await this.prisma.product.findMany({ where: { id: { in: topProductIds } } })
			: [];

		const topProductMap = new Map(topProductEntities.map((p) => [p.id, p]));

		const lowStockItems = products
			.filter((item) => Number(item.currentStock) <= Number(item.minStockLevel))
			.sort((a, b) => Number(a.currentStock) - Number(b.currentStock))
			.slice(0, 5);

		const payload = {
			stats: {
				todayRevenue,
				todayProfit,
				inventoryValue: totalInventoryValue,
				pendingCredit: Number(pendingCredit._sum.creditBalance ?? 0),
				monthlyRevenue,
			},
			recentSales: recentSales.map((sale) => ({
				id: sale.id,
				customer: sale.customer?.name ?? 'Walk-in Customer',
				amount: Number(sale.totalAmount),
				paymentMethod: sale.paymentMethod,
				time: sale.date,
				items: sale._count.items,
			})),
			weeklySales,
			lowStockItems: lowStockItems.map((item) => ({
				id: item.id,
				name: item.name,
				stock: Number(item.currentStock),
				unit: item.unitType,
				minStock: Number(item.minStockLevel),
			})),
			topProducts: topProducts.map((entry) => {
				const product = topProductMap.get(entry.productId);
				return {
					id: entry.productId,
					name: product?.name ?? 'Unknown',
					sold: Number(entry._sum.quantity ?? 0),
					revenue: Number(entry._sum.price ?? 0),
				};
			}),
		};

		this.overviewCache = {
			expiresAt: Date.now() + 15000,
			value: payload,
		};

		return payload;
	}
}
