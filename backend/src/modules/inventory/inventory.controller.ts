import { Controller, Get, Post, Body } from '@nestjs/common';
import { InventoryService } from './inventory.service';

@Controller('inventory')
export class InventoryController {
  constructor(private readonly inventoryService: InventoryService) {}

  @Post('adjust')
  adjustStock(@Body() createLogDto: any) {
    return this.inventoryService.adjustStock(createLogDto);
  }

  @Get('logs')
  findAllLogs() {
    return this.inventoryService.findAllLogs();
  }

  @Get('items')
  findItems() {
    return this.inventoryService.findItems();
  }
}
