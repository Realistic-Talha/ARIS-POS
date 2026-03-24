import { Body, Controller, Get, Param, Patch, Post } from '@nestjs/common';
import { PurchaseStatus } from '@prisma/client';
import { PurchasesService } from './purchases.service';

@Controller('purchases')
export class PurchasesController {
	constructor(private readonly purchasesService: PurchasesService) {}

	@Post()
	create(@Body() body: any) {
		return this.purchasesService.create(body);
	}

	@Get()
	findAll() {
		return this.purchasesService.findAll();
	}

	@Get(':id')
	findOne(@Param('id') id: string) {
		return this.purchasesService.findOne(id);
	}

	@Patch(':id/status')
	updateStatus(@Param('id') id: string, @Body('status') status: PurchaseStatus) {
		return this.purchasesService.updateStatus(id, status);
	}
}
