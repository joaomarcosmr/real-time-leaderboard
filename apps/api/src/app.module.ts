import { Module } from '@nestjs/common';
import { MockModule } from './mock/mock.module';

// Enquanto a implementação real não existe, o app só sobe a API mock.
// Ao implementar os módulos em src/modules, troque MockModule por eles.
@Module({ imports: [MockModule] })
export class AppModule {}
