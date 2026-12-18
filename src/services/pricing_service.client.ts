import * as z from 'zod';
import { HttpError } from '../middleware/errorHandling/error';
import { logger } from '../middleware/logging.middleware';

const foodSearchResponseSchema = z.object({
  foods: z.array(
    z.object({
      fdcId: z.number().int().positive(),
      dataType: z.string(),
      description: z.string(),
      brandOwner: z.string().nullable().optional(),
    }),
  ),
});

const densitySuggestionsResponseSchema = z.object({
  suggestions: z.array(
    z.object({
      fdcId: z.number().int().positive(),
      dataType: z.string(),
      foodDescription: z.string(),
      portionId: z.number().int().positive(),
      portionAmount: z.string(),
      portionDescription: z.string(),
      measureUnit: z.string(),
      gramWeight: z.string(),
      densityGramsPerMl: z.string(),
      // USDA's refuse (peel, core, seeds) for the food, from SR Legacy.
      // Older pricing-service builds omit these fields.
      ndbNumber: z.number().int().positive().nullable().default(null),
      refusePercent: z.string().default('0'),
      refuseDescription: z.string().nullable().default(null),
    }),
  ),
});

// What a unit pair is missing when it doesn't convert. density: a volume to
// weight density; item_weight: the weight of one item; route: neither would
// link the units.
const conversionGapSchema = z.enum(['density', 'item_weight', 'route']);

export type ConversionGap = z.infer<typeof conversionGapSchema>;

const conversionCheckResponseSchema = z.object({
  pairs: z.array(
    z.object({
      fromUnitId: z.number().int().positive(),
      toUnitId: z.number().int().positive(),
      route: z.enum(['standard', 'conversion', 'density']).nullable(),
      missing: conversionGapSchema.nullable(),
    }),
  ),
});

export type ConversionCheckPair = z.infer<
  typeof conversionCheckResponseSchema
>['pairs'][number];

const pricingResponseSchema = z.object({
  knownSubtotal: z.string(),
  totalCost: z.string().nullable(),
  costPerServing: z.string().nullable(),
  currencyCode: z.string().nullable(),
  isComplete: z.boolean(),
  lines: z.array(
    z.object({
      recipeIngredientId: z.string(),
      ingredientId: z.string(),
      productId: z.string().nullable(),
      priceId: z.string().nullable(),
      cost: z.string().nullable(),
      currencyCode: z.string().nullable(),
      priceRecordedAt: z.string().nullable(),
      source: z.string().nullable(),
      issue: z
        .enum(['missing_product', 'missing_price', 'missing_conversion'])
        .nullable(),
      // Priced products that couldn't be compared with this line, and what
      // each is missing. Older pricing-service builds omit the list.
      skippedProducts: z
        .array(
          z.object({
            productId: z.string(),
            missing: conversionGapSchema,
          }),
        )
        .default([]),
    }),
  ),
});

export type PricingServiceUnit = {
  unitId: number;
  unitType: string;
  conversionToBase: string;
};

export type PricingServiceConversion = {
  ingredientId: string;
  fromUnitId: number;
  toUnitId: number;
  conversionFactor: string;
};

export const toPricingServiceUnit = (unit: {
  unitId: number;
  unitType: string;
  conversionToBase: string;
}): PricingServiceUnit => ({
  unitId: unit.unitId,
  unitType: unit.unitType,
  conversionToBase: unit.conversionToBase,
});

export const toPricingServiceConversion = (conversion: {
  ingredientId: string;
  fromUnitId: number;
  toUnitId: number;
  conversionFactor: string;
}): PricingServiceConversion => ({
  ingredientId: conversion.ingredientId,
  fromUnitId: conversion.fromUnitId,
  toUnitId: conversion.toUnitId,
  conversionFactor: conversion.conversionFactor,
});

export type PricingServiceLineInput = {
  recipeIngredientId: string;
  ingredientId: string;
  quantity: string;
  unit: PricingServiceUnit;
  // Edible grams per millilitre, and the share of the purchased weight that is
  // discarded. Pricing applies the refuse only when it converts by density.
  densityGramsPerMl: string | null;
  refusePercent: string;
  candidates: {
    productId: string;
    productName: string;
    ingredientId: string;
    packageQuantity: string;
    packageUnit: PricingServiceUnit;
    price: {
      priceId: string;
      productId: string;
      price: string;
      currencyCode: string;
      recordedAt: string;
      source: string;
    } | null;
  }[];
  conversions: PricingServiceConversion[];
};

