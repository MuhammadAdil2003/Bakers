import {
  splitIntoPages,
  headingFromText,
  groupPagesIntoSections,
  buildBakingKnowledgeChunks,
  CHUNK_MAX_CHARS,
  repairColumnTables,
} from '../src/modules/knowledge/knowledge.chunking.js';
import { cleanPdfText } from '../src/modules/knowledge/knowledge.pdf.js';

const page = (n, total, text) => `${text}\n\n-- ${n} of ${total} --\n\n`;
const recipeBody = (name, lines = 30) =>
  [`Ingredients:`, ...Array.from({ length: lines }, (_, i) => `Step ${i + 1}: ${name} instruction number ${i + 1} at 180 degrees.`)].join('\n');

const book = [
  page(1, 6, 'RED VELVET\nWITH CREAM CHEESE\nFROSTING\n20'),
  page(2, 6, recipeBody('red velvet')),
  page(3, 6, 'LEMON CAKE\n18'),
  page(4, 6, recipeBody('lemon')),
  page(5, 6, '42'),
  page(6, 6, recipeBody('huge', 120)),
].join('');

describe('Long-document chunking', () => {
  test('splits pdf-parse text on page markers with page numbers', () => {
    const pages = splitIntoPages(book);
    expect(pages.map((p) => p.page)).toEqual([1, 2, 3, 4, 5, 6]);
    expect(pages[0].text).toContain('RED VELVET');
  });

  test('content without page markers is one page', () => {
    expect(splitIntoPages('Just a short article.')).toEqual([{ page: null, text: 'Just a short article.' }]);
  });

  test('builds readable headings from capitalised title pages', () => {
    expect(headingFromText('RED VELVET\nWITH CREAM CHEESE\nFROSTING\n20')).toBe('Red Velvet With Cream Cheese Frosting');
    expect(headingFromText('COCONUT\nCREAM CAKE\nAdditional Ingredients: Garnish:\n1 cup heavy cream')).toBe('Coconut Cream Cake');
  });

  test('keeps each title page with its recipe and skips empty pages', () => {
    const sections = groupPagesIntoSections(splitIntoPages(book));
    expect(sections.map((s) => s.heading)).toEqual([
      'Red Velvet With Cream Cheese Frosting',
      'Lemon Cake',
      'Ingredients:',
    ]);
    expect(sections[0]).toMatchObject({ pageStart: 1, pageEnd: 2 });
    expect(sections[1]).toMatchObject({ pageStart: 3, pageEnd: 4 });
  });

  test('builds bounded chunks that cite their section and pages; long sections split into sibling parts', () => {
    const chunks = buildBakingKnowledgeChunks({
      _id: 'doc1',
      title: 'Test Book',
      content: book,
      content_type: 'baking_science',
      language: 'en',
    });
    const redVelvet = chunks.find((c) => c.metadata.heading.startsWith('Red Velvet'));
    expect(redVelvet.text.split('\n')[0]).toBe('Red Velvet With Cream Cheese Frosting | Test Book, pp. 1-2');
    expect(redVelvet.text).toContain('red velvet instruction number 30');
    expect(redVelvet.section).toBe('pp. 1-2');
    expect(redVelvet.title).toBe('Test Book: Red Velvet With Cream Cheese Frosting');

    const huge = chunks.filter((c) => c.metadata.page_start === 6);
    expect(huge.length).toBeGreaterThan(1);
    huge.forEach((c, i) => {
      expect(c.metadata.part_index).toBe(i);
      expect(c.metadata.part_count).toBe(huge.length);
    });
    // Every step of the long page survives the split.
    const joined = huge.map((c) => c.text).join('\n');
    for (let i = 1; i <= 120; i++) expect(joined).toContain(`huge instruction number ${i} `);

    for (const c of chunks) expect(c.text.length).toBeLessThanOrEqual(CHUNK_MAX_CHARS + 200);
    expect(new Set(chunks.map((c) => c.chunk_id)).size).toBe(chunks.length);
  });
});

describe('PDF text cleanup', () => {
  test('rejoins split ligatures without merging ordinary words', () => {
    expect(cleanPdfText('All-purpose fl our, light and fl uff y. Sift fi ne sugar.')).toBe(
      'All-purpose flour, light and fluffy. Sift fine sugar.'
    );
    expect(cleanPdfText('Mix briefl y to create the zebra eff ect with coff ee.')).toBe(
      'Mix briefly to create the zebra effect with coffee.'
    );
    expect(cleanPdfText('Turn the oven off and leave it. Stuff it if needed.')).toBe(
      'Turn the oven off and leave it. Stuff it if needed.'
    );
  });
});

describe('manuals with running page headers', () => {
  const page = (n, chapter, body) => ({ page: n, text: `${chapter}\n${n}\n© ACME 2013\nTrainee Manual\n${body}` });
  const pages = [
    ...Array.from({ length: 6 }, (_, i) => page(i + 1, 'Element 1: Prepare cakes', i === 0 ? 'Element 1:\nPrepare cakes\nCreaming method\nBeat the fat and sugar until light.' : `Topic ${i}\nSome text about cakes and sponges here.`)),
    ...Array.from({ length: 6 }, (_, i) => page(i + 7, 'Element 2: Store cakes', `${['Freezing', 'Chilling', 'Room storage', 'Labelling', 'Packaging', 'Shelf life'][i]}\nWrap cakes well before storing them, case ${i}.`)),
  ];

  test('running headers are removed and page sub-headings become the heading', () => {
    const sections = groupPagesIntoSections(pages);
    expect(sections[0].heading).toBe('Element 1: Prepare cakes — Creaming method');
    expect(sections[0].bodies[0]).not.toMatch(/ACME|Trainee Manual/);
    expect(sections[0].bodies[0]).not.toMatch(/^Element 1/);
    expect(sections[6].heading).toBe('Element 2: Store cakes — Freezing');
  });

  test('documents without running headers keep page grouping', () => {
    const book = [
      { page: 1, text: 'LEMON\nCAKE' },
      { page: 2, text: '1 cup flour\n2 eggs\nDirections\nStep 1\nMix well and bake for 30 minutes at 180C. '.repeat(3) },
    ];
    expect(groupPagesIntoSections(book)[0].heading).toBe('Lemon Cake');
  });
});

describe('repairColumnTables', () => {
  test('zips name and value columns back into rows', () => {
        expect(
      repairColumnTables(['Item Ingredients Weight (gm) Method', 'A Butter', 'Water', 'Salt', 'Sugar', '200', '500', 'pinch', 'pinch', 'B Flour, hard 350'])
    ).toEqual(['Item Ingredients Weight (gm) Method', 'A Butter 200', 'Water 500', 'Salt pinch', 'Sugar pinch', 'B Flour, hard 350']);
  });

  test('a percent column is attached to its row', () => {
        expect(repairColumnTables(['Item Ingredients Weight (gm) %', 'A Margarine', 'Caster Sugar', '.450', '.450', '72', '72'])).toEqual([
      'Item Ingredients Weight (gm) %',
      'A Margarine .450 (72%)',
      'Caster Sugar .450 (72%)',
    ]);
  });

  test('prose is left alone', () => {
        const prose = ['Boil the water.', 'Add the flour while stirring.', 'Cook on low heat.'];
    expect(repairColumnTables(prose)).toEqual(prose);
  });
});
