import { IsNull } from 'typeorm';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { HttpError } from '../../middleware/errorHandling/error';
import {
  deleteIngredientDensityService,
  findEffectiveDensity,
  getIngredientDensityService,
  saveIngredientDensityService,
  updateIngredientDensityRefuseService,
} from '../ingredient_density.service';

const densityRepository = vi.hoisted(() => ({
  find: vi.fn(),
  findOneByOrFail: vi.fn(),
  create: vi.fn(),
  save: vi.fn(),
  delete: vi.fn(),
}));
const ingredientLookup = vi.hoisted(() => vi.fn());
const pricingClient = vi.hoisted(() => ({
  searchUsdaFoods: vi.fn(),
  getUsdaDensitySuggestions: vi.fn(),
}));

vi.mock('../../repositories/ingredient_density.repo', () => ({
  ingredientDensityRepository: densityRepository,
}));
vi.mock('../ingredient.service', () => ({
  getIngredientByIdService: ingredientLookup,
}));
vi.mock('../pricing_service.client', () => pricingClient);

const userId = '1001';
const ingredientId = '5001';

// The seeded USDA default for chopped onion, and a user's own choice.
const sharedOnion = {
  densityId: '8001',
  ingredientId,
  userId: null,
  densityGramsPerMl: '0.676280454',
  fdcId: 170000,
  dataType: 'SR Legacy',
  foodDescription: 'Onions, raw',
  portionId: 85855,
  portionAmount: '1.000000000',
  portionDescription: '1 cup, chopped',
  measureUnit: 'cup',
  gramWeight: '160.000000000',
  refusePercent: '10.00',
  refuseDescription: 'Stem ends, sprouts and defects',
  confirmedAt: new Date('2026-12-01T00:00:00Z'),
};
const ownOnion = {
  ...sharedOnion,
  densityId: '8002',
  userId,
  portionId: 85856,
  portionDescription: '1 cup, sliced',
  densityGramsPerMl: '0.486055951',
  gramWeight: '115.000000000',
  refusePercent: '0.00',
};
const suggestion = {
  fdcId: 170000,
  dataType: 'SR Legacy',
  foodDescription: 'Onions, raw',
  portionId: 85855,
  portionAmount: '1',
  portionDescription: '1 cup, chopped',
  measureUnit: 'cup',
  gramWeight: '160',
  densityGramsPerMl: '0.6762804540327549845003541996',
  ndbNumber: 11282,
  refusePercent: '10',
  refuseDescription: 'Stem ends, sprouts and defects',
};

beforeEach(() => {
  vi.resetAllMocks();
  ingredientLookup.mockResolvedValue({ ingredientId, name: 'Onion' });
  densityRepository.find.mockResolvedValue([]);
  densityRepository.create.mockImplementation((value: object) => value);
  densityRepository.save.mockImplementation((value: { densityId?: string }) =>
    Promise.resolve({ ...value, densityId: value.densityId ?? '8003' }),
  );
  pricingClient.getUsdaDensitySuggestions.mockResolvedValue([suggestion]);
});

describe('effective density', () => {
  it("prefers the user's own density over the shared default", async () => {
    densityRepository.find.mockResolvedValue([sharedOnion, ownOnion]);

    await expect(
      getIngredientDensityService(userId, ingredientId),
    ).resolves.toEqual({
      ...ownOnion,
      source: 'user',
      hasSharedDefault: true,
    });
    expect(densityRepository.find).toHaveBeenCalledExactlyOnceWith({
      where: [
        { ingredientId, userId },
        { ingredientId, userId: IsNull() },
      ],
    });
    await expect(findEffectiveDensity(userId, ingredientId)).resolves.toBe(
      ownOnion,
    );
  });

  it('falls back to the shared default', async () => {
    densityRepository.find.mockResolvedValue([sharedOnion]);

    await expect(
      getIngredientDensityService(userId, ingredientId),
    ).resolves.toEqual({
      ...sharedOnion,
      source: 'shared',
      hasSharedDefault: true,
    });
    await expect(findEffectiveDensity(userId, ingredientId)).resolves.toBe(
      sharedOnion,
    );
  });

  it('returns null when there is neither', async () => {
    await expect(
      getIngredientDensityService(userId, ingredientId),
    ).resolves.toBeNull();
    await expect(
      findEffectiveDensity(userId, ingredientId),
    ).resolves.toBeNull();
  });

  it('checks access to the ingredient first', async () => {
    ingredientLookup.mockRejectedValue(
      new HttpError(404, 'Ingredient not found'),
    );

    await expect(
      getIngredientDensityService(userId, ingredientId),
    ).rejects.toEqual(new HttpError(404, 'Ingredient not found'));
    expect(densityRepository.find).not.toHaveBeenCalled();
  });
});

