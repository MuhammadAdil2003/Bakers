/**
 * Independent Post-Generation Evidence Validator.
 * Rejects generated answers containing unsupported quantities, invented citations, or unapproved URLs.
 */
export function validateGeneratedAnswer({
  generated,
  evidenceChunks,
  allowedTutorials = [],
  calculatorResult = null,
}) {
  if (!generated || !generated.answer_markdown) {
    return { valid: false, reason: 'Empty generated answer' };
  }

  const allowedSourceIds = new Set(evidenceChunks.map((c) => String(c.entity_id)));
  const allowedUrls = new Set(allowedTutorials.map((t) => t.exact_url));

  for (const cit of generated.citations || []) {
    if (!allowedSourceIds.has(String(cit.source_id))) {
      return { valid: false, reason: `Invented citation source_id: ${cit.source_id}` };
    }
  }

  for (const tut of generated.tutorial_links || []) {
    if (!allowedUrls.has(tut.url)) {
      return { valid: false, reason: `Unapproved tutorial URL: ${tut.url}` };
    }
  }

  // Build corpus of all numbers present in retrieved evidence + calculatorResult
  const corpus = [
    ...evidenceChunks.map((c) => c.text),
    calculatorResult ? JSON.stringify(calculatorResult) : '',
  ].join(' ');
  const corpusNumbers = new Set((corpus.match(/\b\d+(?:\.\d+)?\b/g) || []));

  // Extract numbers with units/temperatures from generated answer (e.g. "200 g", "180°C", "30 min")
  const unitNumberMatches =
    generated.answer_markdown.match(/\b\d+(?:\.\d+)?\s*(?:g|kg|ml|l|cup|cups|tbsp|tsp|oz|lb|min|minutes|hrs|hours|°?[CF]|servings)\b/gi) ||
    [];

  for (const match of unitNumberMatches) {
    const num = match.match(/\d+(?:\.\d+)?/)?.[0];
    if (num && !corpusNumbers.has(num)) {
      return { valid: false, reason: `Unsupported quantity/unit in answer: ${match}` };
    }
  }

  return { valid: true };
}
