import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { Prisma, UnitType } from '@prisma/client';
import { PrismaService } from '../../prisma/prisma.service';

@Injectable()
export class ProductsService {
  constructor(private prisma: PrismaService) {}

  private toFiniteNumber(value: unknown, field: string) {
    const numeric = Number(value);
    if (!Number.isFinite(numeric)) {
      throw new BadRequestException(`${field} must be a valid number`);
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
    if (!data?.name?.trim()) {
      throw new BadRequestException('name is required');
    }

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

    const costPrice = this.toNonNegativeNumber(data.costPrice ?? 0, 'costPrice');
    const sellingPrice = this.toNonNegativeNumber(data.sellingPrice ?? 0, 'sellingPrice');
    const currentStock = this.toNonNegativeNumber(data.currentStock ?? data.stock ?? 0, 'currentStock');
    const minStockLevel = this.toNonNegativeNumber(data.minStockLevel ?? data.minStock ?? 0, 'minStockLevel');

    return this.prisma.product.create({
      data: {
        name: data.name,
        categoryId: category.id,
        unitType: this.normalizeUnitType(data.unitType || data.unit),
        costPrice: new Prisma.Decimal(costPrice),
        sellingPrice: new Prisma.Decimal(sellingPrice),
        currentStock,
        minStockLevel,
        supplierId,
        notes: data.notes || null,
        isActive: data.isActive !== false,
      },
    });
  }

  async findAll() {
    return this.prisma.product.findMany({
      where: { 
        isActive: {
          not: false
        }
      },
      include: { category: true, supplier: true },
      orderBy: { createdAt: 'desc' },
    });
  }

  async findAllIncludingArchived() {
    return this.prisma.product.findMany({
      include: { category: true, supplier: true },
      orderBy: { createdAt: 'desc' },
    });
  }

  async findOne(id: string) {
    try {
      const product = await this.prisma.product.findUnique({
        where: { id },
        include: { category: true, supplier: true }
      });
      if (!product) throw new NotFoundException('Product not found');
      return product;
    } catch (error: any) {
      if (error.code === 'P2025') {
        throw new NotFoundException('Product not found');
      }
      throw error;
    }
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

    if (data.supplierId) {
      const supplier = await this.prisma.supplier.findUnique({
        where: { id: data.supplierId },
        select: { id: true },
      });
      if (!supplier) {
        throw new NotFoundException('Supplier not found');
      }
    }

    try {
      return await this.prisma.product.update({
        where: { id },
        data: {
          name: data.name,
          categoryId,
          unitType: data.unitType || data.unit ? this.normalizeUnitType(data.unitType || data.unit) : undefined,
          costPrice:
            data.costPrice != null
              ? new Prisma.Decimal(this.toNonNegativeNumber(data.costPrice, 'costPrice'))
              : undefined,
          sellingPrice:
            data.sellingPrice != null
              ? new Prisma.Decimal(this.toNonNegativeNumber(data.sellingPrice, 'sellingPrice'))
              : undefined,
          currentStock:
            data.currentStock != null
              ? this.toNonNegativeNumber(data.currentStock, 'currentStock')
              : data.stock != null
                ? this.toNonNegativeNumber(data.stock, 'stock')
                : undefined,
          minStockLevel:
            data.minStockLevel != null
              ? this.toNonNegativeNumber(data.minStockLevel, 'minStockLevel')
              : data.minStock != null
                ? this.toNonNegativeNumber(data.minStock, 'minStock')
                : undefined,
          supplierId: data.supplierId,
          notes: data.notes,
          isActive: data.isActive !== undefined ? data.isActive : undefined,
        },
      });
    } catch (error: any) {
      if (error.code === 'P2025') {
        throw new NotFoundException('Product not found');
      }
      throw error;
    }
  }

  async remove(id: string) {
    try {
      return await this.prisma.product.update({
        where: { id },
        data: { isActive: false },
      });
    } catch (error: any) {
      if (error.code === 'P2025') {
        throw new NotFoundException('Product not found');
      }
      throw error;
    }
  }
}
