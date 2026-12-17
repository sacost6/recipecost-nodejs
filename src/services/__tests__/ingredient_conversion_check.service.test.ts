import { beforeEach, describe, expect, it, vi } from 'vitest';
import { HttpError } from '../../middleware/errorHandling/error';
import { getIngredientConversionCheckService } from '../ingredient_conversion_check.service';

const recipeIngredientRepository = vi.hoisted(() => ({ find: vi.fn() }));
const ingredientProductRepository = vi.hoisted(() => ({ find: vi.fn() }));
const conversionRepository = vi.hoisted(() => ({ find: vi.fn() }));
const unitRepository = vi.hoisted(() => ({ find: vi.fn() }));
const ingredientLookup = vi.hoisted(() => vi.fn());
const densityLookup = vi.hoisted(() => vi.fn());
const checkConversions = vi.hoisted(() => vi.fn());

vi.mock('../../repositories/recipe_ingredient.repo', () => ({
  recipeIngredientRepository,
}));
vi.mock('../../repositories/ingredient_product.repo', () => ({
  ingredientProductRepository,
}));
vi.mock('../../repositories/ingredient_unit_conversion.repo', () => ({
  ingredientUnitConversionRepository: conversionRepository,
}));
vi.mock('../../repositories/unit.repo', () => ({ unitRepository }));
vi.mock('../ingredient.service', () => ({
  getIngredientByIdService: ingredientLookup,
}));
vi.mock('../ingredient_density.service', () => ({
  findEffectiveDensity: densityLookup,
}));
vi.mock('../pricing_service.client', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../pricing_service.client')>()),
  checkConversions,
}));

const userId = '1001';
const ingredientId = '5001';
const gram = {
  unitId: 1,
  abbreviation: 'g',
  unitType: 'weight',
  conversionToBase: '1',
};
const cup = {
  unitId: 12,
  abbreviation: 'cup',
  unitType: 'volume',
  conversionToBase: '236.5882365',
};
const pound = {
  unitId: 7,
  abbreviation: 'lb',
  unitType: 'weight',
  conversionToBase: '453.59237',
};
const each = {
  unitId: 3,
  abbreviation: 'ea',
  unitType: 'count',
  conversionToBase: '1',
};

const recipeLine = (
  recipeIngredientId: string,
  recipeName: string,
  unit: typeof cup,
) => ({
  recipeIngredientId,
  recipeId: `${recipeIngredientId}0`,
  ingredientId,
  unitId: unit.unitId,
  unit,
  recipe: { recipeId: `${recipeIngredientId}0`, name: recipeName, userId },
});
const product = (
  productId: string,
  productName: string,
  packageUnit: typeof cup,
) => ({
  productId,
  productName,
  ingredientId,
  userId,
  packageUnitId: packageUnit.unitId,
  packageUnit,
});

beforeEach(() => {
  vi.resetAllMocks();
  ingredientLookup.mockResolvedValue({ ingredientId, name: 'Flour' });
  unitRepository.find.mockResolvedValue([gram, each, pound, cup]);
  conversionRepository.find.mockResolvedValue([]);
  densityLookup.mockResolvedValue(null);
});

