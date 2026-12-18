import * as z from 'zod';
import {
  positiveBigintIdSchema,
  positiveIntegerSchema,
  stringSchema,
} from './common.schema';

// The share of the purchased weight that is discarded (peel, core, seeds):
// 0 up to 99.99, as stored in numeric(5,2).
const refusePercentSchema = z
  .string()
  .trim()
  .regex(
    /^\d{1,2}(?:\.\d{1,2})?$/,
    'Refuse must be a percentage from 0 to 99.99 with up to 2 decimal places',
  );

export const ingredientDensityParamsSchema = z.object({
  params: z.object({ ingredientId: positiveBigintIdSchema }),
});

export const searchIngredientDensityFoodsSchema =
  ingredientDensityParamsSchema.extend({
    body: z.strictObject({
      query: stringSchema.min(2).max(200).optional(),
    }),
  });

export const ingredientDensitySuggestionsSchema = z.object({
  params: z.object({
    ingredientId: positiveBigintIdSchema,
    fdcId: z.coerce.number().int().positive().max(2147483647),
  }),
});

export const saveIngredientDensitySchema = ingredientDensityParamsSchema.extend(
  {
    body: z.strictObject({
      fdcId: positiveIntegerSchema,
      portionId: positiveIntegerSchema,
      // Omitted means USDA's refuse for the food.
      refusePercent: refusePercentSchema.optional(),
    }),
  },
);

export const updateIngredientDensityRefuseSchema =
  ingredientDensityParamsSchema.extend({
    body: z.strictObject({ refusePercent: refusePercentSchema }),
  });

export type IngredientDensityParams = z.infer<
  typeof ingredientDensityParamsSchema
>['params'];
export type SearchIngredientDensityFoodsInput = z.infer<
  typeof searchIngredientDensityFoodsSchema
>['body'];
export type IngredientDensitySuggestionsParams = z.infer<
  typeof ingredientDensitySuggestionsSchema
>['params'];
export type SaveIngredientDensityInput = z.infer<
  typeof saveIngredientDensitySchema
>['body'];
export type UpdateIngredientDensityRefuseInput = z.infer<
  typeof updateIngredientDensityRefuseSchema
>['body'];
