import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { HttpError } from '../../middleware/errorHandling/error';
import {
  calculateRecipeCost,
  checkConversions,
  getUsdaDensitySuggestions,
} from '../pricing_service.client';

const jsonResponse = (body: unknown, status = 200) =>
  new globalThis.Response(JSON.stringify(body), { status });

const requestBody = (fetcher: ReturnType<typeof vi.fn>) =>
  JSON.parse(String(fetcher.mock.calls[0][1]?.body)) as unknown;

const gram = { unitId: 1, unitType: 'weight', conversionToBase: '1' };
const pound = {
  unitId: 7,
  unitType: 'weight',
  conversionToBase: '453.59237',
};
const cup = {
  unitId: 12,
  unitType: 'volume',
  conversionToBase: '236.5882365',
};

const pricedLine = {
  recipeIngredientId: '41',
  ingredientId: '51',
  productId: '61',
  priceId: '71',
  cost: '0.73',
  currencyCode: 'USD',
  priceRecordedAt: '2026-12-01T00:00:00Z',
  source: 'manual',
  issue: null,
};
const pricing = {
  knownSubtotal: '0.73',
  totalCost: '0.73',
  costPerServing: '0.73',
  currencyCode: 'USD',
  isComplete: true,
};

beforeEach(() => {
  vi.stubEnv('PRICING_SERVICE_URL', 'http://pricing-service:8080/');
  vi.stubEnv('PRICING_SERVICE_TOKEN', 'internal-token');
});

afterEach(() => {
  vi.unstubAllEnvs();
});

describe('pricing service client', () => {
  it('sends the unit list with the recipe and reads skipped products', async () => {
    const fetcher = vi.fn<typeof globalThis.fetch>().mockResolvedValue(
      jsonResponse({
        ...pricing,
        lines: [
          {
            ...pricedLine,
            skippedProducts: [{ productId: '62', missing: 'density' }],
          },
        ],
      }),
    );

    const result = await calculateRecipeCost(
      [],
      1,
      [gram, pound, cup],
      fetcher,
    );

    expect(String(fetcher.mock.calls[0][0])).toBe(
      'http://pricing-service:8080/v1/pricing/calculate',
    );
    expect(requestBody(fetcher)).toEqual({
      lines: [],
      servings: 1,
      units: [gram, pound, cup],
    });
    expect(result.lines[0].skippedProducts).toEqual([
      { productId: '62', missing: 'density' },
    ]);
  });

  it('treats a line without skipped products as having none', async () => {
    const fetcher = vi
      .fn<typeof globalThis.fetch>()
      .mockResolvedValue(jsonResponse({ ...pricing, lines: [pricedLine] }));

    const result = await calculateRecipeCost([], 1, [], fetcher);

    expect(result.lines[0].skippedProducts).toEqual([]);
  });

  it('rejects a gap it does not know as an invalid response', async () => {
    const fetcher = vi.fn<typeof globalThis.fetch>().mockResolvedValue(
      jsonResponse({
        ...pricing,
        lines: [
          {
            ...pricedLine,
            skippedProducts: [{ productId: '62', missing: 'colour' }],
          },
        ],
      }),
    );

    await expect(calculateRecipeCost([], 1, [], fetcher)).rejects.toEqual(
      new HttpError(502, 'Pricing service returned an invalid response.'),
    );
  });

  it('asks which unit pairs convert for an ingredient', async () => {
    const pairs = [
      { fromUnitId: 12, toUnitId: 7, route: 'density', missing: null },
      { fromUnitId: 3, toUnitId: 7, route: null, missing: 'item_weight' },
    ];
    const fetcher = vi
      .fn<typeof globalThis.fetch>()
      .mockResolvedValue(jsonResponse({ pairs }));
    const input = {
      ingredientId: '51',
      units: [gram, pound, cup],
      pairs: [
        { fromUnitId: 12, toUnitId: 7 },
        { fromUnitId: 3, toUnitId: 7 },
      ],
      densityGramsPerMl: '0.528344105',
      refusePercent: '0.00',
      conversions: [],
    };

    await expect(checkConversions(input, fetcher)).resolves.toEqual(pairs);
    expect(String(fetcher.mock.calls[0][0])).toBe(
      'http://pricing-service:8080/v1/pricing/conversion-check',
    );
    expect(fetcher.mock.calls[0][1]).toMatchObject({ method: 'POST' });
    expect(requestBody(fetcher)).toEqual(input);
  });

  it("reads USDA's refuse with each density suggestion", async () => {
    const suggestion = {
      fdcId: 170000,
      dataType: 'SR Legacy',
      foodDescription: 'Onions, raw',
      portionId: 85855,
      portionAmount: '1',
      portionDescription: '1 cup, chopped',
      measureUnit: 'cup',
      gramWeight: '160',
      densityGramsPerMl: '0.676280454',
    };
    const fetcher = vi.fn<typeof globalThis.fetch>().mockResolvedValue(
      jsonResponse({
        suggestions: [
          {
            ...suggestion,
            ndbNumber: 11282,
            refusePercent: '10',
            refuseDescription: 'Stem ends, sprouts and defects',
          },
          // An older pricing-service build sends no refuse fields.
          { ...suggestion, portionId: 85856 },
        ],
      }),
    );

    await expect(getUsdaDensitySuggestions(170000, fetcher)).resolves.toEqual([
      {
        ...suggestion,
        ndbNumber: 11282,
        refusePercent: '10',
        refuseDescription: 'Stem ends, sprouts and defects',
      },
      {
        ...suggestion,
        portionId: 85856,
        ndbNumber: null,
        refusePercent: '0',
        refuseDescription: null,
      },
    ]);
  });
});
