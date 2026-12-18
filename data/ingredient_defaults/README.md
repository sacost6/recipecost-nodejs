# Shared ingredient defaults

Default densities and item weights for shared ingredients, from phase 0 of `notes/conversion-gaps-plan.md`. Users can replace a default density with their own, or change its refuse, and go back to the default later.

**Status: reviewed.** The refuse and size rules are decided (see the plan's Decisions), and no rows are left to review. Phase 2 seeds the shared ingredients and their densities. Phase 3 will seed the item weights.

## How they reach the database

Shared ingredients are rows in `ingredients` with `user_id` NULL. Their defaults are rows in `ingredient_densities` with `user_id` NULL, at most one per ingredient.

- `backend/scripts/build_shared_ingredient_defaults.py` turns these files into `backend/src/migrations-v2/data/shared-ingredient-defaults-2026-12.ts`. Run it from the repository root: `python -I backend/scripts/build_shared_ingredient_defaults.py`, then `npx --prefix backend prettier --write` on the output.
- The migration `1793900000000-SeedSharedIngredientDefaults` inserts that file: every ingredient named in either CSV (70) and every density (54).
  - Names that already exist as shared ingredients are skipped.
  - Categories are matched by name with the ones the earlier migration `1793750000000-ReferenceDataAndSessionTable` creates, so every shared ingredient gets one.
  - Rolling back removes the seeded densities, and the seeded ingredients that no product or recipe line uses.
- A migration is a fixed record. Once it has run anywhere, don't regenerate its data file. To change the defaults, write a new data file and a new migration.

Each density is stored the way the app stores one a user confirms: edible grams per millilitre to 9 places, plus the refuse, with the portion labelled as the pricing service labels it ("1 cup, chopped"). A user who picks the same USDA portion gets the same values.

## Files

`densities.csv` has one row per ingredient: the USDA volume portion its density comes from. The columns match the `ingredient_densities` table, plus:

- `ndb_number`: the SR28 food the refuse comes from. For SR Legacy rows it's the same food. For survey rows (`data_type` "Survey (FNDDS)") it's the matching raw food.
- `density_grams_per_ml`: `gram_weight / (portion_amount × mL in measure_unit)`, using the unit factors in `backend/src/migrations-v2/data/reference-data-2026-12.ts`. USDA portions weigh the edible part.
- `refuse_percent` and `refuse_description`: the share of the food as bought that is waste (peel, seeds, trimmings).
- `as_purchased_grams_per_ml`: `density_grams_per_ml / (1 − refuse_percent / 100)`, for reference. The database stores the edible density and the refuse, and pricing works this value out from them.

`item_weights.csv` has one row per ingredient, unit and size:

- `unit`: `ea` for a whole item. Some rows use `clove`, `stalk`, `head`, `stick`, `slice` or `bunch`.
- `is_default`: marks the size used when a recipe doesn't name one, following the item size decision:
  - The default is medium.
  - Where USDA has no medium, it's the larger size, which gives the higher cost when a recipe counts items.
  - Eggs default to large.
  - A celery bunch defaults to the lighter store figure, because a heavier bunch would make each stalk cheaper.
- `source`: `USDA`, or `Store listings` for the one row USDA doesn't cover.
- `data_type` and `fdc_id`: the USDA record, for USDA rows.
- `gram_weight`: the weight of one item.
- `basis`: how to read `gram_weight`.
  - `edible`: the weight leaves out refuse, so `grams_as_purchased = gram_weight / (1 − refuse_percent / 100)`.
  - `as_purchased`: the weight already describes the item as sold, so no refuse is added back.

## Where the values come from

- **SR Legacy portions:** FoodData Central's SR Legacy CSV download (April 2018, the same data the API serves): `food.csv`, `sr_legacy_food.csv` and `food_portion.csv`. The `portion_id` values match the ones the API returns.
- **Survey (FNDDS) portions:** the FoodData Central API, for minced garlic and white bread slices.
- **Refuse:** SR28 `FOOD_DES.txt`.
- **Celery bunch:** store listings. USDA has no bunch weight.
- **Picks:** which food and portion to use for each ingredient was chosen by hand. Every number comes from those sources.

Refuse counts only the waste that's in what you buy. USDA's figure is used where it matches how the item is sold, including pineapple, which is sold with its crown. It isn't used in these cases, each marked in `note`:

- **Almonds:** refuse is 0 instead of USDA's 60%, because USDA's refuse is the shells and almonds are sold shelled.
- **Eggplant, russet potato and chicken thigh:** these item weights use the `as_purchased` basis.
  - The eggplant and potato portions already describe the whole vegetable.
  - The thigh's refuse is skin, which skinless thighs don't have.

Diced potato measured by the cup keeps its refuse, because it's usually peeled.

## Settled with other sources

Four values that SR Legacy left unclear were checked against USDA's survey data, USDA's brand-name label data and store listings:

- **Garlic:** minced, at 5 g per teaspoon. USDA's survey data and 85 jarred minced-garlic labels agree. SR Legacy's 136 g cup matches chopped garlic.
  - Jarred minced garlic has no skin to waste. It should be its own ingredient, or use its confirmed label values once phase 5 adds them.
- **White bread:** 28 g per regular slice. USDA's survey data agrees with 173 white-bread labels, which range 25–32 g in the middle half.
- **Chicken breast:** USDA's 272 g piece is kept. It's the only measured figure, and it errs high. Frozen breasts list 168–200 g per piece on their labels.
- **Celery:** 40 g per medium stalk, the same in both USDA datasets, plus a bunch at 1 lb (454 g). Store listings put a bunch at 475–700 g (Choices Markets) and 1 lb net (Target).

Spot-check against the [USDA Food Buying Guide](https://foodbuyingguide.fns.usda.gov/), which publishes as-purchased yields.

## Not covered

Some ingredients get no shared default, so recipes that need one prompt the user instead.

- **Broccoli and cauliflower:** USDA's refuse assumes the whole untrimmed plant. Crowns and trimmed heads still have some waste, so neither USDA's figure nor 0 is right. Add them once there's a refuse figure for the form stores sell, from the Food Buying Guide or from weighing one.
- **No usable source yet:**
  - A head of garlic.
  - A bunch of green onions, cilantro or parsley.
  - Shallots and bay leaves.
- **Sold by count, so no weight is needed:**
  - Corn on the cob.
  - Tortillas.

Canned tomatoes have a density but no item weight. USDA's "1 can" is 190 g, which matches no can sold today, so a can should be priced as one whole package (phase 3).
