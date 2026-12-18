import { IsNull } from 'typeorm';
import { HttpError } from '../middleware/errorHandling/error';
import { recipeRepository } from '../repositories/recipe.repo';
import { ingredientProductRepository } from '../repositories/ingredient_product.repo';
import { productPriceRepository } from '../repositories/product_price.repo';
import { ingredientUnitConversionRepository } from '../repositories/ingredient_unit_conversion.repo';
import { unitRepository } from '../repositories/unit.repo';
import { getStoreLocationByIdService } from './store_location.service';
import { findEffectiveDensity } from './ingredient_density.service';
import {
  calculateRecipeCost,
  toPricingServiceConversion,
  toPricingServiceUnit,
  type ConversionGap,
  type PricingServiceLineInput,
} from './pricing_service.client';

export type RecipeCostLine = {
  recipeIngredientId: string;
  ingredientId: string;
  ingredientName: string;
  quantity: string;
  unit: string;
  productId: string | null;
  productName: string | null;
  source: string | null;
  priceRecordedAt: Date | null;
  cost: string | null;
  issue: 'missing_product' | 'missing_price' | 'missing_conversion' | null;
  // Priced products left out of the comparison because this line's unit
  // doesn't convert to theirs, and what each is missing.
  skippedProducts: {
    productId: string;
    productName: string | null;
    missing: ConversionGap;
  }[];
  // Some product was left out only for want of a density.
  densityNeeded: boolean;
};

export const getRecipePricingService = async (
  userId: string,
  recipeId: string,
  storeLocationId: string,
) => {
  const recipe = await recipeRepository.findOne({
    where: { recipeId, userId },
    relations: { ingredients: { ingredient: true, unit: true } },
  });
  if (!recipe) throw new HttpError(404, 'Recipe not found');
  const store = await getStoreLocationByIdService(userId, storeLocationId);

  const orderedLines = [...recipe.ingredients].sort(
    (a, b) => a.sortOrder - b.sortOrder,
  );
  // Every unit, so conversions can pass through units no line or product uses.
  const units = await unitRepository.find();
  const requestLines: PricingServiceLineInput[] = [];
  const lineDetails = new Map<
    string,
    {
      ingredientName: string;
      quantity: string;
      unit: string;
      productNames: Map<string, string>;
    }
  >();

  for (const line of orderedLines) {
    const [candidates, conversions, density] = await Promise.all([
      ingredientProductRepository.find({
        where: { userId, ingredientId: line.ingredientId },
        relations: { packageUnit: true },
      }),
      ingredientUnitConversionRepository.find({
        where: { ingredientId: line.ingredientId },
      }),
      findEffectiveDensity(userId, line.ingredientId),
    ]);

    const productNames = new Map<string, string>();
    const productCandidates = await Promise.all(
      candidates.map(async (product) => {
        productNames.set(product.productId, product.productName);
        const prices = await productPriceRepository.find({
          // Store-specific prices, plus prices logged for the store's
          // retailer without a specific store.
          where: [
            { productId: product.productId, storeLocationId },
            {
              productId: product.productId,
              retailerId: store.retailerId,
              storeLocationId: IsNull(),
            },
          ],
          order: { recordedAt: 'DESC', priceId: 'DESC' },
          take: 1,
        });
        const price = prices[0];

        return {
          productId: product.productId,
          productName: product.productName,
          ingredientId: product.ingredientId,
          packageQuantity: product.packageQuantity,
          packageUnit: toPricingServiceUnit(product.packageUnit),
          price: price
            ? {
                priceId: price.priceId,
                productId: price.productId,
                price: price.price,
                currencyCode: price.currencyCode.trim(),
                recordedAt: price.recordedAt.toISOString(),
                source: price.source,
              }
            : null,
        };
      }),
    );

    requestLines.push({
      recipeIngredientId: line.recipeIngredientId,
      ingredientId: line.ingredientId,
      quantity: line.quantity,
      unit: toPricingServiceUnit(line.unit),
      densityGramsPerMl: density?.densityGramsPerMl ?? null,
      refusePercent: density?.refusePercent ?? '0',
      candidates: productCandidates,
      conversions: conversions.map(toPricingServiceConversion),
    });

    lineDetails.set(line.recipeIngredientId, {
      ingredientName: line.ingredient.name,
      quantity: line.quantity,
      unit: line.unit.abbreviation,
      productNames,
    });
  }

  const calculated = await calculateRecipeCost(
    requestLines,
    recipe.servings,
    units.map(toPricingServiceUnit),
  );
  const calculatedLines = new Map(
    calculated.lines.map((line) => [line.recipeIngredientId, line]),
  );
  const lines: RecipeCostLine[] = orderedLines.map((recipeLine) => {
    const result = calculatedLines.get(recipeLine.recipeIngredientId);
    const details = lineDetails.get(recipeLine.recipeIngredientId)!;
    return {
      recipeIngredientId: recipeLine.recipeIngredientId,
      ingredientId: recipeLine.ingredientId,
      ingredientName: details.ingredientName,
      quantity: details.quantity,
      unit: details.unit,
      productId:
        result?.productId ??
        (result?.issue === 'missing_price'
          ? (requestLines.find(
              (requestLine) =>
                requestLine.recipeIngredientId ===
                recipeLine.recipeIngredientId,
            )?.candidates[0]?.productId ?? null)
          : null),
      productName: result?.productId
        ? (details.productNames.get(result.productId) ?? null)
        : result?.issue === 'missing_price'
          ? (requestLines.find(
              (requestLine) =>
                requestLine.recipeIngredientId ===
                recipeLine.recipeIngredientId,
            )?.candidates[0]?.productName ?? null)
          : null,
      source: result?.source ?? null,
      priceRecordedAt: result?.priceRecordedAt
        ? new Date(result.priceRecordedAt)
        : null,
      cost: result?.cost ?? null,
      issue: result ? result.issue : 'missing_conversion',
      skippedProducts: (result?.skippedProducts ?? []).map((product) => ({
        productId: product.productId,
        productName: details.productNames.get(product.productId) ?? null,
        missing: product.missing,
      })),
      densityNeeded: (result?.skippedProducts ?? []).some(
        (product) => product.missing === 'density',
      ),
    };
  });

  return {
    recipeId,
    storeLocationId,
    servings: recipe.servings,
    lines,
    knownSubtotal: calculated.knownSubtotal,
    totalCost: calculated.totalCost,
    costPerServing: calculated.costPerServing,
    currencyCode: calculated.currencyCode,
    isComplete: calculated.isComplete,
  };
};

export const getRecipesPricingService = async (
  userId: string,
  storeLocationId: string,
) => {
  await getStoreLocationByIdService(userId, storeLocationId);
  const recipes = await recipeRepository.find({
    where: { userId },
    order: { name: 'ASC', recipeId: 'ASC' },
  });
  const pricing = await Promise.all(
    recipes.map((recipe) =>
      getRecipePricingService(userId, recipe.recipeId, storeLocationId),
    ),
  );
  const recipeNameById = new Map(
    recipes.map((recipe) => [recipe.recipeId, recipe.name]),
  );
  return pricing.map((item) => ({
    recipeId: item.recipeId,
    recipeName: recipeNameById.get(item.recipeId) ?? '',
    storeLocationId: item.storeLocationId,
    servings: item.servings,
    knownSubtotal: item.knownSubtotal,
    totalCost: item.totalCost,
    costPerServing: item.costPerServing,
    currencyCode: item.currencyCode,
    isComplete: item.isComplete,
    missingLineCount: item.lines.filter((line) => line.cost === null).length,
    lineCount: item.lines.length,
  }));
};
