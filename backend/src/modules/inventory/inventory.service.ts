import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { InventoryType } from '@prisma/client';
import { PrismaService } from '../../prisma/prisma.service';

@Injectable()
export class InventoryService {
  constructor(private prisma: PrismaService) {}

  private toFiniteNumber(value: unknown, field: string) {
    const numeric = Number(value);
    if (!Number.isFinite(numeric)) {
      throw new BadRequestException(`${field} must be a valid number`);
    }
    return numeric;
  }

  async adjustStock(data: any) {
    const productId = data.productId ?? data.product?.connect?.id;
    if (!productId) {
      throw new NotFoundException('Product is required');
    }

    if (!data?.type || !Object.values(InventoryType).includes(data.type)) {
      throw new BadRequestException('type is invalid');
    }

    const quantity = this.toFiniteNumber(data.quantity, 'quantity');
    if (data.type !== InventoryType.ADJUSTMENT && quantity <= 0) {
      throw new BadRequestException('quantity must be greater than zero');
    }
    if (data.type === InventoryType.ADJUSTMENT && quantity === 0) {
      throw new BadRequestException('adjustment quantity cannot be zero');
    }

    return this.prisma.$transaction(async (tx: any) => {
      const product = await tx.product.findUnique({
         where: { id: productId }
      });
      if (!product) throw new NotFoundException('Product not found');

      let newStock = product.currentStock;
      const type = data.type as InventoryType;
      
      if (type === InventoryType.PURCHASE) {
         newStock += quantity;
      } else if (type === InventoryType.SALE || type === InventoryType.DAMAGE) {
         newStock -= quantity;
      } else if (type === InventoryType.ADJUSTMENT) {
         newStock += quantity;
      }

      if (newStock < 0) {
        throw new BadRequestException('Resulting stock cannot be negative');
      }

      const log = await tx.inventoryLog.create({
        data: {
          productId,
          type,
          quantity,
          notes: data.notes || null,
        },
      });
      
      await tx.product.update({
        where: { id: product.id },
        data: { currentStock: newStock }
      });
      
      return log;
    });
  }

  async findAllLogs() {
    return this.prisma.inventoryLog.findMany({
      include: { product: true },
      orderBy: { date: 'desc' }
    });
  }

  async findItems() {
    const products = await this.prisma.product.findMany({
      include: {
        category: true,
      },
      orderBy: { name: 'asc' },
    });

    return products.map((product) => ({
      id: product.id,
      name: product.name,
      category: product.category.name,
      currentStock: Number(product.currentStock),
      minStock: Number(product.minStockLevel),
      unit: product.unitType,
      value: Number(product.currentStock) * Number(product.costPrice),
    }));
  }
}
