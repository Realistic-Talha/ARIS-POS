import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { ExpenseCategory, Prisma } from '@prisma/client';
import { PrismaService } from '../../prisma/prisma.service';

@Injectable()
export class ExpensesService {
	constructor(private readonly prisma: PrismaService) {}

	private toPositiveNumber(value: unknown, field: string) {
		const numeric = Number(value);
		if (!Number.isFinite(numeric) || numeric <= 0) {
			throw new BadRequestException(`${field} must be greater than zero`);
		}
		return numeric;
	}

	private parseCategory(value: unknown): ExpenseCategory {
		if (!value || !Object.values(ExpenseCategory).includes(value as ExpenseCategory)) {
			throw new BadRequestException('Invalid expense category');
		}
		return value as ExpenseCategory;
	}

	async create(data: any) {
		const amount = this.toPositiveNumber(data.amount, 'amount');
		const category = this.parseCategory(data.category);

		return this.prisma.expense.create({
			data: {
				category,
				amount: new Prisma.Decimal(amount),
				date: data.date ? new Date(data.date) : new Date(),
				notes: data.notes || null,
			},
		});
	}

	async findAll() {
		return this.prisma.expense.findMany({
			orderBy: { date: 'desc' },
		});
	}

	async findOne(id: string) {
		const expense = await this.prisma.expense.findUnique({ where: { id } });
		if (!expense) {
			throw new NotFoundException('Expense not found');
		}
		return expense;
	}

	async update(id: string, data: any) {
		return this.prisma.expense.update({
			where: { id },
			data: {
				category: data.category != null ? this.parseCategory(data.category) : undefined,
				amount:
					data.amount != null
						? new Prisma.Decimal(this.toPositiveNumber(data.amount, 'amount'))
						: undefined,
				date: data.date ? new Date(data.date) : undefined,
				notes: data.notes,
			},
		});
	}

	async remove(id: string) {
		return this.prisma.expense.delete({ where: { id } });
	}
}
