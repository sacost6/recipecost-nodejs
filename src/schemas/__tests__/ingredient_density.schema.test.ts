import { describe, expect, it } from 'vitest';
import {
  saveIngredientDensitySchema,
  updateIngredientDensityRefuseSchema,
} from '../ingredient_density.schema';

const params = { ingredientId: '9007199254740993' };

describe('save ingredient density schema', () => {
  it("leaves refuse out so USDA's value applies", () => {
    expect(
      saveIngredientDensitySchema.parse({
        params,
        body: { fdcId: 170000, portionId: 85855 },
      }),
    ).toEqual({ params, body: { fdcId: 170000, portionId: 85855 } });
  });

  it('accepts a refuse the user changed before confirming', () => {
    expect(
      saveIngredientDensitySchema.parse({
        params,
        body: { fdcId: 170000, portionId: 85855, refusePercent: ' 12.5 ' },
      }).body.refusePercent,
    ).toBe('12.5');
  });

  it('rejects fields the server sets itself', () => {
    expect(
      saveIngredientDensitySchema.safeParse({
        params,
        body: {
          fdcId: 170000,
          portionId: 85855,
          refuseDescription: 'Skin',
        },
      }).success,
    ).toBe(false);
  });
});

describe('update ingredient density refuse schema', () => {
  it.each(['0', '10', '12.5', '99.99', '0.01'])(
    'accepts refuse of %s percent',
    (refusePercent) => {
      expect(
        updateIngredientDensityRefuseSchema.safeParse({
          params,
          body: { refusePercent },
        }).success,
      ).toBe(true);
    },
  );

  // Everything bought would be discarded at 100, and the column holds two
  // decimal places.
  it.each(['100', '-1', '12.345', '1e1', '', 'ten'])(
    'rejects refuse of %j',
    (refusePercent) => {
      expect(
        updateIngredientDensityRefuseSchema.safeParse({
          params,
          body: { refusePercent },
        }).success,
      ).toBe(false);
    },
  );

  it('requires a refuse value', () => {
    expect(
      updateIngredientDensityRefuseSchema.safeParse({ params, body: {} })
        .success,
    ).toBe(false);
  });

  it('rejects a number instead of a decimal string', () => {
    expect(
      updateIngredientDensityRefuseSchema.safeParse({
        params,
        body: { refusePercent: 10 },
      }).success,
    ).toBe(false);
  });
});
