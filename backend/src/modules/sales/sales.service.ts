import { Injectable, NotFoundException } from '@nestjs/common';
import { InventoryType, PaymentMethod, Prisma, UnitType } from '@prisma/client';
import { PrismaService } from '../../prisma/prisma.service';
import { CreateSaleDto } from './sales.dto';

@Injectable()
export class SalesService {
  constructor(private prisma: PrismaService) {}

  private mapUnitType(unitType?: string): UnitType {
    if (!unitType) return UnitType.PIECE;

    const normalized = unitType.trim().toUpperCase();
    if (normalized === 'BAG') return UnitType.BAG;
    if (normalized === 'TON') return UnitType.TON;
    if (normalized === 'KILOGRAM' || normalized === 'KG') return UnitType.KILOGRAM;
    if (normalized === 'CUBIC_FEET' || normalized === 'CU.FT') return UnitType.CUBIC_FEET;
    if (normalized === 'METER') return UnitType.METER;
    return UnitType.PIECE;
  }

  async create(data: CreateSaleDto) {
    const {
      customerId,
      customerName,
      items,
      subtotal,
      discount,
      totalAmount,
      paymentMethod,
    } = data;

    return this.prisma.$transaction(async (tx) => {
      let resolvedCustomerId = customerId;

      if (!resolvedCustomerId && customerName?.trim()) {
        const existingCustomer = await tx.customer.findFirst({
          where: { name: customerName.trim() },
          select: { id: true },
        });

        if (existingCustomer) {
          resolvedCustomerId = existingCustomer.id;
        } else {
          const createdCustomer = await tx.customer.create({
            data: { name: customerName.trim() },
            select: { id: true },
          });
          resolvedCustomerId = createdCustomer.id;
        }
      }

      const preparedItems: Array<{ productId: string; quantity: number; price: number }> = [];

      for (const item of items) {
        let resolvedProductId = item.productId;

        if (!resolvedProductId) {
          const existingProduct = await tx.product.findFirst({
            where: { name: item.productName },
            select: { id: true },
          });
          resolvedProductId = existingProduct?.id;
        }

        if (!resolvedProductId) {
          const categoryName = item.categoryName?.trim() || 'General';
          const category = await tx.category.upsert({
            where: { name: categoryName },
            create: { name: categoryName },
            update: {},
            select: { id: true },
          });

          const createdProduct = await tx.product.create({
            data: {
              name: item.productName,
              categoryId: category.id,
              unitType: this.mapUnitType(item.unitType),
              costPrice: new Prisma.Decimal(item.price),
              sellingPrice: new Prisma.Decimal(item.price),
              currentStock: 0,
              minStockLevel: 0,
            },
            select: { id: true },
          });
          resolvedProductId = createdProduct.id;
        }

        preparedItems.push({
          productId: resolvedProductId,
          quantity: item.quantity,
          price: item.price,
        });
      }

      const sale = await tx.sale.create({
        data: {
          customerId: resolvedCustomerId,
          subtotal: new Prisma.Decimal(subtotal),
          discount: new Prisma.Decimal(discount),
          totalAmount: new Prisma.Decimal(totalAmount),
          paymentMethod,
          items: {
            create: preparedItems.map((item) => ({
              productId: item.productId,
              quantity: item.quantity,
              price: new Prisma.Decimal(item.price),
            })),
          },
        },
        include: { customer: true, items: { include: { product: true } } },
      });

      for (const item of preparedItems) {
        await tx.product.update({
          where: { id: item.productId },
          data: {
            currentStock: {
              decrement: item.quantity,
            },
          },
        });

        await tx.inventoryLog.create({
          data: {
            productId: item.productId,
            type: InventoryType.SALE,
            quantity: item.quantity,
            notes: `Sale ${sale.id}`,
          },
        });
      }

      if (paymentMethod === PaymentMethod.CREDIT && resolvedCustomerId) {
        await tx.customer.update({
          where: { id: resolvedCustomerId },
          data: {
            creditBalance: {
              increment: new Prisma.Decimal(totalAmount),
            },
          },
        });
      }

      return sale;
    });
  }

  async findAll() {
    return this.prisma.sale.findMany({
      include: { customer: true, items: { include: { product: true } } },
      orderBy: { date: 'desc' },
    });
  }

  async findOne(id: string) {
    const sale = await this.prisma.sale.findUnique({
      where: { id },
      include: { customer: true, items: { include: { product: true } } }
    });
    if (!sale) throw new NotFoundException('Sale not found');
    return sale;
  }
}
