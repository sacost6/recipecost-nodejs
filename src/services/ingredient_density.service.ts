import { IsNull } from 'typeorm';
import { ingredientDensityRepository } from '../repositories/ingredient_density.repo';
import type { IngredientDensity } from '../entities/IngredientDensity';
import { getIngredientByIdService } from './ingredient.service';
import {
  searchUsdaFoods,
  getUsdaDensitySuggestions,
} from './pricing_service.client';
import { HttpError } from '../middleware/errorHandling/error';
import type {
  SaveIngredientDensityInput,
  SearchIngredientDensityFoodsInput,
  UpdateIngredientDensityRefuseInput,
} from '../schemas/ingredient_density.schema';

/**
 * The density used for an ingredient. source says whether it is the user's own
 * confirmed choice or the shared USDA default; hasSharedDefault says whether
 * deleting the user's own would fall back to a default.
 */
export type EffectiveIngredientDensity = IngredientDensity & {
  source: 'user' | 'shared';
  hasSharedDefault: boolean;
};

const findDensityRows = async (userId: string, ingredientId: string) => {
  const rows = await ingredientDensityRepository.find({
    where: [
      { ingredientId, userId },
      { ingredientId, userId: IsNull() },
    ],
  });
  return {
    own: rows.find((row) => row.userId === userId) ?? null,
    shared: rows.find((row) => row.userId === null) ?? null,
  };
};

const toEffective = (
  own: IngredientDensity | null,
  shared: IngredientDensity | null,
): EffectiveIngredientDensity | null => {
  const density = own ?? shared;
  if (!density) return null;
  return {
    ...density,
    source: own ? 'user' : 'shared',
    hasSharedDefault: shared !== null,
  };
};

/**
 * The density recipe costing and the conversion check use: the user's own,
 * else the shared default, else null. Callers check access to the ingredient.
 */
export const findEffectiveDensity = async (
  userId: string,
  ingredientId: string,
): Promise<IngredientDensity | null> => {
  const { own, shared } = await findDensityRows(userId, ingredientId);
  return own ?? shared;
};

export const getIngredientDensityService = async (
  userId: string,
  ingredientId: string,
) => {
  await getIngredientByIdService(userId, ingredientId);
  const { own, shared } = await findDensityRows(userId, ingredientId);
  return toEffective(own, shared);
};

export const searchIngredientDensityFoodsService = async (
  userId: string,
  ingredientId: string,
  input: SearchIngredientDensityFoodsInput,
) => {
  const ingredient = await getIngredientByIdService(userId, ingredientId);
  return searchUsdaFoods(input.query?.trim() || ingredient.name);
};

export const getIngredientDensitySuggestionsService = async (
  userId: string,
  ingredientId: string,
  fdcId: number,
) => {
  await getIngredientByIdService(userId, ingredientId);
  return getUsdaDensitySuggestions(fdcId);
};

/** Saves the user's own row, replacing any they had, and returns it as stored. */
const saveOwnDensity = async (
  userId: string,
  ingredientId: string,
  existing: IngredientDensity | null,
  shared: IngredientDensity | null,
  fields: Omit<
    IngredientDensity,
    | 'densityId'
    | 'ingredientId'
    | 'userId'
    | 'confirmedAt'
    | 'createdAt'
    | 'updatedAt'
    | 'ingredient'
    | 'user'
  >,
): Promise<EffectiveIngredientDensity> => {
  const saved = await ingredientDensityRepository.save(
    ingredientDensityRepository.create({
      ...(existing ? { densityId: existing.densityId } : {}),
      ingredientId,
      userId,
      ...fields,
      confirmedAt: new Date(),
    }),
  );
  // Read it back so numbers come in the stored precision, as GET returns them.
  const stored = await ingredientDensityRepository.findOneByOrFail({
    densityId: saved.densityId,
  });
  return toEffective(stored, shared)!;
};

export const saveIngredientDensityService = async (
  userId: string,
  ingredientId: string,
  input: SaveIngredientDensityInput,
) => {
  await getIngredientByIdService(userId, ingredientId);
  const suggestions = await getUsdaDensitySuggestions(input.fdcId);
  const selected = suggestions.find(
    (item) => item.portionId === input.portionId,
  );
  if (!selected) {
    throw new HttpError(
      422,
      'That USDA portion is not a supported volume measure.',
    );
  }

  const { own, shared } = await findDensityRows(userId, ingredientId);
  return saveOwnDensity(userId, ingredientId, own, shared, {
    densityGramsPerMl: selected.densityGramsPerMl,
    fdcId: selected.fdcId,
    dataType: selected.dataType,
    foodDescription: selected.foodDescription,
    portionId: selected.portionId,
    portionAmount: selected.portionAmount,
    portionDescription: selected.portionDescription,
    measureUnit: selected.measureUnit,
    gramWeight: selected.gramWeight,
    // USDA's refuse unless the user changed it before confirming.
    refusePercent: input.refusePercent ?? selected.refusePercent,
    refuseDescription: selected.refuseDescription,
  });
};

/**
 * Changes how much of what is bought is discarded. Editing the shared default
 * saves a copy as the user's own, so the default stays as USDA gives it.
 */
export const updateIngredientDensityRefuseService = async (
  userId: string,
  ingredientId: string,
  input: UpdateIngredientDensityRefuseInput,
) => {
  await getIngredientByIdService(userId, ingredientId);
  const { own, shared } = await findDensityRows(userId, ingredientId);
  const current = own ?? shared;
  if (!current) {
    throw new HttpError(404, 'No density exists for this ingredient.');
  }

  return saveOwnDensity(userId, ingredientId, own, shared, {
    densityGramsPerMl: current.densityGramsPerMl,
    fdcId: current.fdcId,
    dataType: current.dataType,
    foodDescription: current.foodDescription,
    portionId: current.portionId,
    portionAmount: current.portionAmount,
    portionDescription: current.portionDescription,
    measureUnit: current.measureUnit,
    gramWeight: current.gramWeight,
    refusePercent: input.refusePercent,
    refuseDescription: current.refuseDescription,
  });
};

/** Deletes the user's own density. The shared default, if any, applies again. */
export const deleteIngredientDensityService = async (
  userId: string,
  ingredientId: string,
): Promise<void> => {
  await getIngredientByIdService(userId, ingredientId);
  const result = await ingredientDensityRepository.delete({
    userId,
    ingredientId,
  });
  if (result.affected === 0) {
    throw new HttpError(
      404,
      'You have not confirmed a density of your own for this ingredient.',
    );
  }
};
