import { generateWithLocalLlama, getConcurrencyState } from '../src/providers/local-llm.provider.js';
import { validateGeneratedAnswer } from '../src/modules/chatbot/chatbot.validation.js';

describe('Local llama.cpp Provider & Evidence Validation', () => {
  test('Fails gracefully when llama-server is unavailable (never fabricates answer)', async () => {
    process.env.LLAMA_SERVER_URL = 'http://127.0.0.1:19999';
    process.env.LLAMA_TIMEOUT_MS = '2000';
    await expect(
      generateWithLocalLlama({
        userMessage: 'How to bake a chocolate cake?',
        language: 'en',
        evidenceChunks: [
          {
            entity_id: 'r1',
            version_id: 'v1',
            title: 'Chocolate Cake',
            section: 'Ingredients',
            text: 'Flour: 200 g',
          },
        ],
      })
    ).rejects.toThrow();
    expect(getConcurrencyState().activeCount).toBe(0);
  });

  test('Post-generation validator rejects unsupported quantities', () => {
    const res = validateGeneratedAnswer({
      generated: {
        answer_markdown: 'Use 500 g of flour and bake at 220°C.',
        citations: [{ source_id: 'r1' }],
        tutorial_links: [],
      },
      evidenceChunks: [
        {
          entity_id: 'r1',
          text: 'Ingredients: Flour: 200 g. Oven: 180°C.',
        },
      ],
    });
    expect(res.valid).toBe(false);
    expect(res.reason).toContain('Unsupported quantity/unit');
  });

  test('Post-generation validator rejects invented citations and unapproved URLs', () => {
    const badCit = validateGeneratedAnswer({
      generated: {
        answer_markdown: 'Use 200 g of flour.',
        citations: [{ source_id: 'invented-id' }],
        tutorial_links: [],
      },
      evidenceChunks: [{ entity_id: 'r1', text: 'Flour: 200 g' }],
    });
    expect(badCit.valid).toBe(false);

    const badUrl = validateGeneratedAnswer({
      generated: {
        answer_markdown: 'Use 200 g of flour.',
        citations: [{ source_id: 'r1' }],
        tutorial_links: [{ url: 'https://evil.example.com/fake' }],
      },
      evidenceChunks: [{ entity_id: 'r1', text: 'Flour: 200 g' }],
      allowedTutorials: [{ exact_url: 'https://approved.example.com/tut' }],
    });
    expect(badUrl.valid).toBe(false);
  });

  test('Post-generation validator accepts grounded answer', () => {
    const ok = validateGeneratedAnswer({
      generated: {
        answer_markdown: 'Use 200 g of flour and bake at 180°C for 30 min.',
        citations: [{ source_id: 'r1' }],
        tutorial_links: [{ url: 'https://approved.example.com/tut' }],
      },
      evidenceChunks: [{ entity_id: 'r1', text: 'Flour: 200 g. Oven: 180°C. Bake 30 min.' }],
      allowedTutorials: [{ exact_url: 'https://approved.example.com/tut' }],
    });
    expect(ok.valid).toBe(true);
  });
});
