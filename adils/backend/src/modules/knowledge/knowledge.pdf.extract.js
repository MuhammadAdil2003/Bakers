/**
 * Turns PDF sections into reviewable recipe / knowledge drafts.
 *
 * Pure functions, no database. Designed PDFs often use two columns, so extracted text interleaves
 * ingredient lines with method steps and wraps long ingredient lines. The parser is deliberately
 * conservative: every line it cannot place with confidence is kept verbatim (raw_text) and reported
 * as a warning for the reviewer. Nothing produced here is ever auto-approved.
 */

const FRACTIONS = { '½': 0.5, '¼': 0.25, '¾': 0.75, '⅓': 1 / 3, '⅔': 2 / 3, '⅛': 0.125, '⅜': 0.375, '⅝': 0.625, '⅞': 0.875 };
const FRAC_CHARS = Object.keys(FRACTIONS).join('');

// Leading quantity: "2", "2.5", "1 1/2", "1/2", "2½", "½".
const QTY_RE = new RegExp(`^(\\d+\\s+\\d+\\/\\d+|\\d+\\/\\d+|\\d+(?:\\.\\d+)?\\s*[${FRAC_CHARS}]?|[${FRAC_CHARS}])(?=\\s|\\(|$|(?:g|gm|kg|ml|grams?|oz)\\b)`);

const UNITS = [
  ['cups', 'cup'], ['cup', 'cup'],
  ['tablespoons', 'tbsp'], ['tablespoon', 'tbsp'], ['tbsps', 'tbsp'], ['tbsp', 'tbsp'], ['tbs', 'tbsp'],
  ['teaspoons', 'tsp'], ['teaspoon', 'tsp'], ['tsps', 'tsp'], ['tsp', 'tsp'],
  ['grams', 'g'], ['gram', 'g'], ['gm', 'g'], ['g', 'g'], ['kilograms', 'kg'], ['kg', 'kg'],
  ['millilitres', 'ml'], ['milliliters', 'ml'], ['ml', 'ml'], ['litres', 'l'], ['liters', 'l'], ['l', 'l'],
  ['ounces', 'oz'], ['ounce', 'oz'], ['oz', 'oz'], ['pounds', 'lb'], ['pound', 'lb'], ['lbs', 'lb'], ['lb', 'lb'],
  ['pinch', 'pinch'], ['sticks', 'stick'], ['stick', 'stick'], ['bags', 'bag'], ['bag', 'bag'], ['cans', 'can'], ['can', 'can'],
  ['packets', 'packet'], ['packet', 'packet'], ['packs', 'pack'], ['pack', 'pack'], ['drops', 'drop'], ['drop', 'drop'],
];
const UNIT_RE = new RegExp(`^(${UNITS.map(([u]) => u).join('|')})\\.?(?![a-z])`, 'i');
const UNIT_MAP = Object.fromEntries(UNITS);

