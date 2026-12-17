import { MigrationInterface, QueryRunner } from 'typeorm';
import {
  sharedDensities,
  sharedIngredients,
} from './data/shared-ingredient-defaults-2026-12';

/**
 * Adds the reviewed shared ingredients and their default densities from
 * backend/data/ingredient_defaults/, so a recipe can cost "1 cup flour" against
 * a bag sold by weight with no setup. Users can still confirm their own density,
 * which takes precedence.
 *
 * Categories are matched by name and left empty where one doesn't exist. A
 * shared ingredient or default that already exists is kept as it is.
 */
export class SeedSharedIngredientDefaults1793900000000 implements MigrationInterface {
  name = 'SeedSharedIngredientDefaults1793900000000';

  async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `INSERT INTO "ingredients" ("name", "category_id", "user_id")
       SELECT seed.name, category.category_id, NULL
       FROM unnest($1::text[], $2::text[]) AS seed(name, category)
       LEFT JOIN "ingredient_categories" category ON category.name = seed.category
       ON CONFLICT ("name") WHERE "user_id" IS NULL DO NOTHING`,
      [
        sharedIngredients.map((ingredient) => ingredient.name),
        sharedIngredients.map((ingredient) => ingredient.category),
      ],
    );

    await queryRunner.query(
      `INSERT INTO "ingredient_densities" (
         "ingredient_id", "user_id", "density_grams_per_ml", "fdc_id", "data_type",
         "food_description", "portion_id", "portion_amount", "portion_description",
         "measure_unit", "gram_weight", "refuse_percent", "refuse_description", "confirmed_at"
       )
       SELECT ingredient.ingredient_id, NULL, seed.density, seed.fdc_id, seed.data_type,
              seed.food_description, seed.portion_id, seed.portion_amount, seed.portion_description,
              seed.measure_unit, seed.gram_weight, seed.refuse_percent, seed.refuse_description, now()
       FROM unnest(
         $1::text[], $2::numeric[], $3::integer[], $4::text[], $5::text[], $6::integer[],
         $7::numeric[], $8::text[], $9::text[], $10::numeric[], $11::numeric[], $12::text[]
       ) AS seed(
         ingredient, density, fdc_id, data_type, food_description, portion_id,
         portion_amount, portion_description, measure_unit, gram_weight, refuse_percent, refuse_description
       )
       JOIN "ingredients" ingredient
         ON ingredient.user_id IS NULL AND ingredient.name = seed.ingredient
       ON CONFLICT ("ingredient_id") WHERE "user_id" IS NULL DO NOTHING`,
      [
        sharedDensities.map((density) => density.ingredient),
        sharedDensities.map((density) => density.densityGramsPerMl),
        sharedDensities.map((density) => density.fdcId),
        sharedDensities.map((density) => density.dataType),
        sharedDensities.map((density) => density.foodDescription),
        sharedDensities.map((density) => density.portionId),
        sharedDensities.map((density) => density.portionAmount),
        sharedDensities.map((density) => density.portionDescription),
        sharedDensities.map((density) => density.measureUnit),
        sharedDensities.map((density) => density.gramWeight),
        sharedDensities.map((density) => density.refusePercent),
        sharedDensities.map((density) => density.refuseDescription),
      ],
    );
  }

  async down(queryRunner: QueryRunner): Promise<void> {
    const names = sharedIngredients.map((ingredient) => ingredient.name);
    await queryRunner.query(
      `DELETE FROM "ingredient_densities" density
       USING "ingredients" ingredient
       WHERE density.ingredient_id = ingredient.ingredient_id
         AND density.user_id IS NULL
         AND ingredient.user_id IS NULL
         AND ingredient.name = ANY($1::text[])`,
      [names],
    );
    // Products and recipe lines that use a shared ingredient keep it.
    await queryRunner.query(
      `DELETE FROM "ingredients" ingredient
       WHERE ingredient.user_id IS NULL
         AND ingredient.name = ANY($1::text[])
         AND NOT EXISTS (SELECT 1 FROM "ingredient_products" product WHERE product.ingredient_id = ingredient.ingredient_id)
         AND NOT EXISTS (SELECT 1 FROM "recipe_ingredients" line WHERE line.ingredient_id = ingredient.ingredient_id)`,
      [names],
    );
  }
}
