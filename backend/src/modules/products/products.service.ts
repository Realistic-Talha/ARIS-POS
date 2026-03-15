import { Injectable, NotFoundException } from '@nestjs/common';
import { Prisma, UnitType } from '@prisma/client';
import { PrismaService } from '../../prisma/prisma.service';

@Injectable()
export class ProductsService {
  constructor(private prisma: PrismaService) {}

  private normalizeUnitType(unitType?: string): UnitType {
    if (!unitType) return UnitType.PIECE;

    const normalized = unitType.trim().toUpperCase();
    if (normalized === 'BAG') return UnitType.BAG;
    if (normalized === 'TON') return UnitType.TON;
    if (normalized === 'KILOGRAM' || normalized === 'KG') return UnitType.KILOGRAM;
    if (normalized === 'CUBIC_FEET' || normalized === 'CU.FT') return UnitType.CUBIC_FEET;
    if (normalized === 'METER') return UnitType.METER;
    return UnitType.PIECE;
  }

  async create(data: any) {
    const categoryName = data.categoryName?.trim() || data.category || 'General';
    const category = await this.prisma.category.upsert({
      where: { name: categoryName },
      create: { name: categoryName },
      update: {},
      select: { id: true },
    });

    let supplierId: string | undefined;
    if (data.supplierId) {
      supplierId = data.supplierId;
    } else if (data.supplierName?.trim()) {
      const supplier = await this.prisma.supplier.findFirst({
        where: { name: data.supplierName.trim() },
        select: { id: true },
      });
      supplierId = supplier?.id;
    }

    return this.prisma.product.create({
      data: {
        name: data.name,
        categoryId: category.id,
        unitType: this.normalizeUnitType(data.unitType || data.unit),
        costPrice: new Prisma.Decimal(Number(data.costPrice ?? 0)),
        sellingPrice: new Prisma.Decimal(Number(data.sellingPrice ?? 0)),
        currentStock: Number(data.currentStock ?? data.stock ?? 0),
        minStockLevel: Number(data.minStockLevel ?? data.minStock ?? 0),
        supplierId,
        notes: data.notes || null,
      },
    });
  }

  async findAll() {
    return this.prisma.product.findMany({
      include: { category: true, supplier: true },
      orderBy: { createdAt: 'desc' },
    });
  }

  async findOne(id: string) {
    const product = await this.prisma.product.findUnique({
      where: { id },
      include: { category: true, supplier: true }
    });
    if (!product) throw new NotFoundException('Product not found');
    return product;
  }

  async update(id: string, data: any) {
    let categoryId: string | undefined;
    if (data.categoryName || data.category) {
      const categoryName = data.categoryName?.trim() || data.category;
      const category = await this.prisma.category.upsert({
        where: { name: categoryName },
        create: { name: categoryName },
        update: {},
        select: { id: true },
      });
      categoryId = category.id;
    }

    return this.prisma.product.update({
      where: { id },
      data: {
        name: data.name,
        categoryId,
        unitType: data.unitType || data.unit ? this.normalizeUnitType(data.unitType || data.unit) : undefined,
        costPrice: data.costPrice != null ? new Prisma.Decimal(Number(data.costPrice)) : undefined,
        sellingPrice: data.sellingPrice != null ? new Prisma.Decimal(Number(data.sellingPrice)) : undefined,
        currentStock: data.currentStock != null ? Number(data.currentStock) : data.stock != null ? Number(data.stock) : undefined,
        minStockLevel: data.minStockLevel != null ? Number(data.minStockLevel) : data.minStock != null ? Number(data.minStock) : undefined,
        supplierId: data.supplierId,
        notes: data.notes,
      },
    });
  }

  async remove(id: string) {
    return this.prisma.product.delete({ where: { id } });
  }
}
