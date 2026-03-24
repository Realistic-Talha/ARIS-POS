import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InventoryType, PaymentMethod, Prisma, SaleStatus, UnitType } from '@prisma/client';
import { PrismaService } from '../../prisma/prisma.service';
import { CreateSaleDto } from './sales.dto';

@Injectable()
export class SalesService {
  constructor(private prisma: PrismaService) {}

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

      const subtotalNumeric = this.toNonNegativeNumber(subtotal, 'subtotal');
      const discountNumeric = this.toNonNegativeNumber(discount, 'discount');
      const totalAmountNumeric = this.toNonNegativeNumber(totalAmount, 'totalAmount');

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
          throw new NotFoundException(`Product not found for item: ${item.productName}`);
        }

        const quantity = this.toPositiveNumber(item.quantity, `quantity for ${item.productName}`);
        const price = this.toNonNegativeNumber(item.price, `price for ${item.productName}`);

        const product = await tx.product.findUnique({
          where: { id: resolvedProductId },
          select: { id: true, name: true, unitType: true },
        });

        if (!product) {
          throw new NotFoundException(`Product does not exist: ${resolvedProductId}`);
        }

        if (item.unitType && this.mapUnitType(item.unitType) !== product.unitType) {
          throw new BadRequestException(
            `Unit type mismatch for product ${product.name}. Expected ${product.unitType}`,
          );
        }

        preparedItems.push({
          productId: resolvedProductId,
          quantity,
          price,
        });
      }

      const aggregatedByProduct = new Map<string, { quantity: number; price: number }>();
      for (const item of preparedItems) {
        const existing = aggregatedByProduct.get(item.productId);
        if (!existing) {
          aggregatedByProduct.set(item.productId, { quantity: item.quantity, price: item.price });
          continue;
        }

        const mergedQty = existing.quantity + item.quantity;
        const weightedPrice =
          (existing.price * existing.quantity + item.price * item.quantity) / mergedQty;
        aggregatedByProduct.set(item.productId, {
          quantity: mergedQty,
          price: Number(weightedPrice.toFixed(6)),
        });
      }

      const uniqueItems = Array.from(aggregatedByProduct.entries()).map(([productId, value]) => ({
        productId,
        quantity: value.quantity,
        price: value.price,
      }));

      const computedSubtotal = uniqueItems.reduce(
        (sum, item) => sum + item.quantity * item.price,
        0,
      );
      const subtotalDiff = Math.abs(computedSubtotal - subtotalNumeric);
      if (subtotalDiff > 0.01) {
        throw new BadRequestException(
          `Subtotal mismatch. Expected ${computedSubtotal.toFixed(2)}, received ${subtotalNumeric.toFixed(2)}`,
        );
      }

      const computedTotal = computedSubtotal - discountNumeric;
      if (computedTotal < 0) {
        throw new BadRequestException('discount cannot exceed subtotal');
      }
      const totalDiff = Math.abs(computedTotal - totalAmountNumeric);
      if (totalDiff > 0.01) {
        throw new BadRequestException(
          `Total mismatch. Expected ${computedTotal.toFixed(2)}, received ${totalAmountNumeric.toFixed(2)}`,
        );
      }

      const dbProducts = await tx.product.findMany({
        where: { id: { in: uniqueItems.map((item) => item.productId) } },
        select: { id: true, currentStock: true, name: true },
      });
      const stockByProduct = new Map(dbProducts.map((product) => [product.id, product]));

      for (const item of uniqueItems) {
        const current = stockByProduct.get(item.productId);
        if (!current) {
          throw new NotFoundException(`Product does not exist: ${item.productId}`);
        }
        if (Number(current.currentStock) < item.quantity) {
          throw new ConflictException(
            `Insufficient stock for ${current.name}. Available: ${Number(current.currentStock)}, requested: ${item.quantity}`,
          );
        }
      }

      const sale = await tx.sale.create({
        data: {
          customerId: resolvedCustomerId,
          subtotal: new Prisma.Decimal(subtotalNumeric),
          discount: new Prisma.Decimal(discountNumeric),
          totalAmount: new Prisma.Decimal(totalAmountNumeric),
          paymentMethod,
          items: {
            create: uniqueItems.map((item) => ({
              productId: item.productId,
              quantity: item.quantity,
              price: new Prisma.Decimal(item.price),
            })),
          },
        },
        include: { customer: true, items: { include: { product: true } } },
      });

      for (const item of uniqueItems) {
        const updated = await tx.product.updateMany({
          where: {
            id: item.productId,
            currentStock: {
              gte: item.quantity,
            },
          },
          data: {
            currentStock: {
              decrement: item.quantity,
            },
          },
        });

        if (updated.count === 0) {
          throw new ConflictException('Unable to update stock for one or more items');
        }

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
              increment: new Prisma.Decimal(totalAmountNumeric),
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

  async updateStatus(id: string, nextStatus: SaleStatus) {
    if (!Object.values(SaleStatus).includes(nextStatus)) {
      throw new BadRequestException('Invalid sale status');
    }

    return this.prisma.$transaction(async (tx) => {
      const sale = await tx.sale.findUnique({
        where: { id },
        include: {
          items: true,
          customer: true,
        },
      });

      if (!sale) {
        throw new NotFoundException('Sale not found');
      }

      if (sale.status === nextStatus) {
        return sale;
      }

      const wasCompleted = sale.status === SaleStatus.COMPLETED;
      const willBeCompleted = nextStatus === SaleStatus.COMPLETED;

      if (!wasCompleted && willBeCompleted) {
        for (const item of sale.items) {
          const updated = await tx.product.updateMany({
            where: {
              id: item.productId,
              currentStock: { gte: Number(item.quantity) },
            },
            data: {
              currentStock: { decrement: Number(item.quantity) },
            },
          });

          if (updated.count === 0) {
            const product = await tx.product.findUnique({
              where: { id: item.productId },
              select: { name: true, currentStock: true },
            });
            throw new ConflictException(
              `Insufficient stock for ${product?.name ?? item.productId}. Available: ${Number(product?.currentStock ?? 0)}, required: ${Number(item.quantity)}`,
            );
          }

          await tx.inventoryLog.create({
            data: {
              productId: item.productId,
              type: InventoryType.SALE,
              quantity: Number(item.quantity),
              notes: `Sale ${sale.id} status changed to COMPLETED`,
            },
          });
        }

        if (sale.paymentMethod === PaymentMethod.CREDIT && sale.customerId) {
          await tx.customer.update({
            where: { id: sale.customerId },
            data: {
              creditBalance: {
                increment: sale.totalAmount,
              },
            },
          });
        }
      }

      if (wasCompleted && !willBeCompleted) {
        for (const item of sale.items) {
          await tx.product.update({
            where: { id: item.productId },
            data: {
              currentStock: { increment: Number(item.quantity) },
            },
          });

          await tx.inventoryLog.create({
            data: {
              productId: item.productId,
              type: InventoryType.ADJUSTMENT,
              quantity: Number(item.quantity),
              notes: `Sale ${sale.id} reverted from COMPLETED`,
            },
          });
        }

        if (sale.paymentMethod === PaymentMethod.CREDIT && sale.customerId) {
          const customer = await tx.customer.findUnique({
            where: { id: sale.customerId },
            select: { creditBalance: true },
          });

          if (!customer) {
            throw new NotFoundException('Customer not found for credit rollback');
          }

          if (customer.creditBalance.lessThan(sale.totalAmount)) {
            throw new ConflictException(
              'Cannot revert completed credit sale because customer credit has already been partially settled',
            );
          }

          await tx.customer.update({
            where: { id: sale.customerId },
            data: {
              creditBalance: {
                decrement: sale.totalAmount,
              },
            },
          });
        }
      }

      return tx.sale.update({
        where: { id: sale.id },
        data: { status: nextStatus },
        include: {
          customer: true,
          items: { include: { product: true } },
        },
      });
    });
  }
}
