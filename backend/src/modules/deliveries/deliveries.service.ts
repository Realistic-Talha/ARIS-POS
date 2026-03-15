import { Injectable, NotFoundException } from '@nestjs/common';
import { DeliveryStatus, Prisma } from '@prisma/client';
import { PrismaService } from '../../prisma/prisma.service';

@Injectable()
export class DeliveriesService {
	constructor(private readonly prisma: PrismaService) {}

	async create(data: any) {
		return this.prisma.delivery.create({
			data: {
				customerId: data.customerId,
				productId: data.productId,
				quantity: Number(data.quantity),
				address: data.address,
				deliveryCharge: new Prisma.Decimal(Number(data.deliveryCharge ?? 0)),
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
		return this.prisma.delivery.update({
			where: { id },
			data: {
				customerId: data.customerId,
				productId: data.productId,
				quantity: data.quantity != null ? Number(data.quantity) : undefined,
				address: data.address,
				deliveryCharge:
					data.deliveryCharge != null
						? new Prisma.Decimal(Number(data.deliveryCharge))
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
