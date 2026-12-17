/**
 * Opt in with PRODUCT_TEST_DATABASE_URL pointing at a disposable PostgreSQL DB.
 * Builds the current schema in a random schema by running every earlier
 * migration, then runs the shared-density and seed migrations up and down.
 * Application env files are never loaded.
 */
import 'reflect-metadata';
import { randomUUID } from 'node:crypto';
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
import { SharedDensitiesAndRefuse1793800000000 } from '../1793800000000-SharedDensitiesAndRefuse';
import { SeedSharedIngredientDefaults1793900000000 } from '../1793900000000-SeedSharedIngredientDefaults';
import {
  sharedDensities,
  sharedIngredients,
} from '../data/shared-ingredient-defaults-2026-12';

const databaseUrl = process.env.PRODUCT_TEST_DATABASE_URL;
const schema = `shared_defaults_tests_${randomUUID().replaceAll('-', '')}`;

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
const sharedDensitiesMigration = new SharedDensitiesAndRefuse1793800000000();
const seedMigration = new SeedSharedIngredientDefaults1793900000000();

// As in the dev database; units and categories aren't created by migrations.
const categories = [
  'Vegetables',
  'Fruits',
  'Dairy',
  'Eggs',
  'Meat',
  'Poultry',
  'Seafood',
  'Grains and Pasta',
  'Beans and Legumes',
  'Nuts and Seeds',
  'Herbs and Spices',
  'Oils and Fats',
  'Baking Ingredients',
  'Sugar and Sweeteners',
  'Sauces and Condiments',
  'Stocks and Broths',
];

