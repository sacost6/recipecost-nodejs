import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Store locations become private to the user who created them.
 *
 * Existing stores were shared, so each one is split per user: a store goes to
 * every user whose products have prices there or who chose it as their default
 * store. The lowest user ID keeps the original row; every other user gets a
 * copy, and their prices and default store are repointed to it. Stores no one
 * uses are deleted.
 */
export class AddUserToStoreLocations1793700000000 implements MigrationInterface {
  name = 'AddUserToStoreLocations1793700000000';

  async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE "store_locations" ADD "user_id" bigint`,
    );
    // Copies share a retailer and store number with the original.
    await queryRunner.query(
      `ALTER TABLE "store_locations" DROP CONSTRAINT IF EXISTS "uq_store_location_number"`,
    );

    await queryRunner.query(`
      CREATE TEMP TABLE "store_users" AS
      SELECT pp."store_location_id", ip."user_id"
      FROM "product_prices" pp
      JOIN "ingredient_products" ip ON ip."product_id" = pp."product_id"
      WHERE pp."store_location_id" IS NOT NULL
      UNION
      SELECT u."default_store_location_id", u."user_id"
      FROM "users" u
      WHERE u."default_store_location_id" IS NOT NULL
    `);

    await queryRunner.query(`
      UPDATE "store_locations" sl
      SET "user_id" = owner."user_id"
      FROM (
        SELECT "store_location_id", MIN("user_id") AS "user_id"
        FROM "store_users"
        GROUP BY "store_location_id"
      ) owner
      WHERE owner."store_location_id" = sl."store_location_id"
    `);

    const copies: Array<{ store_location_id: string; user_id: string }> =
      await queryRunner.query(`
        SELECT su."store_location_id", su."user_id"
        FROM "store_users" su
        JOIN "store_locations" sl ON sl."store_location_id" = su."store_location_id"
        WHERE su."user_id" <> sl."user_id"
        ORDER BY su."store_location_id", su."user_id"
      `);

    for (const copy of copies) {
      const [inserted]: Array<{ store_location_id: string }> =
        await queryRunner.query(
          `INSERT INTO "store_locations" ("user_id", "retailer_id", "store_number", "kroger_location_id", "address_line1", "address_line2", "city", "state_code", "postal_code", "country_code")
           SELECT $2, "retailer_id", "store_number", "kroger_location_id", "address_line1", "address_line2", "city", "state_code", "postal_code", "country_code"
           FROM "store_locations" WHERE "store_location_id" = $1
           RETURNING "store_location_id"`,
          [copy.store_location_id, copy.user_id],
        );
      await queryRunner.query(
        `UPDATE "product_prices" pp SET "store_location_id" = $3
         FROM "ingredient_products" ip
         WHERE ip."product_id" = pp."product_id"
           AND pp."store_location_id" = $1 AND ip."user_id" = $2`,
        [copy.store_location_id, copy.user_id, inserted.store_location_id],
      );
      await queryRunner.query(
        `UPDATE "users" SET "default_store_location_id" = $3
         WHERE "default_store_location_id" = $1 AND "user_id" = $2`,
        [copy.store_location_id, copy.user_id, inserted.store_location_id],
      );
    }

    await queryRunner.query(`DROP TABLE "store_users"`);

    // Stores with no prices and no user defaulting to them have no owner.
    await queryRunner.query(
      `DELETE FROM "store_locations" WHERE "user_id" IS NULL`,
    );

    await queryRunner.query(
      `ALTER TABLE "store_locations" ALTER COLUMN "user_id" SET NOT NULL`,
    );
    await queryRunner.query(
      `ALTER TABLE "store_locations" ADD CONSTRAINT "FK_store_locations_user" FOREIGN KEY ("user_id") REFERENCES "users"("user_id") ON DELETE CASCADE ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `CREATE INDEX "idx_store_locations_user_id" ON "store_locations" ("user_id")`,
    );
    await queryRunner.query(
      `ALTER TABLE "store_locations" ADD CONSTRAINT "uq_store_location_number" UNIQUE ("user_id", "retailer_id", "store_number")`,
    );
  }

  /**
   * Drops ownership but does not merge the per-user copies back together, so
   * the old (retailer, store number) constraint is not restored.
   */
  async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE "store_locations" DROP CONSTRAINT "uq_store_location_number"`,
    );
    await queryRunner.query(`DROP INDEX "idx_store_locations_user_id"`);
    await queryRunner.query(
      `ALTER TABLE "store_locations" DROP CONSTRAINT "FK_store_locations_user"`,
    );
    await queryRunner.query(
      `ALTER TABLE "store_locations" DROP COLUMN "user_id"`,
    );
  }
}