export type ConversionCheckInput = {
  ingredientId: string;
  units: PricingServiceUnit[];
  pairs: { fromUnitId: number; toUnitId: number }[];
  densityGramsPerMl: string | null;
  refusePercent: string;
  conversions: PricingServiceConversion[];
};

export type PricingServiceResponse = z.infer<typeof pricingResponseSchema>;

const requestPricingService = async <T>(
  path: string,
  stage: string,
  parse: (value: unknown) => T,
  init: NonNullable<Parameters<typeof globalThis.fetch>[1]>,
  fetcher: typeof globalThis.fetch,
): Promise<T> => {
  const serviceUrl = process.env.PRICING_SERVICE_URL?.replace(/\/$/, '');
  const serviceToken = process.env.PRICING_SERVICE_TOKEN;
  if (!serviceUrl || !serviceToken) {
    throw new HttpError(503, 'Pricing service is not configured.');
  }

  let response: Awaited<ReturnType<typeof globalThis.fetch>>;
  try {
    response = await fetcher(`${serviceUrl}${path}`, {
      ...init,
      headers: {
        accept: 'application/json',
        authorization: `Bearer ${serviceToken}`,
        ...(init.body ? { 'content-type': 'application/json' } : {}),
        ...init.headers,
      },
      signal: globalThis.AbortSignal.timeout(15_000),
      cache: 'no-store',
    });
  } catch (error) {
    logger.error(
      {
        stage,
        errorType: error instanceof Error ? error.name : 'UnknownError',
      },
      'Pricing service request failed',
    );
    throw new HttpError(503, 'Pricing service is unavailable right now.');
  }

  if (!response.ok) {
    logger.error(
      { stage, statusCode: response.status },
      'Pricing service request failed',
    );
    throw new HttpError(
      response.status,
      'Unable to complete the pricing request right now.',
    );
  }

  try {
    return parse(await response.json());
  } catch (error) {
    logger.error(
      {
        stage,
        errorType: error instanceof Error ? error.name : 'UnknownError',
      },
      'Pricing service returned an invalid response',
    );
    throw new HttpError(502, 'Pricing service returned an invalid response.');
  }
};

export const searchUsdaFoods = (
  query: string,
  fetcher: typeof globalThis.fetch = globalThis.fetch,
) =>
  requestPricingService(
    '/v1/usda/foods/search',
    'USDA food search',
    (value) => foodSearchResponseSchema.parse(value).foods,
    { method: 'POST', body: JSON.stringify({ query }) },
    fetcher,
  );

export const getUsdaDensitySuggestions = (
  fdcId: number,
  fetcher: typeof globalThis.fetch = globalThis.fetch,
) =>
  requestPricingService(
    `/v1/usda/foods/${fdcId}/density-suggestions`,
    'USDA density suggestions',
    (value) => densitySuggestionsResponseSchema.parse(value).suggestions,
    { method: 'GET' },
    fetcher,
  );

/**
 * Prices a recipe. units lists every unit, so conversions can pass through
 * units no line or product uses (a cup to gram conversion pricing a product
 * sold by the pound).
 */
export const calculateRecipeCost = (
  lines: PricingServiceLineInput[],
  servings: number,
  units: PricingServiceUnit[],
  fetcher: typeof globalThis.fetch = globalThis.fetch,
) =>
  requestPricingService(
    '/v1/pricing/calculate',
    'recipe cost calculation',
    (value) => pricingResponseSchema.parse(value),
    { method: 'POST', body: JSON.stringify({ lines, servings, units }) },
    fetcher,
  );

/**
 * Asks whether each unit pair converts for one ingredient, using the same
 * rules as recipe costing but without a store or prices.
 */
export const checkConversions = (
  input: ConversionCheckInput,
  fetcher: typeof globalThis.fetch = globalThis.fetch,
) =>
  requestPricingService(
    '/v1/pricing/conversion-check',
    'conversion check',
    (value) => conversionCheckResponseSchema.parse(value).pairs,
    { method: 'POST', body: JSON.stringify(input) },
    fetcher,
  );
