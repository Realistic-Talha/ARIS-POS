import { Injectable, NotFoundException } from '@nestjs/common';
import { ExpenseCategory, Prisma } from '@prisma/client';
import { PrismaService } from '../../prisma/prisma.service';

@Injectable()
export class ExpensesService {
	constructor(private readonly prisma: PrismaService) {}

	async create(data: any) {
		return this.prisma.expense.create({
			data: {
				category: data.category as ExpenseCategory,
				amount: new Prisma.Decimal(Number(data.amount)),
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
				category: data.category,
				amount: data.amount != null ? new Prisma.Decimal(Number(data.amount)) : undefined,
				date: data.date ? new Date(data.date) : undefined,
				notes: data.notes,
			},
		});
	}

	async remove(id: string) {
		return this.prisma.expense.delete({ where: { id } });
	}
}
