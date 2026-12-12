import { validateGeneratedAnswer } from '../src/modules/chatbot/chatbot.validation.js';

const evidence = [
  {
    entity_id: 'book1',
    text: '1 cup (240grams) buttermilk\n140g caster sugar\nPreheat oven to 350 degrees F (175 degrees C).\nBake for 30 mins.',
  },
];
const check = (answer) =>
  validateGeneratedAnswer({ generated: { answer_markdown: answer, citations: [] }, evidenceChunks: evidence });

describe('Grounded answer validator', () => {
  test('accepts quantities that are in the evidence, even when the source glues number and unit', () => {
    expect(check('Use 1 cup (240 grams) buttermilk and 140g caster sugar.').valid).toBe(true);
    expect(check('Bake at 350°F (175°C) for 30 minutes.').valid).toBe(true);
    expect(check('Preheat the oven to 350 degrees F.').valid).toBe(true);
  });

  test('rejects quantities that are not in the evidence', () => {
    expect(check('Use 300 grams of buttermilk.').valid).toBe(false);
    expect(check('Bake at 190 degrees Celsius.').valid).toBe(false);
    expect(check('Bake for 45 minutes.').valid).toBe(false);
  });

  test('ignores numbers that are not quantities, and words that only start like a unit', () => {
    expect(check('Step 4: beat 2 large eggs, then add 1 lemon.').valid).toBe(true);
  });
});
