import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InventoryType, PaymentMethod, Prisma } from '@prisma/client';
import { PrismaService } from '../../prisma/prisma.service';
import { CreateReturnDto } from './returns.dto';

@Injectable()
export class ReturnsService {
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

  async create(data: CreateReturnDto) {
    if (!Array.isArray(data.items) || data.items.length === 0) {
      throw new BadRequestException('Return must include at least one item');
    }

    if (data.type === 'SALE_RETURN') {
      return this.createSaleReturn(data);
    }

    if (data.type === 'PURCHASE_RETURN') {
      return this.createPurchaseReturn(data);
    }

    throw new BadRequestException('Invalid return type');
  }

  private async createSaleReturn(data: CreateReturnDto) {
    if (!data.saleId) {
      throw new BadRequestException('saleId is required for SALE_RETURN');
    }

    return this.prisma.$transaction(async (tx) => {
      const txAny = tx as any;

      const sale = await tx.sale.findUnique({
        where: { id: data.saleId },
        include: {
          items: { include: { product: true } },
          customer: true,
        },
      });

      if (!sale) {
        throw new NotFoundException('Sale not found');
      }

      const priorReturns = await txAny.return.findMany({
        where: { type: 'SALE_RETURN', saleId: sale.id },
        include: { items: true },
      });

      const soldQtyByProduct = new Map<string, number>();
      const soldPriceByProduct = new Map<string, number>();
      for (const item of sale.items) {
        soldQtyByProduct.set(item.productId, (soldQtyByProduct.get(item.productId) ?? 0) + Number(item.quantity));
        soldPriceByProduct.set(item.productId, Number(item.price));
      }

      const alreadyReturnedQty = new Map<string, number>();
      for (const row of priorReturns) {
        for (const item of row.items) {
          alreadyReturnedQty.set(
            item.productId,
            (alreadyReturnedQty.get(item.productId) ?? 0) + Number(item.quantity),
          );
        }
      }

      const normalizedItems = data.items.map((item, index) => {
        const quantity = this.toPositiveNumber(item.quantity, `items[${index}].quantity`);
        if (!soldQtyByProduct.has(item.productId)) {
          throw new BadRequestException(`items[${index}].productId does not belong to selected sale`);
        }

        const maxReturnable =
          (soldQtyByProduct.get(item.productId) ?? 0) - (alreadyReturnedQty.get(item.productId) ?? 0);
        if (quantity > maxReturnable) {
          throw new ConflictException(
            `Return quantity exceeds allowed quantity for product ${item.productId}. Remaining: ${maxReturnable}`,
          );
        }

        const unitPrice =
          item.unitPrice === undefined
            ? soldPriceByProduct.get(item.productId) ?? 0
            : this.toNonNegativeNumber(item.unitPrice, `items[${index}].unitPrice`);

        return {
          productId: item.productId,
          quantity,
          unitPrice,
        };
      });

      const totalAmount = normalizedItems.reduce((sum, item) => sum + item.quantity * item.unitPrice, 0);
      const refundAmount =
        data.refundAmount === undefined
          ? totalAmount
          : this.toNonNegativeNumber(data.refundAmount, 'refundAmount');

      if (refundAmount > totalAmount + 0.000001) {
        throw new BadRequestException('refundAmount cannot exceed return totalAmount');
      }

      if (sale.paymentMethod === PaymentMethod.CREDIT && sale.customerId) {
        const customer = await tx.customer.findUnique({
          where: { id: sale.customerId },
          select: { creditBalance: true },
        });

        if (!customer) {
          throw new NotFoundException('Customer not found for credit return');
        }

        if (customer.creditBalance.lessThan(new Prisma.Decimal(refundAmount))) {
          throw new ConflictException(
            'Cannot process credit return because customer credit balance is lower than refund amount',
          );
        }

        await tx.customer.update({
          where: { id: sale.customerId },
          data: {
            creditBalance: {
              decrement: new Prisma.Decimal(refundAmount),
            },
          },
        });
      }

      for (const item of normalizedItems) {
        await tx.product.update({
          where: { id: item.productId },
          data: {
            currentStock: {
              increment: item.quantity,
            },
          },
        });

        await tx.inventoryLog.create({
          data: {
            productId: item.productId,
            type: InventoryType.ADJUSTMENT,
            quantity: item.quantity,
            notes: `Sale return ${sale.id}`,
          },
        });
      }

      return txAny.return.create({
        data: {
          type: 'SALE_RETURN',
          saleId: sale.id,
          totalAmount: new Prisma.Decimal(totalAmount),
          refundAmount: new Prisma.Decimal(refundAmount),
          notes: data.notes,
          items: {
            create: normalizedItems.map((item) => ({
              productId: item.productId,
              quantity: item.quantity,
              unitPrice: new Prisma.Decimal(item.unitPrice),
            })),
          },
        },
        include: {
          items: { include: { product: true } },
          sale: { include: { customer: true } },
          purchase: { include: { supplier: true } },
        },
      });
    });
  }

