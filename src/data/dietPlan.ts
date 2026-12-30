import { MealCategory } from '../types';

export interface PlannedMeal {
  id: string;
  slot: 'Pre-Workout' | 'Post-Workout' | 'Breakfast' | 'Lunch' | 'Snack' | 'Dinner';
  name: string;
  category: MealCategory;
  calories: number;
  proteinG: number;
  carbsG: number;
  fatG: number;
  costGBP: number;
  prep: string;
}

export interface PlannedDietDay {
  dayIndex: number; // 0 = Mon .. 6 = Sun
  dayName: string;
  focusTag: string;
  meals: PlannedMeal[];
}

const M = {
  preWorkoutBanana: {
    slot: 'Pre-Workout' as const,
    name: 'Banana + Black Coffee',
    category: 'snack' as MealCategory,
    calories: 115,
    proteinG: 1,
    carbsG: 28,
    fatG: 0,
    costGBP: 0.15,
    prep: '20–30 min pre-gym: 1 ripe banana + black coffee + pinch of salt in water',
  },
  preRunBananaOats: {
    slot: 'Pre-Workout' as const,
    name: 'Banana + Honey Toast + Coffee',
    category: 'snack' as MealCategory,
    calories: 200,
    proteinG: 4,
    carbsG: 44,
    fatG: 1,
    costGBP: 0.25,
    prep: '25 min pre-run: 1 banana + 1 slice toast w/ 1 tsp honey + black coffee',
  },
  postWheyOatsMilk: {
    slot: 'Post-Workout' as const,
    name: 'Whey + Milk + Peanut Butter Oats',
    category: 'breakfast' as MealCategory,
    calories: 640,
    proteinG: 48,
    carbsG: 78,
    fatG: 14,
    costGBP: 0.75,
    prep: '80g Tesco/Sainsbury’s value oats, 250ml semi-skimmed milk, 1 scoop whey, 15g peanut butter',
  },
  postYogurtOats: {
    slot: 'Post-Workout' as const,
    name: 'Greek-Style Yogurt + Whey + Oats',
    category: 'breakfast' as MealCategory,
    calories: 610,
    proteinG: 46,
    carbsG: 76,
    fatG: 12,
    costGBP: 0.8,
    prep: '200g fat-free yogurt, 1 scoop whey, 80g oats, 10g peanut butter, cinnamon',
  },
  sunBreakfast: {
    slot: 'Breakfast' as const,
    name: 'Cottage Cheese & PB Banana Oats',
    category: 'breakfast' as MealCategory,
    calories: 590,
    proteinG: 40,
    carbsG: 76,
    fatG: 13,
    costGBP: 0.85,
    prep: '150g low-fat cottage cheese, 80g oats, 0.5 scoop whey, 1 banana, 15g peanut butter',
  },
  soyaWrap: {
    slot: 'Lunch' as const,
    name: 'Spiced Soya Chunk & Yogurt Wrap',
    category: 'wrap' as MealCategory,
    calories: 680,
    proteinG: 48,
    carbsG: 86,
    fatG: 12,
    costGBP: 0.7,
    prep: '2 value tortilla wraps, 65g dry soya chunks (boiled & pan-spiced), onion, salad leaves, 60g yogurt-mint',
  },
  chickpeaCottageWrap: {
    slot: 'Lunch' as const,
    name: 'Chickpea & Cottage Cheese Masala Wrap',
    category: 'wrap' as MealCategory,
    calories: 640,
    proteinG: 36,
    carbsG: 88,
    fatG: 13,
    costGBP: 0.95,
    prep: 'Half tin chickpeas (pan-toasted w/ spices), 120g cottage cheese, 2 wraps, shredded lettuce & onion',
  },
  paneerSoyaWrap: {
    slot: 'Lunch' as const,
    name: 'Tikka Paneer & Soya Power Wrap',
    category: 'wrap' as MealCategory,
    calories: 690,
    proteinG: 44,
    carbsG: 74,
    fatG: 22,
    costGBP: 1.15,
    prep: '60g paneer + 40g soya chunks air-fried/pan-seared w/ tikka masala, 2 wraps, salad, yogurt drizzle',
  },
  boondiYogurt: {
    slot: 'Snack' as const,
    name: 'Boondi & Yogurt Bowl',
    category: 'snack' as MealCategory,
    calories: 270,
    proteinG: 18,
    carbsG: 32,
    fatG: 7,
    costGBP: 0.65,
    prep: '220g Tesco/Sainsbury’s fat-free yogurt + 30g salted/masala boondi + roasted jeera & chaat masala',
  },
  cottageChickpeaSnack: {
    slot: 'Snack' as const,
    name: 'Cottage Cheese & Spiced Chickpeas',
    category: 'snack' as MealCategory,
    calories: 320,
    proteinG: 26,
    carbsG: 36,
    fatG: 7,
    costGBP: 0.8,
    prep: '150g low-fat cottage cheese (chaat masala) + half tin spiced chickpeas',
  },
  wheyMilkSnack: {
    slot: 'Snack' as const,
    name: 'Whey + Semi-Skimmed Milk Shake',
    category: 'shake' as MealCategory,
    calories: 280,
    proteinG: 34,
    carbsG: 22,
    fatG: 6,
    costGBP: 0.45,
    prep: '1 scoop whey + 300ml semi-skimmed milk (from weekly 4-pint bottle)',
  },
  soyaChickpeaSalad: {
    slot: 'Dinner' as const,
    name: 'Spiced Soya & Chickpea Crunch Salad',
    category: 'salad' as MealCategory,
    calories: 610,
    proteinG: 48,
    carbsG: 72,
    fatG: 12,
    costGBP: 0.8,
    prep: '65g dry soya chunks, half tin chickpeas, cucumber, tomato, onion, spinach, lemon-yogurt dressing',
  },
  lentilCottageSalad: {
    slot: 'Dinner' as const,
    name: 'Lentil, Cottage Cheese & Veg Bowl',
    category: 'salad' as MealCategory,
    calories: 560,
    proteinG: 40,
    carbsG: 66,
    fatG: 13,
    costGBP: 0.95,
    prep: '1 tin green lentils (drained), 150g low-fat cottage cheese, cucumber, tomato, greens, chaat masala & lemon',
  },
  weeklyCurry: {
    slot: 'Dinner' as const,
    name: 'Weekly Special: Chole & Paneer Curry + Rice',
    category: 'curry' as MealCategory,
    calories: 810,
    proteinG: 42,
    carbsG: 102,
    fatG: 24,
    costGBP: 1.45,
    prep: '1 tin chickpeas + 100g paneer in onion-tomato masala (1 tsp oil/ghee) + 100g rice + side cucumber-onion salad',
  },
};