const STEP_RE = /^step\s*(\d+)\s*:?\s*(.*)$/i;
const NUMBERED_STEP_RE = /^(\d{1,2})[.)]\s+(.{8,})$/;
const MARKER_RE = /^(ingredients?|directions?|method|instructions?|preparation)\s*:?\s*$/i;
// Sub-recipe group headings: "Cake Ingredients:", "Frosting:", "Additional Ingredients: Garnish:".
const GROUP_RE = /^(?:[\p{L}][\p{L} &'’-]{0,40}:\s*)+$/u;
const TIMING_LABEL_RE = /^(prep(?:aration)?(?:\s*time)?|cook(?:ing)?(?:\s*time)?|bak(?:e|ing)\s*time|total\s*time|ready\s*in|servings?|serves|yield|makes)\s*:\s*(.*)$/i;
// "350 degrees F", "325°F", "180 °C", "350F"; a bare "350 degrees" is handled separately.
const OVEN_RE = /(\d{3})\s*(?:°|º|degrees?)?\s*([CF])\b(?![a-z])/i;
const OVEN_NO_UNIT_RE = /(?:oven|bake|heat)[^.]{0,40}?\b(\d{3})\s*(?:°|º|degrees?)(?!\s*[CF]\b)/i;
// A line of at least this length that is followed by a short fragment was wrapped by the PDF column.
const WRAP_MIN_CHARS = 22;
const BARE_PAGE_RE = /^\d{1,3}$/;
// "20 minutes to cool." is a wrapped method line, not an ingredient.
const DURATION_START_RE = /^\d+\s*(?:(?:to|-|–)\s*\d+\s*)?(?:minutes?|mins?\b|hours?|hrs?\b|seconds?|secs?\b)/i;

export function parseQuantity(text) {
  const s = String(text).trim();
  if (FRACTIONS[s] !== undefined) return FRACTIONS[s];
  let m = s.match(/^(\d+)\s+(\d+)\/(\d+)$/);
  if (m) return Number(m[1]) + Number(m[2]) / Number(m[3]);
  m = s.match(/^(\d+)\/(\d+)$/);
  if (m) return Number(m[1]) / Number(m[2]);
  m = s.match(new RegExp(`^(\\d+(?:\\.\\d+)?)\\s*([${FRAC_CHARS}])?$`));
  if (m) return Number(m[1]) + (m[2] ? FRACTIONS[m[2]] : 0);
  return null;
}

/** "1½ cups (375 grams) granulated sugar" -> { quantity: 1.5, unit: 'cup', name: 'granulated sugar', preparation_note: '375 grams', raw_text } */
export function parseIngredientLine(line, position) {
  const raw = line.replace(/\s+/g, ' ').trim();
  const qm = raw.match(QTY_RE);
  if (!qm) return { position, name: raw.slice(0, 200), raw_text: raw.slice(0, 300), quantity: null, unit: null, parsed: false };

  const quantity = parseQuantity(qm[1]);
  let rest = raw.slice(qm[0].length).trim();
  const notes = [];
  // "1 (12-ounce) bag" or "1 cup (240 grams)": parentheticals around the unit become notes.
  const takeParen = () => {
    const pm = rest.match(/^\(([^)]*)\)\s*/);
    if (pm) {
      notes.push(pm[1].trim());
      rest = rest.slice(pm[0].length);
    }
  };
  takeParen();
  let unit = null;
  const um = rest.match(UNIT_RE);
  if (um) {
    unit = UNIT_MAP[um[1].toLowerCase()];
    rest = rest.slice(um[0].length).trim();
    takeParen();
  }
  rest = rest.replace(/^of\s+/i, '');
  const [namePart, ...after] = rest.split(',');
  if (after.length) notes.push(after.join(',').trim());
  const inner = namePart.match(/\(([^)]*)\)\s*$/);
  let name = namePart.trim();
  if (inner) {
    notes.push(inner[1].trim());
    name = namePart.slice(0, inner.index).trim();
  }
  if (!name) name = raw;

  return {
    position,
    name: name.slice(0, 200),
    quantity,
    unit: unit || 'whole',
    preparation_note: notes.filter(Boolean).join('; ').slice(0, 200) || undefined,
    // The verbatim source line is always kept, so a reviewer can compare it with the parse.
    raw_text: raw.slice(0, 300),
    parsed: quantity !== null,
  };
}

function minutesFrom(value, unitHint = '') {
  const v = String(value).trim();
  const hm = v.match(/^(\d{1,2}):(\d{2})$/);
  if (hm) return Number(hm[1]) * 60 + Number(hm[2]);
  const n = Number((v.match(/\d+(?:\.\d+)?/) || [])[0]);
  if (!Number.isFinite(n)) return null;
  return /h(ou)?r/i.test(`${v} ${unitHint}`) ? Math.round(n * 60) : n;
}

function stepDuration(text) {
  const hm = text.match(/(\d+)\s*(?:hours?|hrs?)\s*(?:and\s*)?(\d+)\s*(?:minutes?|mins?)\b/i);
  if (hm) return Number(hm[1]) * 60 + Number(hm[2]);
  const m = text.match(/(\d+)\s*(?:to|-|–)?\s*(\d+)?\s*(min(?:ute)?s?|hours?|hrs?)\b/i);
  if (!m) return null;
  const n = Number(m[2] || m[1]);
  return /h/i.test(m[3]) ? n * 60 : n;
}

function categoryFor(title) {
  const t = title.toLowerCase();
  if (/cookie|biscuit/.test(t)) return 'cookies';
  if (/cake|cheesecake|brownie|muffin|cupcake|red velvet/.test(t)) return 'cakes';
  if (/icing|frosting|buttercream|whipped cream|ganache|glaze/.test(t)) return 'frostings';
  if (/bread|bun|roll|loaf/.test(t)) return 'breads';
  return 'baking';
}

// A sentence ("1 more minute; remove from heat.") is method text, not an ingredient.
const isIngredientStart = (l) => QTY_RE.test(l) && !STEP_RE.test(l) && !NUMBERED_STEP_RE.test(l) && !(/[.;]\s*\S*\s*\S*[.]$/.test(l) && l.split(/\s+/).length >= 5) && !DURATION_START_RE.test(l);
// A short fragment with no sentence ending: either a wrapped ingredient line or an unmeasured ingredient.
const isFragment = (l) => l.length <= 40 && !/[.!?]$/.test(l) && !STEP_RE.test(l) && !MARKER_RE.test(l);

