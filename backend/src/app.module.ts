import { Module } from '@nestjs/common';
import { APP_INTERCEPTOR } from '@nestjs/core';
import { AppController } from './app.controller';
import { AppService } from './app.service';
import { PrismaModule } from './prisma/prisma.module';
import { AuthModule } from './modules/auth/auth.module';
import { UsersModule } from './modules/users/users.module';
import { ProductsModule } from './modules/products/products.module';
import { InventoryModule } from './modules/inventory/inventory.module';
import { SalesModule } from './modules/sales/sales.module';
import { SuppliersModule } from './modules/suppliers/suppliers.module';
import { CustomersModule } from './modules/customers/customers.module';
import { PurchasesModule } from './modules/purchases/purchases.module';
import { ExpensesModule } from './modules/expenses/expenses.module';
import { DeliveriesModule } from './modules/deliveries/deliveries.module';
import { ReportsModule } from './modules/reports/reports.module';
import { DashboardModule } from './modules/dashboard/dashboard.module';
import { SettingsModule } from './modules/settings/settings.module';
import { ReturnsModule } from './modules/returns/returns.module';
import { CategoriesModule } from './modules/categories/categories.module';
import { IdempotencyInterceptor } from './common/idempotency.interceptor';

@Module({
  imports: [PrismaModule, AuthModule, UsersModule, ProductsModule, InventoryModule, SalesModule, SuppliersModule, CustomersModule, PurchasesModule, ExpensesModule, DeliveriesModule, ReportsModule, DashboardModule, SettingsModule, ReturnsModule, CategoriesModule],
  controllers: [AppController],
  providers: [
    AppService,
    {
      provide: APP_INTERCEPTOR,
      useClass: IdempotencyInterceptor,
    },
  ],
})
export class AppModule {}
