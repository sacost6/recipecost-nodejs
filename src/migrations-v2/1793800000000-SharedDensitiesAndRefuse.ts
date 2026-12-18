import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Lets a shared ingredient carry a default density, stored with no owner, and
 * stores refuse with every density: the share of the ingredient as bought that
 * isn't eaten, applied when pricing a volume against a product sold by weight.
 *
 * Each user keeps at most one density per ingredient (the existing unique
 * constraint), and each shared ingredient has at most one default. Existing
 * densities start at 0% refuse, so their costs don't change.
 */
export class SharedDensitiesAndRefuse1793800000000 implements MigrationInterface {
  name = 'SharedDensitiesAndRefuse1793800000000';

  async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE "ingredient_densities" ALTER COLUMN "user_id" DROP NOT NULL`,
    );
    await queryRunner.query(
      `ALTER TABLE "ingredient_densities" ADD "refuse_percent" numeric(5,2) NOT NULL DEFAULT 0`,
    );
    await queryRunner.query(
      `ALTER TABLE "ingredient_densities" ADD "refuse_description" character varying(200)`,
    );
    await queryRunner.query(
      `ALTER TABLE "ingredient_densities" ADD CONSTRAINT "chk_ingredient_density_refuse" CHECK ("refuse_percent" >= 0 AND "refuse_percent" < 100)`,
    );
    await queryRunner.query(
      `CREATE UNIQUE INDEX "uq_ingredient_density_shared" ON "ingredient_densities" ("ingredient_id") WHERE "user_id" IS NULL`,
    );
  }

  async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP INDEX "uq_ingredient_density_shared"`);
    await queryRunner.query(
      `DELETE FROM "ingredient_densities" WHERE "user_id" IS NULL`,
    );
    await queryRunner.query(
      `ALTER TABLE "ingredient_densities" DROP CONSTRAINT "chk_ingredient_density_refuse"`,
    );
    await queryRunner.query(
      `ALTER TABLE "ingredient_densities" DROP COLUMN "refuse_description"`,
    );
    await queryRunner.query(
      `ALTER TABLE "ingredient_densities" DROP COLUMN "refuse_percent"`,
    );
    await queryRunner.query(
      `ALTER TABLE "ingredient_densities" ALTER COLUMN "user_id" SET NOT NULL`,
    );
  }
}
