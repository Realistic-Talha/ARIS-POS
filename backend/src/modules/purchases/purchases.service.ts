import { BadRequestException, ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { InventoryType, Prisma, PurchaseStatus } from '@prisma/client';
import { PrismaService } from '../../prisma/prisma.service';

@Injectable()
export class PurchasesService {
	constructor(private readonly prisma: PrismaService) {}

	private toFiniteNumber(value: unknown, field: string) {
		const numeric = Number(value);
		if (!Number.isFinite(numeric)) {
			throw new BadRequestException(`${field} must be a valid number`);
		}
		return numeric;
	}

	private toPositiveNumber(value: unknown, field: string) {
		const numeric = this.toFiniteNumber(value, field);
		if (numeric <= 0) {
			throw new BadRequestException(`${field} must be greater than zero`);
		}
		return numeric;
	}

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

			const normalizedItems = items.map((item: any, index: number) => {
				if (!item?.productId) {
					throw new BadRequestException(`items[${index}].productId is required`);
				}

				return {
					productId: item.productId,
					quantity: this.toPositiveNumber(item.quantity, `items[${index}].quantity`),
					costPrice: this.toPositiveNumber(item.costPrice, `items[${index}].costPrice`),
				};
			});

			const consolidated = new Map<string, { quantity: number; costPrice: number }>();
			for (const item of normalizedItems) {
				const existing = consolidated.get(item.productId);
				if (!existing) {
					consolidated.set(item.productId, { quantity: item.quantity, costPrice: item.costPrice });
					continue;
				}

				const mergedQty = existing.quantity + item.quantity;
				const weightedCost =
					(existing.costPrice * existing.quantity + item.costPrice * item.quantity) / mergedQty;
				consolidated.set(item.productId, {
					quantity: mergedQty,
					costPrice: Number(weightedCost.toFixed(6)),
				});
			}

			const uniqueItems = Array.from(consolidated.entries()).map(([productId, value]) => ({
				productId,
				quantity: value.quantity,
				costPrice: value.costPrice,
			}));

			const existingProducts = await tx.product.findMany({
				where: { id: { in: uniqueItems.map((item) => item.productId) } },
				select: { id: true },
			});
			const existingProductIds = new Set(existingProducts.map((item) => item.id));
			for (const item of uniqueItems) {
				if (!existingProductIds.has(item.productId)) {
					throw new NotFoundException(`Product not found: ${item.productId}`);
				}
			}

			const computedTotal = uniqueItems.reduce(
				(sum, item) => sum + item.quantity * item.costPrice,
				0,
			);

			const status = (data.status as PurchaseStatus) ?? PurchaseStatus.COMPLETED;

			const purchase = await tx.purchase.create({
				data: {
					supplierId: data.supplierId,
					date: data.date ? new Date(data.date) : new Date(),
					status,
					totalAmount: new Prisma.Decimal(computedTotal),
					items: {
						create: uniqueItems.map((item) => ({
							productId: item.productId,
							quantity: item.quantity,
							costPrice: new Prisma.Decimal(item.costPrice),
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

			if (status === PurchaseStatus.COMPLETED) {
				for (const item of uniqueItems) {
					await tx.product.update({
						where: { id: item.productId },
						data: {
							currentStock: {
								increment: item.quantity,
							},
							costPrice: new Prisma.Decimal(item.costPrice),
						},
					});

					await tx.inventoryLog.create({
						data: {
							productId: item.productId,
							type: InventoryType.PURCHASE,
							quantity: item.quantity,
							notes: `Purchase ${purchase.id}`,
						},
					});
				}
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

	async updateStatus(id: string, nextStatus: PurchaseStatus) {
		if (!Object.values(PurchaseStatus).includes(nextStatus)) {
			throw new BadRequestException('Invalid purchase status');
		}

		return this.prisma.$transaction(async (tx) => {
			const purchase = await tx.purchase.findUnique({
				where: { id },
				include: {
					items: true,
					supplier: true,
				},
			});

			if (!purchase) {
				throw new NotFoundException('Purchase not found');
			}

			if (purchase.status === nextStatus) {
				return purchase;
			}

			const wasCompleted = purchase.status === PurchaseStatus.COMPLETED;
			const willBeCompleted = nextStatus === PurchaseStatus.COMPLETED;

			if (!wasCompleted && willBeCompleted) {
				for (const item of purchase.items) {
					await tx.product.update({
						where: { id: item.productId },
						data: {
							currentStock: {
								increment: Number(item.quantity),
							},
							costPrice: item.costPrice,
						},
					});

					await tx.inventoryLog.create({
						data: {
							productId: item.productId,
							type: InventoryType.PURCHASE,
							quantity: Number(item.quantity),
							notes: `Purchase ${purchase.id} status changed to COMPLETED`,
						},
					});
				}
			}

			if (wasCompleted && !willBeCompleted) {
				for (const item of purchase.items) {
					const updated = await tx.product.updateMany({
						where: {
							id: item.productId,
							currentStock: {
								gte: Number(item.quantity),
							},
						},
						data: {
							currentStock: {
								decrement: Number(item.quantity),
							},
						},
					});

					if (updated.count === 0) {
						const product = await tx.product.findUnique({
							where: { id: item.productId },
							select: { name: true, currentStock: true },
						});
						throw new ConflictException(
							`Cannot revert completed purchase because stock for ${product?.name ?? item.productId} is insufficient. Available: ${Number(product?.currentStock ?? 0)}, required rollback: ${Number(item.quantity)}`,
						);
					}

					await tx.inventoryLog.create({
						data: {
							productId: item.productId,
							type: InventoryType.ADJUSTMENT,
							quantity: Number(item.quantity),
							notes: `Purchase ${purchase.id} reverted from COMPLETED`,
						},
					});
				}
			}

			return tx.purchase.update({
				where: { id: purchase.id },
				data: { status: nextStatus },
				include: {
					supplier: true,
					items: {
						include: { product: true },
					},
				},
			});
		});
	}
}
