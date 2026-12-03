import { Module } from '@nestjs/common';
import { MockController } from './mock.controller';
import { MockStore } from './mock.store';

@Module({ controllers: [MockController], providers: [MockStore] })
export class MockModule {}
