import { MigrationInterface, QueryRunner } from 'typeorm';
import {
  ingredientCategories,
  retailers,
  units,
} from './data/reference-data-2026-12';

/**
 * Creates what every database needs before anyone signs in: the session table
 * and the units, ingredient categories and retailers. Until now these came
 * from connect-pg-simple, which creates its table only when allowed to, and
 * from SQL seeds run by hand, so a new database started without them.
 *
 * Safe on a database that already has them, such as dev: the session table is
 * created only if it's missing, and rows with an existing name are skipped.
 * Rows are inserted in list order, so a new database gives them the same IDs
 * as dev.
 *
 * Runs before SeedSharedIngredientDefaults, which matches categories by name.
 * TypeORM runs a pending migration even when a later one has already run.
 */
export class ReferenceDataAndSessionTable1793750000000 implements MigrationInterface {
  name = 'ReferenceDataAndSessionTable1793750000000';

  async up(queryRunner: QueryRunner): Promise<void> {
    // connect-pg-simple's table.sql, made safe to run against an existing table.
    await queryRunner.query(
      `CREATE TABLE IF NOT EXISTS "session" (
         "sid" character varying NOT NULL,
         "sess" json NOT NULL,
         "expire" TIMESTAMP(6) NOT NULL,
         CONSTRAINT "session_pkey" PRIMARY KEY ("sid")
       )`,
    );
    await queryRunner.query(
      `CREATE INDEX IF NOT EXISTS "IDX_session_expire" ON "session" ("expire")`,
    );

    await queryRunner.query(
      `INSERT INTO "units" ("name", "abbreviation", "unit_type", "conversion_to_base")
       SELECT seed.name, seed.abbreviation, seed.unit_type, seed.conversion_to_base
       FROM unnest($1::text[], $2::text[], $3::text[], $4::numeric[])
         WITH ORDINALITY AS seed(name, abbreviation, unit_type, conversion_to_base, position)
       ORDER BY seed.position
       ON CONFLICT DO NOTHING`,
      [
        units.map((unit) => unit.name),
        units.map((unit) => unit.abbreviation),
        units.map((unit) => unit.unitType),
        units.map((unit) => unit.conversionToBase),
      ],
    );

    await queryRunner.query(
      `INSERT INTO "ingredient_categories" ("name")
       SELECT seed.name
       FROM unnest($1::text[]) WITH ORDINALITY AS seed(name, position)
       ORDER BY seed.position
       ON CONFLICT ("name") DO NOTHING`,
      [ingredientCategories],
    );

    await queryRunner.query(
      `INSERT INTO "retailers" ("name", "website_url")
       SELECT seed.name, seed.website_url
       FROM unnest($1::text[], $2::text[]) WITH ORDINALITY AS seed(name, website_url, position)
       ORDER BY seed.position
       ON CONFLICT ("name") DO NOTHING`,
      [
        retailers.map((retailer) => retailer.name),
        retailers.map((retailer) => retailer.websiteUrl),
      ],
    );
  }

  async down(queryRunner: QueryRunner): Promise<void> {
    // Rows that something uses stay. A used category is kept too, though its
    // foreign key would allow the delete, so no ingredient silently loses it.
    await queryRunner.query(
      `DELETE FROM "retailers" retailer
       WHERE retailer.name = ANY($1::text[])
         AND NOT EXISTS (SELECT 1 FROM "store_locations" store WHERE store.retailer_id = retailer.retailer_id)
         AND NOT EXISTS (SELECT 1 FROM "product_prices" price WHERE price.retailer_id = retailer.retailer_id)`,
      [retailers.map((retailer) => retailer.name)],
    );
    await queryRunner.query(
      `DELETE FROM "ingredient_categories" category
       WHERE category.name = ANY($1::text[])
         AND NOT EXISTS (SELECT 1 FROM "ingredients" ingredient WHERE ingredient.category_id = category.category_id)`,
      [ingredientCategories],
    );
    await queryRunner.query(
      `DELETE FROM "units" unit
       WHERE unit.name = ANY($1::text[])
         AND NOT EXISTS (SELECT 1 FROM "ingredient_products" product WHERE product.package_unit_id = unit.unit_id)
         AND NOT EXISTS (SELECT 1 FROM "recipe_ingredients" line WHERE line.unit_id = unit.unit_id)
         AND NOT EXISTS (
           SELECT 1 FROM "ingredient_unit_conversions" conversion
           WHERE conversion.from_unit_id = unit.unit_id OR conversion.to_unit_id = unit.unit_id
         )`,
      [units.map((unit) => unit.name)],
    );
    // The session table stays: it may predate this migration (connect-pg-simple
    // creates it when missing), and dropping it would sign everyone out.
  }
}