describe('ingredient conversion check', () => {
  it("checks each distinct pair of recipe and product units with the ingredient's data", async () => {
    recipeIngredientRepository.find.mockResolvedValue([
      recipeLine('41', 'Bread', cup),
      recipeLine('42', 'Cake', cup),
      recipeLine('43', 'Pizza', gram),
    ]);
    ingredientProductRepository.find.mockResolvedValue([
      product('61', 'Five pound bag', pound),
      product('62', 'Flour by the cup', cup),
    ]);
    conversionRepository.find.mockResolvedValue([
      {
        ingredientId,
        fromUnitId: 12,
        toUnitId: 1,
        conversionFactor: '120',
      },
    ]);
    densityLookup.mockResolvedValue({
      densityGramsPerMl: '0.528344105',
      refusePercent: '0.00',
    });
    checkConversions.mockResolvedValue([
      { fromUnitId: 12, toUnitId: 7, route: 'density', missing: null },
      { fromUnitId: 12, toUnitId: 12, route: 'standard', missing: null },
      { fromUnitId: 1, toUnitId: 7, route: 'standard', missing: null },
      { fromUnitId: 1, toUnitId: 12, route: 'density', missing: null },
    ]);

    const result = await getIngredientConversionCheckService(
      userId,
      ingredientId,
    );

    expect(checkConversions).toHaveBeenCalledExactlyOnceWith({
      ingredientId,
      units: [gram, each, pound, cup].map(
        ({ unitId, unitType, conversionToBase }) => ({
          unitId,
          unitType,
          conversionToBase,
        }),
      ),
      pairs: [
        { fromUnitId: 12, toUnitId: 7 },
        { fromUnitId: 12, toUnitId: 12 },
        { fromUnitId: 1, toUnitId: 7 },
        { fromUnitId: 1, toUnitId: 12 },
      ],
      densityGramsPerMl: '0.528344105',
      refusePercent: '0.00',
      conversions: [
        {
          ingredientId,
          fromUnitId: 12,
          toUnitId: 1,
          conversionFactor: '120',
        },
      ],
    });
    expect(densityLookup).toHaveBeenCalledWith(userId, ingredientId);
    expect(result.uses).toHaveLength(3);
    expect(result.uses[0]).toEqual({
      recipeIngredientId: '41',
      recipeId: '410',
      recipeName: 'Bread',
      unitId: 12,
      unitType: 'volume',
      unit: 'cup',
      products: [
        {
          productId: '61',
          productName: 'Five pound bag',
          unitId: 7,
          unitType: 'weight',
          unit: 'lb',
          route: 'density',
          missing: null,
        },
        {
          productId: '62',
          productName: 'Flour by the cup',
          unitId: 12,
          unitType: 'volume',
          unit: 'cup',
          route: 'standard',
          missing: null,
        },
      ],
    });
    expect(result.uses[2].products.map((item) => item.route)).toEqual([
      'standard',
      'density',
    ]);
  });

  it("looks only at the user's own recipes and products", async () => {
    recipeIngredientRepository.find.mockResolvedValue([]);
    ingredientProductRepository.find.mockResolvedValue([]);

    await getIngredientConversionCheckService(userId, ingredientId);

    expect(recipeIngredientRepository.find).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { ingredientId, recipe: { userId } },
      }),
    );
    expect(ingredientProductRepository.find).toHaveBeenCalledWith(
      expect.objectContaining({ where: { userId, ingredientId } }),
    );
  });

  it('reports what an unconverted pair is missing', async () => {
    recipeIngredientRepository.find.mockResolvedValue([
      recipeLine('41', 'Omelette', each),
    ]);
    ingredientProductRepository.find.mockResolvedValue([
      product('61', 'Eggs by the pound', pound),
    ]);
    checkConversions.mockResolvedValue([
      { fromUnitId: 3, toUnitId: 7, route: null, missing: 'item_weight' },
    ]);

    const result = await getIngredientConversionCheckService(
      userId,
      ingredientId,
    );

    expect(checkConversions).toHaveBeenCalledWith(
      expect.objectContaining({ densityGramsPerMl: null, refusePercent: '0' }),
    );
    expect(result.uses[0].products[0]).toMatchObject({
      route: null,
      missing: 'item_weight',
    });
  });

  it('skips the pricing service when there is nothing to compare', async () => {
    recipeIngredientRepository.find.mockResolvedValue([
      recipeLine('41', 'Bread', cup),
    ]);
    ingredientProductRepository.find.mockResolvedValue([]);

    await expect(
      getIngredientConversionCheckService(userId, ingredientId),
    ).resolves.toEqual({
      uses: [expect.objectContaining({ recipeName: 'Bread', products: [] })],
    });
    expect(checkConversions).not.toHaveBeenCalled();
    expect(unitRepository.find).not.toHaveBeenCalled();
  });

  it('rejects a pricing response that leaves out a pair', async () => {
    recipeIngredientRepository.find.mockResolvedValue([
      recipeLine('41', 'Bread', cup),
    ]);
    ingredientProductRepository.find.mockResolvedValue([
      product('61', 'Five pound bag', pound),
    ]);
    checkConversions.mockResolvedValue([]);

    await expect(
      getIngredientConversionCheckService(userId, ingredientId),
    ).rejects.toEqual(
      new HttpError(502, 'Pricing service returned an invalid response.'),
    );
  });

  it('returns 404 for an ingredient the user cannot see', async () => {
    ingredientLookup.mockRejectedValue(
      new HttpError(404, 'Ingredient not found'),
    );

    await expect(
      getIngredientConversionCheckService(userId, ingredientId),
    ).rejects.toEqual(new HttpError(404, 'Ingredient not found'));
    expect(recipeIngredientRepository.find).not.toHaveBeenCalled();
  });
});
