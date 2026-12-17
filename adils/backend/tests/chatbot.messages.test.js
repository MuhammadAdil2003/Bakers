import { FIXED_ABSTENTION_MESSAGE } from '../src/modules/chatbot/chatbot.messages.js';
import { scaleRecipeDeterministic } from '../src/modules/chatbot/chatbot.service.js';
import { validateGeneratedAnswer } from '../src/modules/chatbot/chatbot.validation.js';

describe('Chatbot fixed reply, scaling and evidence checks', () => {
  test('Fixed abstention constant matches spec', () => {
    expect(FIXED_ABSTENTION_MESSAGE).toBe(
      "I'm here to assist you with BakeHouse & baking! Please ask about verified recipes, ingredients, shop cakes & prices, baking courses, or your orders, and I'll be happy to help."
    );
  });

  test('Deterministic recipe scaling', () => {
    const scaled = scaleRecipeDeterministic(
      {
        recipe_id: 'r1',
        _id: 'v1',
        yield: { value: 8, unit: 'servings' },
        ingredients: [
          { name: 'Flour', quantity: 200, unit: 'g' },
          { name: 'Sugar', quantity: 100, unit: 'g' },
        ],
      },
      16
    );
    expect(scaled.ingredients[0].scaled_quantity).toBe(400);
    expect(scaled.ingredients[1].scaled_quantity).toBe(200);
  });

  const products = [{ entity_id: 'live:products', text: '- Kitkat Cake: Rs. 1,999.2 (was Rs. 2,499, 20% off)\n- Millenium Cake: Rs. 2,000' }];
  const answer = (text) => ({ answer_markdown: text, citations: [], tutorial_links: [] });

  test('Prices copied from live data pass (with or without thousands separators)', () => {
    expect(validateGeneratedAnswer({ generated: answer('Millenium Cake is Rs. 2,000 and Kitkat Cake is Rs 2499.'), evidenceChunks: products }).valid).toBe(true);
  });

  test('An invented price is rejected', () => {
    const r = validateGeneratedAnswer({ generated: answer('Kitkat Cake costs Rs. 1,500.'), evidenceChunks: products });
    expect(r.valid).toBe(false);
    expect(r.reason).toMatch(/price/);
  });
});
