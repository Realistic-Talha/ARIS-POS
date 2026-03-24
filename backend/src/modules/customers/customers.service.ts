import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../../prisma/prisma.service';

@Injectable()
export class CustomersService {
	constructor(private readonly prisma: PrismaService) {}

	async create(data: any) {
		return this.prisma.customer.create({
			data: {
				name: data.name,
				phone: data.phone || null,
				companyName: data.companyName || null,
				address: data.address || null,
			},
		});
	}

	async findAll() {
		const customers = await this.prisma.customer.findMany({
			orderBy: { createdAt: 'desc' },
			include: {
				_count: { select: { sales: true } },
			},
		});

		const salesAgg = await this.prisma.sale.groupBy({
			by: ['customerId'],
			_sum: { totalAmount: true },
			_max: { date: true },
		});

		const salesMap = new Map(
			salesAgg
				.filter((row) => row.customerId)
				.map((row) => [row.customerId as string, row]),
		);

		return customers.map((customer) => {
			const agg = salesMap.get(customer.id);
			const totalPurchases = Number(agg?._sum.totalAmount ?? 0);

			return {
				...customer,
				totalPurchases,
				totalSales: customer._count.sales,
				lastPurchaseDate: agg?._max.date ?? null,
			};
		});
	}

	async findOne(id: string) {
		const customer = await this.prisma.customer.findUnique({
			where: { id },
			include: {
				sales: {
					include: { items: true },
					orderBy: { date: 'desc' },
				},
				payments: {
					orderBy: { date: 'desc' },
				},
			},
		});

		if (!customer) {
			throw new NotFoundException('Customer not found');
		}

		const totalPurchases = customer.sales.reduce(
			(sum, sale) => sum + Number(sale.totalAmount),
			0,
		);

		return {
			...customer,
			totalPurchases,
		};
	}

	async getHistory(id: string) {
		await this.ensureCustomerExists(id);

		// Fetch all sales, payments, and deliveries for the customer
		const [sales, payments, deliveries] = await Promise.all([
			this.prisma.sale.findMany({
				where: { customerId: id },
				orderBy: { date: 'desc' },
			}),
			this.prisma.payment.findMany({
				where: { customerId: id },
				orderBy: { date: 'desc' },
			}),
			this.prisma.delivery.findMany({
				where: { customerId: id },
				orderBy: { date: 'desc' },
			}),
		]);

		// Map all events to a unified format
		const events = [
			...sales.map((s: any) => ({
				type: 'sale',
				id: s.id,
				date: s.date,
				amount: Number(s.totalAmount),
				details: s,
			})),
			...payments.map((p: any) => ({
				type: 'payment',
				id: p.id,
				date: p.date,
				amount: Number(p.amount),
				details: p,
			})),
			...deliveries.map((d: any) => ({
				type: 'delivery',
				id: d.id,
				date: d.date,
				amount: Number(d.deliveryCharge ?? 0),
				details: d,
			})),
		];

		// Sort all events by date descending
		events.sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime());

		return events;
	}

	async update(id: string, data: any) {
		return this.prisma.customer.update({
			where: { id },
			data: {
				name: data.name,
				phone: data.phone,
				companyName: data.companyName,
				address: data.address,
			},
		});
	}

	async remove(id: string) {
		return this.prisma.customer.delete({ where: { id } });
	}

	async getPurchases(id: string) {
		await this.ensureCustomerExists(id);

		return this.prisma.sale.findMany({
			where: { customerId: id },
			include: {
				items: true,
			},
			orderBy: { date: 'desc' },
		});
	}

	async getPayments(id: string) {
		await this.ensureCustomerExists(id);

		return this.prisma.payment.findMany({
			where: { customerId: id },
			orderBy: { date: 'desc' },
		});
	}

	async getRecentPayments(limit = 20) {
		return this.prisma.payment.findMany({
			include: {
				customer: {
					select: { id: true, name: true },
				},
			},
			orderBy: { date: 'desc' },
			take: limit,
		});
	}

	async recordPayment(id: string, data: any) {
		const amount = Number(data.amount ?? 0);
		if (!Number.isFinite(amount) || amount <= 0) {
			throw new BadRequestException('Payment amount must be greater than zero');
		}

		return this.prisma.$transaction(async (tx) => {
			const customer = await tx.customer.findUnique({ where: { id } });
			if (!customer) {
				throw new NotFoundException('Customer not found');
			}

			const nextBalance = Math.max(0, Number(customer.creditBalance) - amount);

			const payment = await tx.payment.create({
				data: {
					customerId: id,
					amount: new Prisma.Decimal(amount),
					notes: data.notes || null,
					date: data.date ? new Date(data.date) : new Date(),
				},
			});

			await tx.customer.update({
				where: { id },
				data: {
					creditBalance: new Prisma.Decimal(nextBalance),
				},
			});

			return payment;
		});
	}

	private async ensureCustomerExists(id: string) {
		const exists = await this.prisma.customer.findUnique({
			where: { id },
			select: { id: true },
		});
		if (!exists) {
			throw new NotFoundException('Customer not found');
		}
	}
}
