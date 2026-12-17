import { HttpError } from '../middleware/errorHandling/error';
import { ingredientProductRepository } from '../repositories/ingredient_product.repo';
import { ingredientUnitConversionRepository } from '../repositories/ingredient_unit_conversion.repo';
import { recipeIngredientRepository } from '../repositories/recipe_ingredient.repo';
import { unitRepository } from '../repositories/unit.repo';
import type { UnitType } from '../entities/Unit';
import { getIngredientByIdService } from './ingredient.service';
import { findEffectiveDensity } from './ingredient_density.service';
import {
  checkConversions,
  toPricingServiceConversion,
  toPricingServiceUnit,
  type ConversionCheckPair,
} from './pricing_service.client';

export type ConversionCheckProduct = {
  productId: string;
  productName: string;
  unitId: number;
  unitType: UnitType;
  unit: string;
  // How the recipe's unit reaches the product's, or null when it can't.
  route: ConversionCheckPair['route'];
  // What would let it convert, when it can't.
  missing: ConversionCheckPair['missing'];
};

export type ConversionCheckUse = {
  recipeIngredientId: string;
  recipeId: string;
  recipeName: string;
  unitId: number;
  unitType: UnitType;
  unit: string;
  products: ConversionCheckProduct[];
};

const pairKey = (fromUnitId: number, toUnitId: number) =>
  `${fromUnitId}:${toUnitId}`;

/**
 * For each of the user's recipe lines that use an ingredient, whether its unit
 * converts to each of the user's products for that ingredient. Store and price
 * don't matter here; the pricing service applies the same rules as when it
 * costs a recipe, so the ingredient page and the recipe builder agree.
 */
export const getIngredientConversionCheckService = async (
  userId: string,
  ingredientId: string,
): Promise<{ uses: ConversionCheckUse[] }> => {
  await getIngredientByIdService(userId, ingredientId);
  const [lines, products] = await Promise.all([
    recipeIngredientRepository.find({
      where: { ingredientId, recipe: { userId } },
      relations: { recipe: true, unit: true },
      order: {
        recipe: { name: 'ASC' },
        sortOrder: 'ASC',
        recipeIngredientId: 'ASC',
      },
    }),
    ingredientProductRepository.find({
      where: { userId, ingredientId },
      relations: { packageUnit: true },
      order: { productName: 'ASC', productId: 'ASC' },
    }),
  ]);

  const pairs = new Map<string, { fromUnitId: number; toUnitId: number }>();
  for (const line of lines) {
    for (const product of products) {
      pairs.set(pairKey(line.unitId, product.packageUnitId), {
        fromUnitId: line.unitId,
        toUnitId: product.packageUnitId,
      });
    }
  }

  const results = new Map<string, ConversionCheckPair>();
  if (pairs.size > 0) {
    const [units, conversions, density] = await Promise.all([
      unitRepository.find(),
      ingredientUnitConversionRepository.find({ where: { ingredientId } }),
      findEffectiveDensity(userId, ingredientId),
    ]);
    const checked = await checkConversions({
      ingredientId,
      units: units.map(toPricingServiceUnit),
      pairs: [...pairs.values()],
      densityGramsPerMl: density?.densityGramsPerMl ?? null,
      refusePercent: density?.refusePercent ?? '0',
      conversions: conversions.map(toPricingServiceConversion),
    });
    for (const pair of checked) {
      results.set(pairKey(pair.fromUnitId, pair.toUnitId), pair);
    }
  }

  return {
    uses: lines.map((line) => ({
      recipeIngredientId: line.recipeIngredientId,
      recipeId: line.recipeId,
      recipeName: line.recipe.name,
      unitId: line.unitId,
      unitType: line.unit.unitType,
      unit: line.unit.abbreviation,
      products: products.map((product) => {
        const result = results.get(pairKey(line.unitId, product.packageUnitId));
        if (!result) {
          throw new HttpError(
            502,
            'Pricing service returned an invalid response.',
          );
        }
        return {
          productId: product.productId,
          productName: product.productName,
          unitId: product.packageUnitId,
          unitType: product.packageUnit.unitType,
          unit: product.packageUnit.abbreviation,
          route: result.route,
          missing: result.missing,
        };
      }),
    })),
  };
};
