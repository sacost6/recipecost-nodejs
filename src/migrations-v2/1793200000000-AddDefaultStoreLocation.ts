import { MigrationInterface, QueryRunner } from 'typeorm';

export class AddDefaultStoreLocation1793200000000 implements MigrationInterface {
  name = 'AddDefaultStoreLocation1793200000000';

  async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE "users" ADD "default_store_location_id" bigint`,
    );
    await queryRunner.query(
      `ALTER TABLE "users" ADD CONSTRAINT "FK_users_default_store_location" FOREIGN KEY ("default_store_location_id") REFERENCES "store_locations"("store_location_id") ON DELETE SET NULL ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `CREATE INDEX "idx_users_default_store_location_id" ON "users" ("default_store_location_id")`,
    );
  }

  async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP INDEX "idx_users_default_store_location_id"`);
    await queryRunner.query(
      `ALTER TABLE "users" DROP CONSTRAINT "FK_users_default_store_location"`,
    );
    await queryRunner.query(
      `ALTER TABLE "users" DROP COLUMN "default_store_location_id"`,
    );
  }
}