describe.skipIf(!databaseUrl)(
  'shared ingredient default migrations with PostgreSQL',
  () => {
    let source: DataSource | undefined;
    let runner: QueryRunner | undefined;
    let userId = '';
    let unitId = 0;

    const query = <T = Record<string, unknown>>(
      sql: string,
      parameters?: unknown[],
    ) => runner!.query(sql, parameters) as Promise<T[]>;

    const runInTransaction = async (
      migration: MigrationInterface,
      direction: 'up' | 'down',
    ) => {
      await runner!.startTransaction();
      try {
        await migration[direction](runner!);
        await runner!.commitTransaction();
      } catch (error) {
        await runner!.rollbackTransaction();
        throw error;
      }
    };

    const insertDensity = (
      ingredientId: string,
      owner: string | null,
      refusePercent?: number,
    ) =>
      query(
        `INSERT INTO "ingredient_densities" (
           "ingredient_id", "user_id", "density_grams_per_ml", "fdc_id", "data_type",
           "food_description", "portion_id", "portion_amount", "portion_description",
           "measure_unit", "gram_weight", "confirmed_at"${refusePercent === undefined ? '' : ', "refuse_percent"'}
         ) VALUES ($1, $2, 0.845350568, 169655, 'SR Legacy', 'Sugars, granulated', 85288, 1,
                   '1 cup', 'cup', 200, now()${refusePercent === undefined ? '' : ', $3'})`,
        refusePercent === undefined
          ? [ingredientId, owner]
          : [ingredientId, owner, refusePercent],
      );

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
      await runner.query(`CREATE SCHEMA "${schema}"`);
      // The migrations use unqualified tables. Excluding public isolates all SQL.
      await runner.query(`SET search_path TO "${schema}"`);
      for (const migration of earlierMigrations) {
        await migration.up(runner);
      }

      await query(
        'INSERT INTO "ingredient_categories" ("name") SELECT unnest($1::text[])',
        [categories],
      );
      [{ unit_id: unitId }] = await query<{ unit_id: number }>(
        `INSERT INTO "units" ("name", "abbreviation", "unit_type", "conversion_to_base")
         VALUES ('Pound', 'lb', 'weight', 453.59237) RETURNING "unit_id"`,
      );
      [{ user_id: userId }] = await query<{ user_id: string }>(
        `INSERT INTO "users" ("email", "password_hash", "first_name", "last_name", "username")
         VALUES ('cook@example.test', 'not-a-real-hash', 'Test', 'Cook', 'test_cook') RETURNING "user_id"`,
      );
      // A private ingredient with a density confirmed before this change.
      const [{ ingredient_id: sugarId }] = await query<{
        ingredient_id: string;
      }>(
        `INSERT INTO "ingredients" ("name", "user_id") VALUES ('Sugar', $1) RETURNING "ingredient_id"`,
        [userId],
      );
      await insertDensity(sugarId, userId);
    }, 60000);

    afterAll(async () => {
      try {
        if (runner && !runner.isReleased) {
          await runner.query(`DROP SCHEMA IF EXISTS "${schema}" CASCADE`);
          await runner.release();
        }
      } finally {
        if (source?.isInitialized) {
          await source.destroy();
        }
      }
    });

    const sharedIngredientId = async (name: string) =>
      (
        await query<{ ingredient_id: string }>(
          'SELECT "ingredient_id" FROM "ingredients" WHERE "user_id" IS NULL AND "name" = $1',
          [name],
        )
      )[0]?.ingredient_id;

    const counts = async () =>
      (
        await query<{ ingredients: string; densities: string }>(
          `SELECT
             (SELECT count(*) FROM "ingredients" WHERE "user_id" IS NULL) AS ingredients,
             (SELECT count(*) FROM "ingredient_densities" WHERE "user_id" IS NULL) AS densities`,
        )
      )[0];

    it('gives existing densities 0% refuse', async () => {
      await runInTransaction(sharedDensitiesMigration, 'up');

      const rows = await query<{
        refuse_percent: string;
        refuse_description: string | null;
      }>(
        'SELECT "refuse_percent", "refuse_description" FROM "ingredient_densities"',
      );
      expect(rows).toEqual([
        { refuse_percent: '0.00', refuse_description: null },
      ]);
    });

    it('adds every reviewed ingredient as shared, with its category and default density', async () => {
      await runInTransaction(seedMigration, 'up');

      expect(await counts()).toEqual({
        ingredients: String(sharedIngredients.length),
        densities: String(sharedDensities.length),
      });
      const uncategorized = await query(
        'SELECT "name" FROM "ingredients" WHERE "user_id" IS NULL AND "category_id" IS NULL',
      );
      expect(uncategorized).toEqual([]);

      const defaults = await query(
        `SELECT ingredient.name, density.density_grams_per_ml, density.portion_description,
                density.measure_unit, density.gram_weight, density.refuse_percent,
                density.refuse_description
         FROM "ingredient_densities" density
         JOIN "ingredients" ingredient USING ("ingredient_id")
         WHERE density.user_id IS NULL AND ingredient.name IN ('All-purpose flour', 'Onion')
         ORDER BY ingredient.name`,
      );
      expect(defaults).toEqual([
        {
          name: 'All-purpose flour',
          // What the app stores when a user confirms the same USDA cup.
          density_grams_per_ml: '0.528344105',
          portion_description: '1 cup',
          measure_unit: 'cup',
          gram_weight: '125.000000000',
          refuse_percent: '0.00',
          refuse_description: null,
        },
        {
          name: 'Onion',
          density_grams_per_ml: '0.676280454',
          portion_description: '1 cup, chopped',
          measure_unit: 'cup',
          gram_weight: '160.000000000',
          refuse_percent: '10.00',
          refuse_description: 'Stem ends, sprouts and defects',
        },
      ]);
    });

    it('changes nothing when run again', async () => {
      const before = await counts();

      await runInTransaction(seedMigration, 'up');

      expect(await counts()).toEqual(before);
    });

    it('allows one default per shared ingredient, alongside each user’s own', async () => {
      const flourId = await sharedIngredientId('All-purpose flour');

      await expect(insertDensity(flourId!, null)).rejects.toThrow(
        /uq_ingredient_density_shared/,
      );
      await insertDensity(flourId!, userId, 12.5);
      await expect(insertDensity(flourId!, userId)).rejects.toThrow(
        /uq_ingredient_density_user_ingredient/,
      );
    });

    it('rejects refuse of 100% or more', async () => {
      const onionId = await sharedIngredientId('Onion');

      await expect(insertDensity(onionId!, userId, 100)).rejects.toThrow(
        /chk_ingredient_density_refuse/,
      );
    });

    it('rolls back the seed but keeps shared ingredients that products use', async () => {
      const butterId = await sharedIngredientId('Butter');
      await query(
        `INSERT INTO "ingredient_products" ("ingredient_id", "package_unit_id", "product_name", "package_quantity", "user_id")
         VALUES ($1, $2, 'Butter, 1 lb', 1, $3)`,
        [butterId, unitId, userId],
      );

      await runInTransaction(seedMigration, 'down');

      expect(await counts()).toEqual({ ingredients: '1', densities: '0' });
      expect(await sharedIngredientId('Butter')).toBe(butterId);
    });

    it('rolls back to required owners once shared densities are gone', async () => {
      await runInTransaction(sharedDensitiesMigration, 'down');

      const [column] = await query<{ is_nullable: string }>(
        `SELECT "is_nullable" FROM information_schema.columns
         WHERE table_schema = $1 AND table_name = 'ingredient_densities' AND column_name = 'user_id'`,
        [schema],
      );
      expect(column.is_nullable).toBe('NO');
      const refuseColumns = await query(
        `SELECT "column_name" FROM information_schema.columns
         WHERE table_schema = $1 AND table_name = 'ingredient_densities' AND column_name LIKE 'refuse%'`,
        [schema],
      );
      expect(refuseColumns).toEqual([]);
    });
  },
);
