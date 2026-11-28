import 'reflect-metadata';
import { DataSource } from 'typeorm';
import { env } from './schemas/env.schema';
import { join } from 'node:path';

const dataSourceOptions = (url: string) => ({
  type: 'postgres' as const,
  url,
  ssl:
    env.NODE_ENV === 'production'
      ? { rejectUnauthorized: true }
      : { rejectUnauthorized: false },
  entities: [
    join(__dirname, 'entities/**/*.ts'),
    join(__dirname, 'entities/**/*.js'),
  ],
  migrations: [
    join(__dirname, 'migrations-v2/[0-9]*-*.ts'),
    join(__dirname, 'migrations-v2/[0-9]*-*.js'),
  ],
  migrationsTableName: 'migrations_v2',
  synchronize: false,
  logging:
    env.NODE_ENV === 'production'
      ? false
      : (['error', 'warn'] as ('error' | 'warn')[]),
});

export const AppDataSource = new DataSource(
  dataSourceOptions(env.DATABASE_URL),
);

export const MigrationDataSource = new DataSource(
  dataSourceOptions(process.env.DATABASE_URL_UNPOOLED ?? env.DATABASE_URL),
);