/** True when a section reads like a recipe: an ingredients marker plus a method marker or numbered steps. */
export function looksLikeRecipe(text) {
  const lines = String(text).split('\n').map((l) => l.trim());
  const hasIngredients = lines.some((l) => /ingredients?\s*:?$/i.test(l) || (GROUP_RE.test(l) && !TIMING_LABEL_RE.test(l)));
  const hasMethod = lines.some((l) => /^(directions?|method|instructions?)\s*:?$/i.test(l) || STEP_RE.test(l));
  const qtyLines = lines.filter(isIngredientStart).length;
  return hasIngredients && hasMethod && qtyLines >= 3;
}

/**
 * Extracts a recipe draft from one section. Returns { recipe, confidence, warnings }.
 * section: { heading, pageStart, pageEnd, bodies: [pageText, ...] }
 */
export function extractRecipe(section, { language = 'en' } = {}) {
  const warnings = [];
  const headingWords = new Set(section.heading.toLowerCase().replace(/[^\p{L}\s]/gu, ' ').split(/\s+/).filter(Boolean));
  // On the leading title page ("RED VELVET / WITH CREAM CHEESE / FROSTING / 20") drop the title lines,
  // but keep anything else printed there (garnish, timing).
  const isTitleLine = (l) => {
    const words = l.toLowerCase().replace(/[^\p{L}\s]/gu, ' ').split(/\s+/).filter(Boolean);
    return words.length > 0 && words.every((w) => headingWords.has(w));
  };
  const clean = (t) => t.split('\n').map((l) => l.replace(/\s+/g, ' ').trim()).filter(Boolean);
  const [first = '', ...rest] = section.bodies;
  const lines = [...(section.bodies.length > 1 ? clean(first).filter((l) => !isTitleLine(l)) : clean(first)), ...rest.flatMap(clean)];

  // 1. Timing / servings block ("PREP:" "15" "MINS"), read before bare numbers are dropped as page numbers.
  const timing = {};
  let servings = null;
  const kept = [];
  for (let i = 0; i < lines.length; i += 1) {
    const tm = lines[i].match(TIMING_LABEL_RE);
    if (!tm) {
      kept.push(lines[i]);
      continue;
    }
    let value = tm[2];
    let unitHint = '';
    if (!value && i + 1 < lines.length && /^[\d:.\s-]+$/.test(lines[i + 1])) {
      value = lines[i + 1];
      i += 1;
    }
    if (i + 1 < lines.length && /^(mins?|minutes|hours?|hrs?|cups?|pieces?|slices?|cookies|servings?|people)$/i.test(lines[i + 1])) {
      unitHint = lines[i + 1];
      i += 1;
    }
    const label = tm[1].toLowerCase();
    if (/serv|yield|makes/.test(label)) {
      const n = Number((String(value).match(/\d+/) || [])[0]);
      if (n) servings = { value: n, unit: unitHint && !/min|h/i.test(unitHint) ? unitHint.toLowerCase() : 'servings' };
    } else {
      const mins = minutesFrom(value, unitHint);
      if (mins !== null) {
        if (label.startsWith('prep')) timing.prep_minutes = mins;
        else if (label.startsWith('total') || label.startsWith('ready')) timing.total_minutes = mins;
        else timing.cook_minutes = mins;
      }
    }
  }

  // 2. Drop bare page numbers.
  const body = kept.filter((l) => !BARE_PAGE_RE.test(l));

  // 3. State machine over ingredients and steps.
  const ingredientLines = [];
  const steps = [];
  let mode = 'pre'; // pre | ingredient | step
  let sawStep = false;
  let interleaved = false;
  let orphans = 0;
  let lastLineLen = 0;

  const groups = [];
  for (const line of body) {
    if (MARKER_RE.test(line)) continue;
    if (GROUP_RE.test(line)) {
      if (!/^ingredients?\s*:$/i.test(line)) groups.push(line.replace(/\s+/g, ' '));
      mode = mode === 'step' ? 'step' : 'pre';
      continue;
    }
    const sm = line.match(STEP_RE) || (mode !== 'ingredient' && line.match(NUMBERED_STEP_RE));
    if (sm) {
      steps.push({ position: steps.length + 1, text: (sm[2] || '').trim() });
      mode = 'step';
      sawStep = true;
      continue;
    }
    if (isIngredientStart(line)) {
      if (sawStep) interleaved = true;
      ingredientLines.push(line);
      lastLineLen = line.length;
      mode = 'ingredient';
      continue;
    }
    if (mode === 'ingredient' && isFragment(line)) {
      // Joined to the previous line only when that line wrapped ("2½ cups (312.5 grams) sifted" + "All-purpose flour")
      // or the fragment cannot start an ingredient ("sugar", "(room temperature)"). Otherwise "5 Eggs" / "Sugar"
      // stay separate, and "Sugar" becomes an unmeasured ingredient for the reviewer.
      if (/^[\p{Ll}(]/u.test(line) || lastLineLen >= WRAP_MIN_CHARS) {
        ingredientLines[ingredientLines.length - 1] += ` ${line}`;
        lastLineLen = line.length;
        continue;
      }
      ingredientLines.push(line);
      lastLineLen = 0; // an unmeasured line is never treated as wrapped
      continue;
    }
    if (steps.length && mode !== 'pre') {
      const last = steps[steps.length - 1];
      last.text = `${last.text} ${line}`.trim();
      mode = 'step';
      continue;
    }
    // Text before any ingredient or step that has no quantity: kept verbatim for the reviewer.
    ingredientLines.push(line);
    lastLineLen = 0;
    orphans += 1;
    mode = 'ingredient';
  }

  const ingredients = ingredientLines.map((l, i) => parseIngredientLine(l, i + 1));
  const unparsed = ingredients.filter((ing) => !ing.parsed);
  for (const ing of unparsed) {
    if (!warnings.some((w) => w.includes(ing.raw_text.slice(0, 40)))) warnings.push(`Ingredient without a quantity, check it: "${ing.raw_text.slice(0, 80)}"`);
    delete ing.quantity;
    delete ing.unit;
  }
  ingredients.forEach((ing) => delete ing.parsed);

  const stepObjs = steps
    .filter((s) => s.text)
    .map((s, i) => {
      const oven = s.text.match(OVEN_RE);
      return {
        position: i + 1,
        instruction: s.text.slice(0, 2000),
        duration_minutes: stepDuration(s.text) ?? undefined,
        temperature: oven ? Number(oven[1]) : undefined,
        temperature_unit: oven ? oven[2].toUpperCase() : undefined,
      };
    });

  const allText = body.join(' ');
  let ovenMatch = allText.match(OVEN_RE);
  let oven = ovenMatch ? { temperature: Number(ovenMatch[1]), unit: ovenMatch[2].toUpperCase() } : {};
  if (!ovenMatch) {
    const bare = allText.match(OVEN_NO_UNIT_RE);
    const t = bare ? Number(bare[1]) : null;
    // Only unambiguous values: baking temperatures of 300+ are Fahrenheit, 250 and below are Celsius.
    if (t && (t >= 300 || t <= 250)) {
      oven = { temperature: t, unit: t >= 300 ? 'F' : 'C' };
      ovenMatch = bare;
      warnings.push(`Oven temperature "${bare[0].slice(-20).trim()}" has no unit; assumed ${t}°${oven.unit}. Check it.`);
    }
  }

  let yieldObj = servings;
  if (!yieldObj) {
    const ym = allText.match(/\b(?:serves|makes|yields?)\s+(?:about\s+)?(\d+)\s*([a-z]+)?/i);
    if (ym) yieldObj = { value: Number(ym[1]), unit: ym[2] && !/^(to|and)$/i.test(ym[2]) ? ym[2].toLowerCase() : 'servings' };
  }
  if (!yieldObj) {
    yieldObj = { value: 1, unit: 'batch' };
    warnings.push('No servings or yield found; set to "1 batch". Check the source.');
  }

  if (groups.length) warnings.push(`The recipe has ingredient groups (${groups.join(' ').slice(0, 120)}); lines were not assigned to groups. Set group_name if needed.`);
  if (interleaved) warnings.push('Two-column page: ingredient and step lines were interleaved in the PDF text. Check ingredient order and wrapped lines.');
  if (!stepObjs.length) warnings.push('No method steps were found.');
  if (!ovenMatch && !/frosting|icing|cream|glaze/i.test(section.heading)) warnings.push('No oven temperature found.');

  let confidence = 1;
  confidence -= Math.min(0.4, unparsed.length * 0.08);
  if (interleaved) confidence -= 0.15;
  if (!stepObjs.length) confidence -= 0.4;
  if (!servings) confidence -= 0.1;
  if (orphans) confidence -= 0.05;
  if (groups.length) confidence -= 0.1;
  confidence = Math.max(0.05, Math.round(confidence * 100) / 100);

  const title = section.heading.slice(0, 200);
  return {
    recipe: {
      title,
      category_id: categoryFor(title),
      language,
      yield: yieldObj,
      timing,
      oven,
      ingredients,
      steps: stepObjs.length ? stepObjs : [{ position: 1, instruction: '(No steps extracted; add them from the source.)' }],
    },
    confidence,
    warnings,
  };
}

/** Plain text for a knowledge section: title-page lines and bare page numbers removed. */
export function sectionText(section) {
  return section.bodies
    .join('\n\n')
    .split('\n')
    .filter((l) => !BARE_PAGE_RE.test(l.trim()))
    .join('\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}