export const WEEKLY_DIET_PLAN: PlannedDietDay[] = [
  {
    dayIndex: 0,
    dayName: 'Mon',
    focusTag: 'AM Deadlift • Boondi Snack',
    meals: [
      { id: 'mon_pre', ...M.preWorkoutBanana },
      { id: 'mon_post', ...M.postWheyOatsMilk },
      { id: 'mon_l', ...M.soyaWrap },
      { id: 'mon_s', ...M.boondiYogurt },
      { id: 'mon_d', ...M.lentilCottageSalad },
    ],
  },
  {
    dayIndex: 1,
    dayName: 'Tue',
    focusTag: 'AM Upper + Gym Run',
    meals: [
      { id: 'tue_pre', ...M.preWorkoutBanana },
      { id: 'tue_post', ...M.postYogurtOats },
      { id: 'tue_l', ...M.chickpeaCottageWrap },
      { id: 'tue_s', ...M.wheyMilkSnack },
      { id: 'tue_d', ...M.soyaChickpeaSalad },
    ],
  },
  {
    dayIndex: 2,
    dayName: 'Wed',
    focusTag: 'AM Park Intervals • Boondi Snack',
    meals: [
      { id: 'wed_pre', ...M.preRunBananaOats },
      { id: 'wed_post', ...M.postWheyOatsMilk },
      { id: 'wed_l', ...M.soyaWrap },
      { id: 'wed_s', ...M.boondiYogurt },
      { id: 'wed_d', ...M.lentilCottageSalad },
    ],
  },
  {
    dayIndex: 3,
    dayName: 'Thu',
    focusTag: 'AM Squat • High Carb',
    meals: [
      { id: 'thu_pre', ...M.preWorkoutBanana },
      { id: 'thu_post', ...M.postWheyOatsMilk },
      { id: 'thu_l', ...M.paneerSoyaWrap },
      { id: 'thu_s', ...M.cottageChickpeaSnack },
      { id: 'thu_d', ...M.soyaChickpeaSalad },
    ],
  },
  {
    dayIndex: 4,
    dayName: 'Fri',
    focusTag: 'AM Upper/Arms • Boondi Snack',
    meals: [
      { id: 'fri_pre', ...M.preWorkoutBanana },
      { id: 'fri_post', ...M.postYogurtOats },
      { id: 'fri_l', ...M.soyaWrap },
      { id: 'fri_s', ...M.boondiYogurt },
      { id: 'fri_d', ...M.lentilCottageSalad },
    ],
  },
  {
    dayIndex: 5,
    dayName: 'Sat',
    focusTag: 'AM Gym 5 + Park Tempo',
    meals: [
      { id: 'sat_pre', ...M.preRunBananaOats },
      { id: 'sat_post', ...M.postWheyOatsMilk },
      { id: 'sat_l', ...M.paneerSoyaWrap },
      { id: 'sat_s', ...M.wheyMilkSnack },
      { id: 'sat_d', ...M.soyaChickpeaSalad },
    ],
  },
  {
    dayIndex: 6,
    dayName: 'Sun',
    focusTag: 'Recovery • Boondi + 1× Curry',
    meals: [
      { id: 'sun_b', ...M.sunBreakfast },
      { id: 'sun_l', ...M.soyaChickpeaSalad, slot: 'Lunch' },
      { id: 'sun_s', ...M.boondiYogurt },
      { id: 'sun_d', ...M.weeklyCurry },
    ],
  },
];