describe('saving a density', () => {
  it("stores USDA's refuse with the chosen portion and returns the stored row", async () => {
    densityRepository.find.mockResolvedValue([sharedOnion]);
    const stored = { ...sharedOnion, densityId: '8003', userId };
    densityRepository.findOneByOrFail.mockResolvedValue(stored);

    await expect(
      saveIngredientDensityService(userId, ingredientId, {
        fdcId: 170000,
        portionId: 85855,
      }),
    ).resolves.toEqual({ ...stored, source: 'user', hasSharedDefault: true });

    expect(densityRepository.save).toHaveBeenCalledExactlyOnceWith(
      expect.objectContaining({
        ingredientId,
        userId,
        densityGramsPerMl: suggestion.densityGramsPerMl,
        portionId: 85855,
        refusePercent: '10',
        refuseDescription: 'Stem ends, sprouts and defects',
        confirmedAt: expect.any(Date),
      }),
    );
    // A new row of the user's own, not an update of the shared default.
    expect(densityRepository.save.mock.calls[0][0]).not.toHaveProperty(
      'densityId',
    );
    expect(densityRepository.findOneByOrFail).toHaveBeenCalledWith({
      densityId: '8003',
    });
  });

  it("uses the user's refuse when they changed it, replacing their own row", async () => {
    densityRepository.find.mockResolvedValue([ownOnion]);
    densityRepository.findOneByOrFail.mockResolvedValue(ownOnion);

    await saveIngredientDensityService(userId, ingredientId, {
      fdcId: 170000,
      portionId: 85855,
      refusePercent: '15',
    });

    expect(densityRepository.save).toHaveBeenCalledWith(
      expect.objectContaining({
        densityId: ownOnion.densityId,
        refusePercent: '15',
      }),
    );
  });

  it('rejects a portion that is not among the volume suggestions', async () => {
    await expect(
      saveIngredientDensityService(userId, ingredientId, {
        fdcId: 170000,
        portionId: 99999,
      }),
    ).rejects.toEqual(
      new HttpError(
        422,
        'That USDA portion is not a supported volume measure.',
      ),
    );
    expect(densityRepository.save).not.toHaveBeenCalled();
  });
});

describe('changing refuse', () => {
  it('copies the shared default into a row of the user’s own', async () => {
    densityRepository.find.mockResolvedValue([sharedOnion]);
    densityRepository.findOneByOrFail.mockImplementation(() =>
      Promise.resolve({
        ...densityRepository.save.mock.calls[0][0],
        densityId: '8003',
      }),
    );

    const result = await updateIngredientDensityRefuseService(
      userId,
      ingredientId,
      { refusePercent: '0' },
    );

    const saved = densityRepository.save.mock.calls[0][0];
    expect(saved).not.toHaveProperty('densityId');
    expect(saved).toMatchObject({
      userId,
      ingredientId,
      densityGramsPerMl: sharedOnion.densityGramsPerMl,
      portionId: sharedOnion.portionId,
      portionDescription: '1 cup, chopped',
      refusePercent: '0',
      refuseDescription: 'Stem ends, sprouts and defects',
    });
    expect(result).toMatchObject({
      refusePercent: '0',
      source: 'user',
      hasSharedDefault: true,
    });
  });

  it("updates the user's own row in place", async () => {
    densityRepository.find.mockResolvedValue([sharedOnion, ownOnion]);
    densityRepository.findOneByOrFail.mockResolvedValue({
      ...ownOnion,
      refusePercent: '12.50',
    });

    await updateIngredientDensityRefuseService(userId, ingredientId, {
      refusePercent: '12.5',
    });

    expect(densityRepository.save).toHaveBeenCalledWith(
      expect.objectContaining({
        densityId: ownOnion.densityId,
        portionId: ownOnion.portionId,
        refusePercent: '12.5',
      }),
    );
  });

  it('returns 404 when the ingredient has no density at all', async () => {
    await expect(
      updateIngredientDensityRefuseService(userId, ingredientId, {
        refusePercent: '5',
      }),
    ).rejects.toEqual(
      new HttpError(404, 'No density exists for this ingredient.'),
    );
  });
});

describe('deleting a density', () => {
  it("deletes only the user's own row", async () => {
    densityRepository.delete.mockResolvedValue({ affected: 1 });

    await deleteIngredientDensityService(userId, ingredientId);

    expect(densityRepository.delete).toHaveBeenCalledExactlyOnceWith({
      userId,
      ingredientId,
    });
  });

  it('returns 404 when the user has no density of their own', async () => {
    densityRepository.delete.mockResolvedValue({ affected: 0 });

    await expect(
      deleteIngredientDensityService(userId, ingredientId),
    ).rejects.toEqual(
      new HttpError(
        404,
        'You have not confirmed a density of your own for this ingredient.',
      ),
    );
  });
});
