import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { DeliveryStatus, Prisma } from '@prisma/client';
import { PrismaService } from '../../prisma/prisma.service';

@Injectable()
export class DeliveriesService {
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

	private toNonNegativeNumber(value: unknown, field: string) {
		const numeric = this.toFiniteNumber(value, field);
		if (numeric < 0) {
			throw new BadRequestException(`${field} cannot be negative`);
		}
		return numeric;
	}

	private async ensureRefs(customerId?: string, productId?: string) {
		if (customerId) {
			const customer = await this.prisma.customer.findUnique({
				where: { id: customerId },
				select: { id: true },
			});
			if (!customer) {
				throw new NotFoundException('Customer not found');
			}
		}

		if (productId) {
			const product = await this.prisma.product.findUnique({
				where: { id: productId },
				select: { id: true },
			});
			if (!product) {
				throw new NotFoundException('Product not found');
			}
		}
	}

	async create(data: any) {
		if (!data?.customerId || !data?.productId) {
			throw new BadRequestException('customerId and productId are required');
		}
		if (!data?.address?.trim()) {
			throw new BadRequestException('address is required');
		}

		const quantity = this.toPositiveNumber(data.quantity, 'quantity');
		const deliveryCharge = this.toNonNegativeNumber(data.deliveryCharge ?? 0, 'deliveryCharge');
		await this.ensureRefs(data.customerId, data.productId);

		return this.prisma.delivery.create({
			data: {
				customerId: data.customerId,
				productId: data.productId,
				quantity,
				address: data.address,
				deliveryCharge: new Prisma.Decimal(deliveryCharge),
				status: (data.status as DeliveryStatus) ?? DeliveryStatus.PENDING,
				date: data.date ? new Date(data.date) : new Date(),
			},
			include: {
				customer: true,
				product: true,
			},
		});
	}

	async findAll() {
		return this.prisma.delivery.findMany({
			include: {
				customer: true,
				product: true,
			},
			orderBy: { date: 'desc' },
		});
	}

	async findOne(id: string) {
		const delivery = await this.prisma.delivery.findUnique({
			where: { id },
			include: {
				customer: true,
				product: true,
			},
		});

		if (!delivery) {
			throw new NotFoundException('Delivery not found');
		}

		return delivery;
	}

	async update(id: string, data: any) {
		if (data.customerId || data.productId) {
			await this.ensureRefs(data.customerId, data.productId);
		}

		return this.prisma.delivery.update({
			where: { id },
			data: {
				customerId: data.customerId,
				productId: data.productId,
				quantity:
					data.quantity != null
						? this.toPositiveNumber(data.quantity, 'quantity')
						: undefined,
				address: data.address,
				deliveryCharge:
					data.deliveryCharge != null
						? new Prisma.Decimal(this.toNonNegativeNumber(data.deliveryCharge, 'deliveryCharge'))
						: undefined,
				status: data.status,
				date: data.date ? new Date(data.date) : undefined,
			},
			include: {
				customer: true,
				product: true,
			},
		});
	}

	async updateStatus(id: string, status: DeliveryStatus) {
		return this.prisma.delivery.update({
			where: { id },
			data: { status },
			include: {
				customer: true,
				product: true,
			},
		});
	}

	async remove(id: string) {
		return this.prisma.delivery.delete({ where: { id } });
	}
}
