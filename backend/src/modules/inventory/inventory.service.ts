import { Injectable, NotFoundException } from '@nestjs/common';
import { InventoryType } from '@prisma/client';
import { PrismaService } from '../../prisma/prisma.service';

@Injectable()
export class InventoryService {
  constructor(private prisma: PrismaService) {}

  async adjustStock(data: any) {
    const productId = data.productId ?? data.product?.connect?.id;
    if (!productId) {
      throw new NotFoundException('Product is required');
    }

    return this.prisma.$transaction(async (tx: any) => {
      // Create log
      const log = await tx.inventoryLog.create({
        data: {
          productId,
          type: data.type as InventoryType,
          quantity: Number(data.quantity),
          notes: data.notes || null,
        },
      });
      
      // We must adjust the product stock based on the quantity and type
      const product = await tx.product.findUnique({
         where: { id: productId }
      });
      if (!product) throw new NotFoundException('Product not found');
      
      let newStock = product.currentStock;
      const type = data.type;
      
      if (type === 'PURCHASE') {
         newStock += data.quantity;
      } else if (type === 'SALE' || type === 'DAMAGE') {
         newStock -= data.quantity;
      } else if (type === 'ADJUSTMENT') {
         newStock += data.quantity; // Positive or negative arbitrary adjustment
      }
      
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
