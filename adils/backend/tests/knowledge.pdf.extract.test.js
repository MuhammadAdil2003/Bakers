import { parseQuantity, parseIngredientLine, looksLikeRecipe, extractRecipe } from '../src/modules/knowledge/knowledge.pdf.extract.js';
import { createRecipeSchema } from '../src/modules/knowledge/knowledge.validation.js';

describe('parseQuantity', () => {
  test.each([
    ['2', 2],
    ['2.5', 2.5],
    ['½', 0.5],
    ['2½', 2.5],
    ['1 1/2', 1.5],
    ['3/4', 0.75],
  ])('%s -> %d', (input, expected) => {
    expect(parseQuantity(input)).toBeCloseTo(expected);
  });
});

describe('parseIngredientLine', () => {
  test('quantity, unit, metric note and name', () => {
    const ing = parseIngredientLine('1½ cups (375 grams) granulated sugar', 1);
    expect(ing).toMatchObject({ quantity: 1.5, unit: 'cup', name: 'granulated sugar', preparation_note: '375 grams' });
    expect(ing.raw_text).toBe('1½ cups (375 grams) granulated sugar');
  });

  test('count items get unit "whole"', () => {
    expect(parseIngredientLine('2 eggs', 1)).toMatchObject({ quantity: 2, unit: 'whole', name: 'eggs' });
  });

  test('glued metric units ("250g butter, chopped")', () => {
    expect(parseIngredientLine('250g butter, chopped', 1)).toMatchObject({ quantity: 250, unit: 'g', name: 'butter', preparation_note: 'chopped' });
  });

  test('a line without a quantity is not invented', () => {
    const ing = parseIngredientLine('Pinch of salt', 1);
    expect(ing.parsed).toBe(false);
    expect(ing.quantity).toBeNull();
    expect(ing.raw_text).toBe('Pinch of salt');
  });
});

const twoColumnRecipe = {
  heading: 'Test Sponge',
  pageStart: 4,
  pageEnd: 5,
  bodies: [
    'TEST\nSPONGE\n4',
    [
      '1 cup (240 grams) buttermilk',
      '2½ cups (312.5 grams) sifted',
      'All-purpose flour',
      'Directions',
      'Ingredients:',
      'Step 1',
      'Preheat oven to 350 degrees F (175 degrees C).',
      'Step 2',
      'Beat butter and sugar until fluffy.',
      '½ cup (113 grams) Butter',
      '(room temperature)',
      '2 eggs',
      'Sugar',
      'Step 3',
      'Bake for 30 minutes. Leave for',
      '20 minutes to cool.',
      'PREP:',
      '15',
      'MINS',
      'TOTAL TIME:',
      '1:05',
      'MINS',
      'SERVINGS:',
      '8',
    ].join('\n'),
  ],
};

describe('extractRecipe', () => {
  test('recognises a recipe section', () => {
    expect(looksLikeRecipe(twoColumnRecipe.bodies.join('\n'))).toBe(true);
    expect(looksLikeRecipe('Butter is the starting point for many baked goods.\nKeep it cold.')).toBe(false);
  });

  test('extracts a valid draft from an interleaved two-column page', () => {
    const { recipe, confidence, warnings } = extractRecipe(twoColumnRecipe);
    expect(createRecipeSchema.validate(recipe).error).toBeUndefined();
    expect(recipe.ingredients.map((i) => i.raw_text)).toEqual([
      '1 cup (240 grams) buttermilk',
      '2½ cups (312.5 grams) sifted All-purpose flour', // wrapped line rejoined
      '½ cup (113 grams) Butter (room temperature)',
      '2 eggs',
      'Sugar', // separate unmeasured ingredient, not glued to "2 eggs"
    ]);
    expect(recipe.ingredients[4].quantity).toBeUndefined();
    expect(recipe.steps).toHaveLength(3);
    expect(recipe.steps[2].instruction).toBe('Bake for 30 minutes. Leave for 20 minutes to cool.');
    expect(recipe.oven).toEqual({ temperature: 350, unit: 'F' });
    expect(recipe.timing).toEqual({ prep_minutes: 15, total_minutes: 65 });
    expect(recipe.yield).toEqual({ value: 8, unit: 'servings' });
    expect(warnings.some((w) => w.includes('Sugar'))).toBe(true);
    expect(warnings.some((w) => w.includes('interleaved'))).toBe(true);
    expect(confidence).toBeLessThan(1);
  });

  test('missing yield is flagged, not guessed silently', () => {
    const section = { ...twoColumnRecipe, bodies: [twoColumnRecipe.bodies[1].replace(/SERVINGS:\n8/, '')] };
    const { recipe, warnings } = extractRecipe(section);
    expect(recipe.yield).toEqual({ value: 1, unit: 'batch' });
    expect(warnings.some((w) => /No servings or yield/.test(w))).toBe(true);
  });
});
