import { Injectable } from '@nestjs/common';
import { Role } from '@prisma/client';
import { PrismaService } from '../../prisma/prisma.service';

@Injectable()
export class UsersService {
	constructor(private readonly prisma: PrismaService) {}

	async findAll() {
		return this.prisma.user.findMany({
			orderBy: { createdAt: 'desc' },
			select: {
				id: true,
				name: true,
				email: true,
				role: true,
				createdAt: true,
			},
		});
	}

	async create(body: any) {
		return this.prisma.user.create({
			data: {
				name: body.name,
				email: body.email,
				password: body.password || 'changeme123',
				role: body.role === 'ADMIN' ? Role.ADMIN : Role.USER,
			},
			select: {
				id: true,
				name: true,
				email: true,
				role: true,
				createdAt: true,
			},
		});
	}

	async update(id: string, body: any) {
		return this.prisma.user.update({
			where: { id },
			data: {
				name: body.name,
				role: body.role === 'ADMIN' ? Role.ADMIN : body.role === 'USER' ? Role.USER : undefined,
				password: body.password || undefined,
			},
			select: {
				id: true,
				name: true,
				email: true,
				role: true,
				createdAt: true,
			},
		});
	}
}