  private async createPurchaseReturn(data: CreateReturnDto) {
    if (!data.purchaseId) {
      throw new BadRequestException('purchaseId is required for PURCHASE_RETURN');
    }

    return this.prisma.$transaction(async (tx) => {
      const txAny = tx as any;

      const purchase = await tx.purchase.findUnique({
        where: { id: data.purchaseId },
        include: {
          items: { include: { product: true } },
          supplier: true,
        },
      });

      if (!purchase) {
        throw new NotFoundException('Purchase not found');
      }

      const priorReturns = await txAny.return.findMany({
        where: { type: 'PURCHASE_RETURN', purchaseId: purchase.id },
        include: { items: true },
      });

      const purchasedQtyByProduct = new Map<string, number>();
      const purchasedPriceByProduct = new Map<string, number>();
      for (const item of purchase.items) {
        purchasedQtyByProduct.set(
          item.productId,
          (purchasedQtyByProduct.get(item.productId) ?? 0) + Number(item.quantity),
        );
        purchasedPriceByProduct.set(item.productId, Number(item.costPrice));
      }

      const alreadyReturnedQty = new Map<string, number>();
      for (const row of priorReturns) {
        for (const item of row.items) {
          alreadyReturnedQty.set(
            item.productId,
            (alreadyReturnedQty.get(item.productId) ?? 0) + Number(item.quantity),
          );
        }
      }

      const normalizedItems = data.items.map((item, index) => {
        const quantity = this.toPositiveNumber(item.quantity, `items[${index}].quantity`);
        if (!purchasedQtyByProduct.has(item.productId)) {
          throw new BadRequestException(`items[${index}].productId does not belong to selected purchase`);
        }

        const maxReturnable =
          (purchasedQtyByProduct.get(item.productId) ?? 0) - (alreadyReturnedQty.get(item.productId) ?? 0);
        if (quantity > maxReturnable) {
          throw new ConflictException(
            `Return quantity exceeds allowed quantity for product ${item.productId}. Remaining: ${maxReturnable}`,
          );
        }

        const unitPrice =
          item.unitPrice === undefined
            ? purchasedPriceByProduct.get(item.productId) ?? 0
            : this.toNonNegativeNumber(item.unitPrice, `items[${index}].unitPrice`);

        return {
          productId: item.productId,
          quantity,
          unitPrice,
        };
      });

      const totalAmount = normalizedItems.reduce((sum, item) => sum + item.quantity * item.unitPrice, 0);
      const refundAmount =
        data.refundAmount === undefined
          ? totalAmount
          : this.toNonNegativeNumber(data.refundAmount, 'refundAmount');

      if (refundAmount > totalAmount + 0.000001) {
        throw new BadRequestException('refundAmount cannot exceed return totalAmount');
      }

      for (const item of normalizedItems) {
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
          throw new ConflictException(
            `Cannot process purchase return because current stock is insufficient for product ${item.productId}`,
          );
        }

        await tx.inventoryLog.create({
          data: {
            productId: item.productId,
            type: InventoryType.ADJUSTMENT,
            quantity: item.quantity,
            notes: `Purchase return ${purchase.id}`,
          },
        });
      }

      return txAny.return.create({
        data: {
          type: 'PURCHASE_RETURN',
          purchaseId: purchase.id,
          totalAmount: new Prisma.Decimal(totalAmount),
          refundAmount: new Prisma.Decimal(refundAmount),
          notes: data.notes,
          items: {
            create: normalizedItems.map((item) => ({
              productId: item.productId,
              quantity: item.quantity,
              unitPrice: new Prisma.Decimal(item.unitPrice),
            })),
          },
        },
        include: {
          items: { include: { product: true } },
          sale: { include: { customer: true } },
          purchase: { include: { supplier: true } },
        },
      });
    });
  }

  async findAll() {
    return (this.prisma as any).return.findMany({
      include: {
        items: { include: { product: true } },
        sale: { include: { customer: true } },
        purchase: { include: { supplier: true } },
      },
      orderBy: { date: 'desc' },
    });
  }

  async findOne(id: string) {
    const row = await (this.prisma as any).return.findUnique({
      where: { id },
      include: {
        items: { include: { product: true } },
        sale: { include: { customer: true } },
        purchase: { include: { supplier: true } },
      },
    });

    if (!row) {
      throw new NotFoundException('Return not found');
    }

    return row;
  }
}
