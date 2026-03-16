import { Controller, Get, Query } from '@nestjs/common';
import { ReportsService } from './reports.service';

@Controller('reports')
export class ReportsController {
	constructor(private readonly reportsService: ReportsService) {}

	@Get('summary')
	getSummary() {
		return this.reportsService.getSummary();
	}

	@Get('daily')
	getDailyLog(@Query('date') date?: string) {
		return this.reportsService.getDailyLog(date);
	}
}
