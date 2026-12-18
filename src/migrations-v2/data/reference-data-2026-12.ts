// The units, ingredient categories and retailers every database needs. The
// ReferenceDataAndSessionTable migration inserts exactly this data, in this
// order, so a new database gives them the same IDs as the dev database.
//
// These lists replace the hand-run seeds backend/data/units.sql,
// ingredient_categories.sql and retailers.sql. A migration is a fixed record:
// once it has run anywhere, don't edit this file. To change a list, write a
// new data file and a new migration.

export interface UnitSeed {
  name: string;
  abbreviation: string;
  unitType: 'weight' | 'volume' | 'count';
  /**
   * Base units in one of this unit, to 9 decimal places: grams for weight,
   * millilitres for volume, single items for count.
   */
  conversionToBase: string;
}

export interface RetailerSeed {
  name: string;
  websiteUrl: string;
}

// US volume measures are customary liquid measures, not Imperial or rounded
// food-label measures. Weight ounces and pounds are avoirdupois.
// Reference: https://www.unicode.org/cldr/charts/48/supplemental/unit_conversions.html
export const units: readonly UnitSeed[] = [
  // Base units.
  {
    name: 'Gram',
    abbreviation: 'g',
    unitType: 'weight',
    conversionToBase: '1.000000000',
  },
  {
    name: 'Milliliter',
    abbreviation: 'mL',
    unitType: 'volume',
    conversionToBase: '1.000000000',
  },
  {
    name: 'Each',
    abbreviation: 'ea',
    unitType: 'count',
    conversionToBase: '1.000000000',
  },

  // Other weight units, in grams.
  {
    name: 'Milligram',
    abbreviation: 'mg',
    unitType: 'weight',
    conversionToBase: '0.001000000',
  },
  {
    name: 'Kilogram',
    abbreviation: 'kg',
    unitType: 'weight',
    conversionToBase: '1000.000000000',
  },
  {
    name: 'Ounce',
    abbreviation: 'oz',
    unitType: 'weight',
    conversionToBase: '28.349523125',
  },
  {
    name: 'Pound',
    abbreviation: 'lb',
    unitType: 'weight',
    conversionToBase: '453.592370000',
  },

  // Other volume units, in millilitres.
  {
    name: 'Liter',
    abbreviation: 'L',
    unitType: 'volume',
    conversionToBase: '1000.000000000',
  },
  {
    name: 'US Teaspoon',
    abbreviation: 'tsp',
    unitType: 'volume',
    conversionToBase: '4.928921594',
  },
  {
    name: 'US Tablespoon',
    abbreviation: 'tbsp',
    unitType: 'volume',
    conversionToBase: '14.786764781',
  },
  {
    name: 'US Fluid Ounce',
    abbreviation: 'fl oz',
    unitType: 'volume',
    conversionToBase: '29.573529563',
  },
  {
    name: 'US Cup',
    abbreviation: 'cup',
    unitType: 'volume',
    conversionToBase: '236.588236500',
  },
  {
    name: 'US Pint',
    abbreviation: 'pt',
    unitType: 'volume',
    conversionToBase: '473.176473000',
  },
  {
    name: 'US Quart',
    abbreviation: 'qt',
    unitType: 'volume',
    conversionToBase: '946.352946000',
  },
  {
    name: 'US Gallon',
    abbreviation: 'gal',
    unitType: 'volume',
    conversionToBase: '3785.411784000',
  },

  // Other count units, in single items.
  {
    name: 'Dozen',
    abbreviation: 'doz',
    unitType: 'count',
    conversionToBase: '12.000000000',
  },
];

export const ingredientCategories: readonly string[] = [
  'Vegetables',
  'Fruits',
  'Dairy',
  'Eggs',
  'Meat',
  'Poultry',
  'Seafood',
  'Grains and Pasta',
  'Beans and Legumes',
  'Nuts and Seeds',
  'Herbs and Spices',
  'Oils and Fats',
  'Baking Ingredients',
  'Sugar and Sweeteners',
  'Sauces and Condiments',
  'Stocks and Broths',
];

