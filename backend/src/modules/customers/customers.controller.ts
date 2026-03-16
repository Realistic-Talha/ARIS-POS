
import {
	Body,
	Controller,
	Delete,
	Get,
	Param,
	Patch,
	Post,
} from '@nestjs/common';
import { CustomersService } from './customers.service';

@Controller('customers')
export class CustomersController {
	constructor(private readonly customersService: CustomersService) {}

	@Post()
	create(@Body() body: any) {
		return this.customersService.create(body);
	}

	@Get()
	findAll() {
		return this.customersService.findAll();
	}

	@Get(':id')
	findOne(@Param('id') id: string) {
		return this.customersService.findOne(id);
	}

	@Get(':id/history')
	getHistory(@Param('id') id: string) {
		return this.customersService.getHistory(id);
	}

	@Patch(':id')
	update(@Param('id') id: string, @Body() body: any) {
		return this.customersService.update(id, body);
	}

	@Delete(':id')
	remove(@Param('id') id: string) {
		return this.customersService.remove(id);
	}

	@Get(':id/purchases')
	getPurchases(@Param('id') id: string) {
		return this.customersService.getPurchases(id);
	}

	@Get(':id/payments')
	getPayments(@Param('id') id: string) {
		return this.customersService.getPayments(id);
	}

	@Get('payments/recent')
	getRecentPayments() {
		return this.customersService.getRecentPayments();
	}

	@Post(':id/payments')
	recordPayment(@Param('id') id: string, @Body() body: any) {
		return this.customersService.recordPayment(id, body);
	}
}
