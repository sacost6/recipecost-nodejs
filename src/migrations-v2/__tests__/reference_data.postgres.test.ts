/**
 * Opt in with PRODUCT_TEST_DATABASE_URL pointing at a disposable PostgreSQL DB.
 * Builds the schema as it was before this migration in two random schemas: an
 * empty one, as a new database starts, and one set up as the dev database was,
 * with connect-pg-simple's session table and hand-run seeds. Then runs the
 * reference data and session table migration up and down in each.
 * Application env files are never loaded.
 */
import 'reflect-metadata';
import { randomUUID } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { DataSource, type MigrationInterface, type QueryRunner } from 'typeorm';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { InitialSchema1789190733244 } from '../1789190733244-InitialSchema';
import { OptionalStoreLocationRegion1789195000000 } from '../1789195000000-OptionalStoreLocationRegion';
import { CreateRecipes1791356404520 } from '../1791356404520-CreateRecipes';
import { RecipeVersioning1792037819000 } from '../1792037819000-RecipeVersioning';
import { AddKrogerPriceSync1793000000000 } from '../1793000000000-AddKrogerPriceSync';
import { CreateIngredientDensities1793100000000 } from '../1793100000000-CreateIngredientDensities';
import { AddDefaultStoreLocation1793200000000 } from '../1793200000000-AddDefaultStoreLocation';
import { AddUserProfileFields1793500000000 } from '../1793500000000-AddUserProfileFields';
import { AddRetailerToProductPrices1793600000000 } from '../1793600000000-AddRetailerToProductPrices';
import { AddUserToStoreLocations1793700000000 } from '../1793700000000-AddUserToStoreLocations';
import { ReferenceDataAndSessionTable1793750000000 } from '../1793750000000-ReferenceDataAndSessionTable';
import {
  ingredientCategories,
  retailers,
  units,
} from '../data/reference-data-2026-12';

const databaseUrl = process.env.PRODUCT_TEST_DATABASE_URL;
const suffix = randomUUID().replaceAll('-', '');
const emptySchema = `reference_new_${suffix}`;
const devSchema = `reference_dev_${suffix}`;

const earlierMigrations: MigrationInterface[] = [
  new InitialSchema1789190733244(),
  new OptionalStoreLocationRegion1789195000000(),
  new CreateRecipes1791356404520(),
  new RecipeVersioning1792037819000(),
  new AddKrogerPriceSync1793000000000(),
  new CreateIngredientDensities1793100000000(),
  new AddDefaultStoreLocation1793200000000(),
  new AddUserProfileFields1793500000000(),
  new AddRetailerToProductPrices1793600000000(),
  new AddUserToStoreLocations1793700000000(),
];
const migration = new ReferenceDataAndSessionTable1793750000000();

