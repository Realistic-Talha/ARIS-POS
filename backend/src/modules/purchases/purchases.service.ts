import { Injectable, NotFoundException } from '@nestjs/common';
import { InventoryType, Prisma, PurchaseStatus } from '@prisma/client';
import { PrismaService } from '../../prisma/prisma.service';

@Injectable()
export class PurchasesService {
	constructor(private readonly prisma: PrismaService) {}

	async create(data: any) {
		const items = Array.isArray(data.items) ? data.items : [];
		if (!items.length) {
			throw new NotFoundException('Purchase must include at least one item');
		}

		return this.prisma.$transaction(async (tx) => {
			const supplier = await tx.supplier.findUnique({
				where: { id: data.supplierId },
				select: { id: true },
			});

			if (!supplier) {
				throw new NotFoundException('Supplier not found');
			}

			const computedTotal = items.reduce(
				(sum: number, item: any) => sum + Number(item.quantity) * Number(item.costPrice),
				0,
			);

			const purchase = await tx.purchase.create({
				data: {
					supplierId: data.supplierId,
					date: data.date ? new Date(data.date) : new Date(),
					status: data.status ?? PurchaseStatus.COMPLETED,
					totalAmount: new Prisma.Decimal(computedTotal),
					items: {
						create: items.map((item: any) => ({
							productId: item.productId,
							quantity: Number(item.quantity),
							costPrice: new Prisma.Decimal(Number(item.costPrice)),
						})),
					},
				},
				include: {
					supplier: true,
					items: {
						include: { product: true },
					},
				},
			});

			for (const item of items) {
				await tx.product.update({
					where: { id: item.productId },
					data: {
						currentStock: {
							increment: Number(item.quantity),
						},
						costPrice: new Prisma.Decimal(Number(item.costPrice)),
					},
				});

				await tx.inventoryLog.create({
					data: {
						productId: item.productId,
						type: InventoryType.PURCHASE,
						quantity: Number(item.quantity),
						notes: `Purchase ${purchase.id}`,
					},
				});
			}

			return purchase;
		});
	}

	async findAll() {
		return this.prisma.purchase.findMany({
			include: {
				supplier: true,
				items: {
					include: { product: true },
				},
			},
			orderBy: { date: 'desc' },
		});
	}

	async findOne(id: string) {
		const purchase = await this.prisma.purchase.findUnique({
			where: { id },
			include: {
				supplier: true,
				items: {
					include: { product: true },
				},
			},
		});

		if (!purchase) {
			throw new NotFoundException('Purchase not found');
		}

		return purchase;
	}
}
