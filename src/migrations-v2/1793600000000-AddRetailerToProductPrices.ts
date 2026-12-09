import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Prices always belong to a retailer; the specific store location is optional.
 */
export class AddRetailerToProductPrices1793600000000 implements MigrationInterface {
  name = 'AddRetailerToProductPrices1793600000000';

  async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE "product_prices" ADD "retailer_id" bigint`,
    );
    await queryRunner.query(
      `UPDATE "product_prices" AS pp SET "retailer_id" = sl."retailer_id" FROM "store_locations" AS sl WHERE sl."store_location_id" = pp."store_location_id"`,
    );
    await queryRunner.query(
      `ALTER TABLE "product_prices" ALTER COLUMN "retailer_id" SET NOT NULL`,
    );
    await queryRunner.query(
      `ALTER TABLE "product_prices" ADD CONSTRAINT "FK_product_prices_retailer" FOREIGN KEY ("retailer_id") REFERENCES "retailers"("retailer_id") ON DELETE RESTRICT ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `CREATE INDEX "idx_product_prices_retailer_id" ON "product_prices" ("retailer_id")`,
    );
    await queryRunner.query(
      `ALTER TABLE "product_prices" ALTER COLUMN "store_location_id" DROP NOT NULL`,
    );
    // The existing (product, store, recorded_at) constraint does not cover
    // store-less rows, since NULLs are distinct.
    await queryRunner.query(
      `CREATE UNIQUE INDEX "uq_product_price_retailer_observation" ON "product_prices" ("product_id", "retailer_id", "recorded_at") WHERE "store_location_id" IS NULL`,
    );
  }

  async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `DELETE FROM "product_prices" WHERE "store_location_id" IS NULL`,
    );
    await queryRunner.query(
      `DROP INDEX "uq_product_price_retailer_observation"`,
    );
    await queryRunner.query(
      `ALTER TABLE "product_prices" ALTER COLUMN "store_location_id" SET NOT NULL`,
    );
    await queryRunner.query(`DROP INDEX "idx_product_prices_retailer_id"`);
    await queryRunner.query(
      `ALTER TABLE "product_prices" DROP CONSTRAINT "FK_product_prices_retailer"`,
    );
    await queryRunner.query(
      `ALTER TABLE "product_prices" DROP COLUMN "retailer_id"`,
    );
  }
}