export const WEEKLY_SHOP_BUDGET_SUMMARY = {
  storeLabel: 'Tesco / Sainsbury’s Weekly Shop',
  estimatedTotalGBP: 20.0,
  note: 'Excludes bulk whey protein tub (bought monthly)',
};

export const LONDON_BUDGET_GROCERY_STAPLES = [
  { item: 'Soya Chunks (500g, World Foods aisle)', price: '£1.95', proteinPerPack: '260g P' },
  { item: 'Fat-Free Natural / Greek-Style Yogurt (3 × 500g)', price: '£3.30', proteinPerPack: '105g P' },
  { item: 'Low-Fat Cottage Cheese (2 × 300g)', price: '£2.30', proteinPerPack: '66g P' },
  { item: 'Tinned Chickpeas & Green Lentils (5 × 400g tins)', price: '£2.50', proteinPerPack: '90g P' },
  { item: 'Paneer Block (1 × 225g)', price: '£2.00', proteinPerPack: '45g P' },
  { item: 'Value Tortilla Wraps (2 × 8-packs, Stockwell/Stamford)', price: '£1.90', proteinPerPack: '45g P' },
  { item: 'Semi-Skimmed Milk (2.27L / 4-pint)', price: '£1.45', proteinPerPack: '75g P' },
  { item: 'Porridge Oats (1kg, Stockwell/Stamford)', price: '£0.90', proteinPerPack: '110g P' },
  { item: 'Bananas (2 bunches / ~10 pcs)', price: '£1.15', proteinPerPack: 'Pre-WO' },
  { item: 'Salted / Masala Boondi (World Foods, ½ pack/wk)', price: '£0.75', proteinPerPack: 'Snack ×4' },
  { item: 'Salad Veg (Cucumber, Tomatoes, Onions, Leaves)', price: '£1.80', proteinPerPack: 'Micronutr.' },
];