// Brands, not stores: store locations belong in store_locations.
export const retailers: readonly RetailerSeed[] = [
  // National supermarkets and grocers.
  { name: 'Albertsons', websiteUrl: 'https://www.albertsons.com' },
  { name: 'Aldi', websiteUrl: 'https://www.aldi.us' },
  { name: "Bashas'", websiteUrl: 'https://www.bashas.com' },
  { name: 'Big Y', websiteUrl: 'https://www.bigy.com' },
  { name: "Brookshire's", websiteUrl: 'https://www.brookshires.com' },
  { name: 'Central Market', websiteUrl: 'https://www.centralmarket.com' },
  { name: "Coborn's", websiteUrl: 'https://www.coborns.com' },
  { name: 'Cub Foods', websiteUrl: 'https://www.cub.com' },
  { name: 'Dierbergs', websiteUrl: 'https://www.dierbergs.com' },
  { name: 'Food Lion', websiteUrl: 'https://www.foodlion.com' },
  { name: 'Food 4 Less', websiteUrl: 'https://www.food4less.com' },
  { name: 'Fred Meyer', websiteUrl: 'https://www.fredmeyer.com' },
  { name: 'Giant Food', websiteUrl: 'https://giantfood.com' },
  { name: 'Giant Eagle', websiteUrl: 'https://www.gianteagle.com' },
  { name: 'H-E-B', websiteUrl: 'https://www.heb.com' },
  { name: 'Harris Teeter', websiteUrl: 'https://www.harristeeter.com' },
  { name: 'Hy-Vee', websiteUrl: 'https://www.hy-vee.com' },
  { name: 'Jewel-Osco', websiteUrl: 'https://www.jewelosco.com' },
  { name: 'King Soopers', websiteUrl: 'https://www.kingsoopers.com' },
  { name: 'Kroger', websiteUrl: 'https://www.kroger.com' },
  { name: 'Lucky', websiteUrl: 'https://www.luckysupermarkets.com' },
  { name: 'Market Basket', websiteUrl: 'https://www.shopmarketbasket.com' },
  { name: "Mariano's", websiteUrl: 'https://www.marianos.com' },
  { name: 'Meijer', websiteUrl: 'https://www.meijer.com' },
  { name: 'Pavilions', websiteUrl: 'https://www.pavilions.com' },
  { name: 'Piggly Wiggly', websiteUrl: 'https://www.pigglywiggly.com' },
  { name: 'Price Chopper', websiteUrl: 'https://www.pricechopper.com' },
  { name: 'Publix', websiteUrl: 'https://www.publix.com' },
  { name: 'QFC', websiteUrl: 'https://www.qfc.com' },
  { name: "Raley's", websiteUrl: 'https://www.raleys.com' },
  { name: 'Randalls', websiteUrl: 'https://www.randalls.com' },
  { name: 'Ralphs', websiteUrl: 'https://www.ralphs.com' },
  { name: 'Rouses Markets', websiteUrl: 'https://www.rouses.com' },
  { name: 'Safeway', websiteUrl: 'https://www.safeway.com' },
  { name: 'Save Mart', websiteUrl: 'https://www.savemart.com' },
  { name: "Shaw's", websiteUrl: 'https://www.shaws.com' },
  { name: 'ShopRite', websiteUrl: 'https://www.shoprite.com' },
  { name: "Smith's", websiteUrl: 'https://www.smithsfoodanddrug.com' },
  { name: 'Stop & Shop', websiteUrl: 'https://stopandshop.com' },
  { name: 'The Fresh Market', websiteUrl: 'https://www.thefreshmarket.com' },
  { name: 'Tom Thumb', websiteUrl: 'https://www.tomthumb.com' },
  {
    name: 'United Supermarkets',
    websiteUrl: 'https://www.unitedsupermarkets.com',
  },
  { name: 'Vons', websiteUrl: 'https://www.vons.com' },
  { name: 'Wegmans', websiteUrl: 'https://www.wegmans.com' },
  { name: 'WinCo Foods', websiteUrl: 'https://www.wincofoods.com' },
  { name: 'Winn-Dixie', websiteUrl: 'https://www.winndixie.com' },
  { name: 'Walmart', websiteUrl: 'https://www.walmart.com' },
  { name: 'Target', websiteUrl: 'https://www.target.com' },

  // Warehouse clubs and bulk retailers.
  { name: "BJ's Wholesale Club", websiteUrl: 'https://www.bjs.com' },
  { name: 'Costco', websiteUrl: 'https://www.costco.com' },
  { name: "Sam's Club", websiteUrl: 'https://www.samsclub.com' },
  { name: 'Restaurant Depot', websiteUrl: 'https://www.restaurantdepot.com' },
  { name: 'Gordon Food Service', websiteUrl: 'https://www.gfs.com' },
  { name: 'US Foods', websiteUrl: 'https://www.usfoods.com' },
  { name: 'Sysco', websiteUrl: 'https://www.sysco.com' },
  { name: 'WebstaurantStore', websiteUrl: 'https://www.webstaurantstore.com' },

  // Discount and dollar retailers with grocery departments.
  { name: '99 Cents Only Stores', websiteUrl: 'https://99only.com' },
  { name: 'Big Lots', websiteUrl: 'https://www.biglots.com' },
  { name: 'Dollar General', websiteUrl: 'https://www.dollargeneral.com' },
  { name: 'Dollar Tree', websiteUrl: 'https://www.dollartree.com' },
  { name: 'Family Dollar', websiteUrl: 'https://www.familydollar.com' },
  { name: 'Five Below', websiteUrl: 'https://www.fivebelow.com' },
  { name: 'Grocery Outlet', websiteUrl: 'https://www.groceryoutlet.com' },
  { name: "Ollie's Bargain Outlet", websiteUrl: 'https://www.ollies.com' },
  { name: 'Save A Lot', websiteUrl: 'https://savealot.com' },

  // Natural, organic and specialty grocers.
  { name: 'Amazon Fresh', websiteUrl: 'https://www.amazon.com/fresh' },
  { name: 'Earth Fare', websiteUrl: 'https://www.earthfare.com' },
  { name: 'Erewhon', websiteUrl: 'https://www.erewhonmarket.com' },
  { name: 'Foxtrot', websiteUrl: 'https://www.foxtrotco.com' },
  { name: 'Fresh Thyme Market', websiteUrl: 'https://www.freshthyme.com' },
  { name: 'Gristedes', websiteUrl: 'https://www.gristedes.com' },
  { name: 'H Mart', websiteUrl: 'https://www.hmart.com' },
  { name: 'Hana World Market', websiteUrl: 'https://www.hanamarket.com' },
  { name: "MOM's Organic Market", websiteUrl: 'https://momsorganicmarket.com' },
  { name: 'Natural Grocers', websiteUrl: 'https://www.naturalgrocers.com' },
  {
    name: 'New Seasons Market',
    websiteUrl: 'https://www.newseasonsmarket.com',
  },
  { name: 'Sprouts Farmers Market', websiteUrl: 'https://www.sprouts.com' },
  { name: 'Sunflower Farmers Market', websiteUrl: 'https://www.sfmarkets.com' },
  { name: "Trader Joe's", websiteUrl: 'https://www.traderjoes.com' },
  { name: 'Viva Markets', websiteUrl: 'https://www.vivamarket.com' },
  {
    name: 'Whole Foods Market',
    websiteUrl: 'https://www.wholefoodsmarket.com',
  },
  { name: 'World Market', websiteUrl: 'https://www.worldmarket.com' },

  // Pharmacy and convenience retailers that sell groceries.
  { name: '7-Eleven', websiteUrl: 'https://www.7-eleven.com' },
  { name: "Casey's", websiteUrl: 'https://www.caseys.com' },
  { name: 'CVS Pharmacy', websiteUrl: 'https://www.cvs.com' },
  { name: 'Duane Reade', websiteUrl: 'https://www.walgreens.com' },
  { name: 'Kum & Go', websiteUrl: 'https://www.kumandgo.com' },
  { name: 'Kwik Trip', websiteUrl: 'https://www.kwiktrip.com' },
  { name: "Love's Travel Stops", websiteUrl: 'https://www.loves.com' },
  { name: 'QuikTrip', websiteUrl: 'https://www.quiktrip.com' },
  { name: 'RaceTrac', websiteUrl: 'https://www.racetrac.com' },
  { name: 'Sheetz', websiteUrl: 'https://www.sheetz.com' },
  { name: 'Speedway', websiteUrl: 'https://www.speedway.com' },
  { name: 'Wawa', websiteUrl: 'https://www.wawa.com' },
  { name: 'Walgreens', websiteUrl: 'https://www.walgreens.com' },

  // International and cross-border retailers.
  { name: 'Carrefour', websiteUrl: 'https://www.carrefour.com' },
  { name: 'Coles', websiteUrl: 'https://www.coles.com.au' },
  { name: 'Co-op Food', websiteUrl: 'https://www.coop.co.uk' },
  { name: 'ICA', websiteUrl: 'https://www.ica.se' },
  { name: 'Loblaws', websiteUrl: 'https://www.loblaws.ca' },
  {
    name: 'Marks & Spencer Food',
    websiteUrl: 'https://www.marksandspencer.com',
  },
  { name: 'Metro', websiteUrl: 'https://www.metro.ca' },
  { name: 'Morrisons', websiteUrl: 'https://groceries.morrisons.com' },
  { name: 'REWE', websiteUrl: 'https://www.rewe.de' },
  { name: "Sainsbury's", websiteUrl: 'https://www.sainsburys.co.uk' },
  { name: 'Sobeys', websiteUrl: 'https://www.sobeys.com' },
  { name: 'Tesco', websiteUrl: 'https://www.tesco.com' },
  { name: 'Waitrose', websiteUrl: 'https://www.waitrose.com' },
  { name: 'Woolworths', websiteUrl: 'https://www.woolworths.com.au' },
  { name: 'Mercadona', websiteUrl: 'https://www.mercadona.es' },
  { name: 'Lidl', websiteUrl: 'https://www.lidl.com' },
  { name: 'SPAR', websiteUrl: 'https://www.spar-international.com' },
];