describe.skipIf(!databaseUrl)(
  'reference data and session table migration with PostgreSQL',
  () => {
    let source: DataSource | undefined;
    let runner: QueryRunner | undefined;

    const query = <T = Record<string, unknown>>(
      sql: string,
      parameters?: unknown[],
    ) => runner!.query(sql, parameters) as Promise<T[]>;

    const useSchema = (schema: string) =>
      // The migrations use unqualified tables. Excluding public isolates all SQL.
      runner!.query(`SET search_path TO "${schema}"`);

    const runInTransaction = async (direction: 'up' | 'down') => {
      await runner!.startTransaction();
      try {
        await migration[direction](runner!);
        await runner!.commitTransaction();
      } catch (error) {
        await runner!.rollbackTransaction();
        throw error;
      }
    };

    const counts = async () =>
      (
        await query<{ units: string; categories: string; retailers: string }>(
          `SELECT
             (SELECT count(*) FROM "units") AS units,
             (SELECT count(*) FROM "ingredient_categories") AS categories,
             (SELECT count(*) FROM "retailers") AS retailers`,
        )
      )[0];

    const fullCounts = {
      units: String(units.length),
      categories: String(ingredientCategories.length),
      retailers: String(retailers.length),
    };

    const sessionTableExists = async (schema: string) =>
      (
        await query<{ table: string | null }>(
          'SELECT to_regclass($1)::text AS "table"',
          [`"${schema}"."session"`],
        )
      )[0].table !== null;

    beforeAll(async () => {
      source = new DataSource({
        type: 'postgres',
        url: databaseUrl,
        entities: [],
        synchronize: false,
        logging: false,
        extra: {
          max: 1,
          connectionTimeoutMillis: 5000,
          statement_timeout: 20000,
        },
      });
      await source.initialize();
      runner = source.createQueryRunner();
      await runner.connect();
      for (const schema of [emptySchema, devSchema]) {
        await runner.query(`CREATE SCHEMA "${schema}"`);
        await useSchema(schema);
        for (const earlier of earlierMigrations) {
          await earlier.up(runner);
        }
      }

      // Set up as the dev database was: connect-pg-simple created the session
      // table, and the hand-run seeds added some rows, in another order.
      await useSchema(devSchema);
      await query(
        readFileSync(require.resolve('connect-pg-simple/table.sql'), 'utf8'),
      );
      await query(
        `INSERT INTO "units" ("name", "abbreviation", "unit_type", "conversion_to_base")
         VALUES ('Pound', 'lb', 'weight', 453.59237), ('Gram', 'g', 'weight', 1)`,
      );
      await query(
        `INSERT INTO "ingredient_categories" ("name") VALUES ('Dairy')`,
      );
      await query(
        `INSERT INTO "retailers" ("name", "website_url") VALUES ('Kroger', 'https://www.kroger.com')`,
      );
    }, 60000);

    afterAll(async () => {
      try {
        if (runner && !runner.isReleased) {
          for (const schema of [emptySchema, devSchema]) {
            await runner.query(`DROP SCHEMA IF EXISTS "${schema}" CASCADE`);
          }
          await runner.release();
        }
      } finally {
        if (source?.isInitialized) {
          await source.destroy();
        }
      }
    });

    describe('on a new database', () => {
      beforeAll(() => useSchema(emptySchema));

      it('creates the session table connect-pg-simple uses', async () => {
        expect(await sessionTableExists(emptySchema)).toBe(false);

        await runInTransaction('up');

        const columns = await query(
          `SELECT "column_name", "data_type", "is_nullable" FROM information_schema.columns
           WHERE table_schema = $1 AND table_name = 'session' ORDER BY ordinal_position`,
          [emptySchema],
        );
        expect(columns).toEqual([
          {
            column_name: 'sid',
            data_type: 'character varying',
            is_nullable: 'NO',
          },
          { column_name: 'sess', data_type: 'json', is_nullable: 'NO' },
          {
            column_name: 'expire',
            data_type: 'timestamp without time zone',
            is_nullable: 'NO',
          },
        ]);
        const indexes = await query<{ indexname: string }>(
          `SELECT "indexname" FROM pg_indexes WHERE schemaname = $1 AND tablename = 'session' ORDER BY 1`,
          [emptySchema],
        );
        expect(indexes.map((index) => index.indexname)).toEqual([
          'IDX_session_expire',
          'session_pkey',
        ]);
      });

      it('adds every unit, category and retailer, with the same IDs as dev', async () => {
        expect(await counts()).toEqual(fullCounts);

        const baseUnits = await query(
          `SELECT "unit_id", "abbreviation", "unit_type", "conversion_to_base" FROM "units"
           WHERE "unit_id" <= 3 ORDER BY "unit_id"`,
        );
        expect(baseUnits).toEqual([
          {
            unit_id: 1,
            abbreviation: 'g',
            unit_type: 'weight',
            conversion_to_base: '1.000000000',
          },
          {
            unit_id: 2,
            abbreviation: 'mL',
            unit_type: 'volume',
            conversion_to_base: '1.000000000',
          },
          {
            unit_id: 3,
            abbreviation: 'ea',
            unit_type: 'count',
            conversion_to_base: '1.000000000',
          },
        ]);
        const [cup] = await query<{ conversion_to_base: string }>(
          `SELECT "conversion_to_base" FROM "units" WHERE "abbreviation" = 'cup'`,
        );
        expect(cup.conversion_to_base).toBe('236.588236500');
        const [bashas] = await query<{ website_url: string }>(
          `SELECT "website_url" FROM "retailers" WHERE "name" = 'Bashas'''`,
        );
        expect(bashas.website_url).toBe('https://www.bashas.com');
      });

      it('changes nothing when run again', async () => {
        await runInTransaction('up');

        expect(await counts()).toEqual(fullCounts);
      });

      it('rolls back the rows nothing uses, and keeps the session table', async () => {
        const [{ user_id: userId }] = await query<{ user_id: string }>(
          `INSERT INTO "users" ("email", "password_hash", "first_name", "last_name", "username")
           VALUES ('cook@example.test', 'not-a-real-hash', 'Test', 'Cook', 'test_cook') RETURNING "user_id"`,
        );
        const [{ ingredient_id: butterId }] = await query<{
          ingredient_id: string;
        }>(
          `INSERT INTO "ingredients" ("name", "user_id", "category_id")
           SELECT 'Butter', $1, "category_id" FROM "ingredient_categories" WHERE "name" = 'Dairy'
           RETURNING "ingredient_id"`,
          [userId],
        );
        await query(
          `INSERT INTO "ingredient_products" ("ingredient_id", "package_unit_id", "product_name", "package_quantity", "user_id")
           SELECT $1, "unit_id", 'Butter, 1 lb', 1, $2 FROM "units" WHERE "abbreviation" = 'lb'`,
          [butterId, userId],
        );
        await query(
          `INSERT INTO "store_locations" ("retailer_id", "address_line1", "city", "state_code", "postal_code", "user_id")
           SELECT "retailer_id", '1 Main St', 'Columbus', 'OH', '43004', $1 FROM "retailers" WHERE "name" = 'Kroger'`,
          [userId],
        );

        await runInTransaction('down');

        expect(await query('SELECT "abbreviation" FROM "units"')).toEqual([
          { abbreviation: 'lb' },
        ]);
        expect(
          await query('SELECT "name" FROM "ingredient_categories"'),
        ).toEqual([{ name: 'Dairy' }]);
        expect(await query('SELECT "name" FROM "retailers"')).toEqual([
          { name: 'Kroger' },
        ]);
        expect(await sessionTableExists(emptySchema)).toBe(true);
      });
    });

    describe('on a database set up by hand, as dev was', () => {
      beforeAll(() => useSchema(devSchema));

      it('keeps the existing session table and rows, and adds the rest', async () => {
        const [{ unit_id: poundId }] = await query<{ unit_id: number }>(
          `SELECT "unit_id" FROM "units" WHERE "abbreviation" = 'lb'`,
        );

        await runInTransaction('up');

        expect(await counts()).toEqual(fullCounts);
        const [pound] = await query<{ unit_id: number }>(
          `SELECT "unit_id" FROM "units" WHERE "abbreviation" = 'lb'`,
        );
        expect(pound.unit_id).toBe(poundId);
        const indexes = await query<{ indexname: string }>(
          `SELECT "indexname" FROM pg_indexes WHERE schemaname = $1 AND tablename = 'session' ORDER BY 1`,
          [devSchema],
        );
        expect(indexes.map((index) => index.indexname)).toEqual([
          'IDX_session_expire',
          'session_pkey',
        ]);
      });
    });
  },
);
