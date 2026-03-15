import { Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../../prisma/prisma.service';

@Injectable()
export class SuppliersService {
	constructor(private readonly prisma: PrismaService) {}

	async create(data: any) {
		return this.prisma.supplier.create({
			data: {
				name: data.name,
				phone: data.phone || null,
				address: data.address || null,
				productsSupplied: data.productsSupplied || null,
				notes: data.notes || null,
			},
		});
	}

	async findAll() {
		const suppliers = await this.prisma.supplier.findMany({
			orderBy: { createdAt: 'desc' },
			include: {
				_count: { select: { purchases: true } },
				purchases: {
					select: { totalAmount: true },
				},
			},
		});

		return suppliers.map((supplier) => ({
			...supplier,
			totalOrders: supplier._count.purchases,
			outstanding: supplier.purchases.reduce(
				(sum, purchase) => sum + Number(purchase.totalAmount),
				0,
			),
		}));
	}

	async findOne(id: string) {
		const supplier = await this.prisma.supplier.findUnique({
			where: { id },
			include: {
				purchases: {
					include: {
						items: {
							include: { product: true },
						},
					},
					orderBy: { date: 'desc' },
				},
			},
		});

		if (!supplier) {
			throw new NotFoundException('Supplier not found');
		}

		return supplier;
	}

	async update(id: string, data: any) {
		return this.prisma.supplier.update({
			where: { id },
			data: {
				name: data.name,
				phone: data.phone,
				address: data.address,
				productsSupplied: data.productsSupplied,
				notes: data.notes,
			},
		});
	}

	async remove(id: string) {
		return this.prisma.supplier.delete({ where: { id } });
	}
}
