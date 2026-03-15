import {
	Body,
	Controller,
	Delete,
	Get,
	Param,
	Patch,
	Post,
} from '@nestjs/common';
import { DeliveryStatus } from '@prisma/client';
import { DeliveriesService } from './deliveries.service';

@Controller('deliveries')
export class DeliveriesController {
	constructor(private readonly deliveriesService: DeliveriesService) {}

	@Post()
	create(@Body() body: any) {
		return this.deliveriesService.create(body);
	}

	@Get()
	findAll() {
		return this.deliveriesService.findAll();
	}

	@Get(':id')
	findOne(@Param('id') id: string) {
		return this.deliveriesService.findOne(id);
	}

	@Patch(':id')
	update(@Param('id') id: string, @Body() body: any) {
		return this.deliveriesService.update(id, body);
	}

	@Patch(':id/status')
	updateStatus(@Param('id') id: string, @Body('status') status: DeliveryStatus) {
		return this.deliveriesService.updateStatus(id, status);
	}

	@Delete(':id')
	remove(@Param('id') id: string) {
		return this.deliveriesService.remove(id);
	}
}
