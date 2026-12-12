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
  ]
    .join(' ')
    .replace(/(\d),(?=\d{3}\b)/g, '$1'); // "2,499" -> "2499"
  // Numbers may be glued to their unit in source text ("240grams", "140g", "350F"), so do not require a word boundary.
  const corpusNumbers = new Set(corpus.match(/(?<![\d.])\d+(?:\.\d+)?(?![\d])/g) || []);

  // Extract numbers with units/temperatures from generated answer (e.g. "200 g", "180°C", "30 min")
  const unitNumberMatches =
    generated.answer_markdown.match(
      /\b\d+(?:\.\d+)?\s*(?:g|grams?|kg|ml|l|cups?|tbsp|tsp|teaspoons?|tablespoons?|oz|ounces?|lbs?|pounds?|min|mins|minutes|hrs|hours|inch|inches|°\s*[CF]?|degrees?(?:\s+(?:celsius|fahrenheit|[CF]))?|[CF]|servings)(?![\p{L}])/giu
    ) || [];

  for (const match of unitNumberMatches) {
    const num = match.match(/\d+(?:\.\d+)?/)?.[0];
    if (num && !corpusNumbers.has(num)) {
      return { valid: false, reason: `Unsupported quantity/unit in answer: ${match}` };
    }
  }

  // Prices must be copied from the live data, never invented or recalculated.
  const answerPlain = generated.answer_markdown.replace(/(\d),(?=\d{3}\b)/g, '$1');
  for (const m of answerPlain.matchAll(/(?:Rs\.?|PKR|Rupees?)\s*(\d+(?:\.\d+)?)/gi)) {
    if (!corpusNumbers.has(m[1])) {
      return { valid: false, reason: `Unsupported price in answer: ${m[0]}` };
    }
  }

  return { valid: true };
}
