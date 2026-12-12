import crypto from 'crypto';
import { normalizeForEmbedding } from '../../providers/embedding.provider.js';

export function sha256(input) {
  return crypto.createHash('sha256').update(String(input)).digest('hex');
}

export function buildRecipeChunks(versionDoc) {
  const recipeId = String(versionDoc.recipe_id);
  const versionId = String(versionDoc._id);
  const baseMeta = {
    recipe_id: recipeId,
    version_id: versionId,
    title: versionDoc.title,
    category: versionDoc.category_id,
    language: versionDoc.language,
    dietary_tags: versionDoc.dietary_tags || [],
    yield: versionDoc.yield,
  };

  const chunks = [];

  // 1. Overview chunk
  const overviewParts = [
    `Recipe: ${versionDoc.title}`,
    versionDoc.alternate_names?.length ? `Also known as: ${versionDoc.alternate_names.join(', ')}` : '',
    `Category: ${versionDoc.category_id}`,
    `Yield: ${versionDoc.yield.value} ${versionDoc.yield.unit}`,
    versionDoc.timing?.prep_minutes != null ? `Prep time: ${versionDoc.timing.prep_minutes} min` : '',
    versionDoc.timing?.cook_minutes != null ? `Cook time: ${versionDoc.timing.cook_minutes} min` : '',
    versionDoc.oven?.temperature != null ? `Oven: ${versionDoc.oven.temperature}°${versionDoc.oven.unit || 'C'}` : '',
    versionDoc.pan?.size ? `Pan: ${versionDoc.pan.shape || ''} ${versionDoc.pan.size}`.trim() : '',
    versionDoc.dietary_tags?.length ? `Dietary: ${versionDoc.dietary_tags.join(', ')}` : '',
    versionDoc.description || '',
  ].filter(Boolean);

  const overviewText = overviewParts.join('\n');
  chunks.push({
    chunk_id: `${recipeId}:${versionId}:overview`,
    entity_type: 'recipe',
    entity_id: versionDoc.recipe_id,
    version_id: versionDoc._id,
    source_id: versionDoc.source_id || null,
    title: versionDoc.title,
    section: 'Overview',
    content_type: 'recipe',
    category: versionDoc.category_id,
    language: versionDoc.language,
    visibility: 'public',
    text: overviewText,
    normalized_text: normalizeForEmbedding(overviewText),
    content_hash: sha256(overviewText),
    metadata: baseMeta,
  });

  // 2. Ingredients chunk (keep intact)
  const ingLines = (versionDoc.ingredients || [])
    .slice()
    .sort((a, b) => a.position - b.position)
    .map((ing) => {
      const grp = ing.group_name ? `[${ing.group_name}] ` : '';
      const note = ing.preparation_note ? ` (${ing.preparation_note})` : '';
      const amount = ing.quantity != null ? `${ing.quantity} ${ing.unit || ''}`.trim() : ing.raw_text || '';
      return `${ing.position}. ${grp}${ing.name}: ${amount}${note}`;
    });
  const ingText = `Ingredients for ${versionDoc.title} (${versionDoc.yield.value} ${versionDoc.yield.unit}):\n${ingLines.join('\n')}`;
  chunks.push({
    chunk_id: `${recipeId}:${versionId}:ingredients`,
    entity_type: 'recipe',
    entity_id: versionDoc.recipe_id,
    version_id: versionDoc._id,
    source_id: versionDoc.source_id || null,
    title: versionDoc.title,
    section: 'Ingredients',
    content_type: 'recipe',
    category: versionDoc.category_id,
    language: versionDoc.language,
    visibility: 'public',
    text: ingText,
    normalized_text: normalizeForEmbedding(ingText),
    content_hash: sha256(ingText),
    metadata: baseMeta,
  });

  // 3. Method steps chunk(s)
  const sortedSteps = (versionDoc.steps || []).slice().sort((a, b) => a.position - b.position);
  const stepLines = sortedSteps.map((st) => {
    const extras = [];
    if (st.duration_minutes != null) extras.push(`${st.duration_minutes} min`);
    if (st.temperature != null) extras.push(`${st.temperature}°${st.temperature_unit || 'C'}`);
    const extraStr = extras.length ? ` [${extras.join(', ')}]` : '';
    return `Step ${st.position}: ${st.instruction}${extraStr}`;
  });
  const methodText = `Method for ${versionDoc.title}:\n${stepLines.join('\n')}`;
  chunks.push({
    chunk_id: `${recipeId}:${versionId}:method`,
    entity_type: 'recipe',
    entity_id: versionDoc.recipe_id,
    version_id: versionDoc._id,
    source_id: versionDoc.source_id || null,
    title: versionDoc.title,
    section: 'Method',
    content_type: 'recipe',
    category: versionDoc.category_id,
    language: versionDoc.language,
    visibility: 'public',
    text: methodText,
    normalized_text: normalizeForEmbedding(methodText),
    content_hash: sha256(methodText),
    metadata: baseMeta,
  });

  return chunks;
}

export function buildTutorialChunks(tutorialDoc) {
  const id = String(tutorialDoc._id);
  const text = [
    `Tutorial: ${tutorialDoc.title}`,
    tutorialDoc.description || '',
    tutorialDoc.steps?.length ? `Steps:\n${tutorialDoc.steps.map((s, i) => `${i + 1}. ${s}`).join('\n')}` : '',
  ]
    .filter(Boolean)
    .join('\n');

  return [
    {
      chunk_id: `${id}:${id}:tutorial`,
      entity_type: 'tutorial',
      entity_id: tutorialDoc._id,
      version_id: tutorialDoc._id,
      source_id: tutorialDoc.source_id || null,
      title: tutorialDoc.title,
      section: 'Tutorial',
      content_type: 'tutorial',
      category: tutorialDoc.category || 'tutorials',
      language: tutorialDoc.language,
      // "enrolled" tutorials keep their own visibility so chat retrieval (public + authenticated) never uses them.
      visibility: ['public', 'authenticated'].includes(tutorialDoc.access_level) ? tutorialDoc.access_level : 'enrolled',
      text,
      normalized_text: normalizeForEmbedding(text),
      content_hash: sha256(text),
      metadata: { exact_url: tutorialDoc.exact_url },
    },
  ];
}

// ---------------------------------------------------------------------------
// Long-document chunking (PDF books, guides, articles)
// ---------------------------------------------------------------------------

// Page separator written by pdf-parse: "-- 12 of 85 --". It closes page 12.
const PAGE_MARKER_RE = /\n?-- (\d+) of (\d+) --\n?/g;

export const CHUNK_TARGET_CHARS = Number(process.env.KB_CHUNK_TARGET_CHARS || 1800);
export const CHUNK_MAX_CHARS = Number(process.env.KB_CHUNK_MAX_CHARS || 2400);
export const CHUNK_OVERLAP_CHARS = Number(process.env.KB_CHUNK_OVERLAP_CHARS || 200);
// A page shorter than this is treated as a title/heading page (e.g. "RED VELVET\nWITH CREAM CHEESE\nFROSTING").
const HEADING_PAGE_MAX_CHARS = 250;
// Pages with fewer letters than this carry no content (blank pages, bare page numbers).
const MIN_PAGE_LETTERS = 4;

function countLetters(s) {
  return (s.match(/\p{L}/gu) || []).length;
}

/**
 * Splits document content into pages. PDF text from pdf-parse carries "-- N of M --" markers;
 * any other content is treated as a single page.
 */
export function splitIntoPages(content = '') {
  const text = String(content).replace(/\r\n?/g, '\n');
  const pages = [];
  let last = 0;
  let match;
  PAGE_MARKER_RE.lastIndex = 0;
  while ((match = PAGE_MARKER_RE.exec(text)) !== null) {
    pages.push({ page: Number(match[1]), text: text.slice(last, match.index).trim() });
    last = match.index + match[0].length;
  }
  const tail = text.slice(last).trim();
  if (pages.length === 0) return [{ page: null, text: tail }];
  if (tail) pages.push({ page: pages[pages.length - 1].page + 1, text: tail });
  return pages;
}

/** Turns a heading page into a one-line title: "RED VELVET\nWITH CREAM\n20" -> "Red Velvet With Cream". */
export function headingFromText(text = '') {
  const lines = String(text)
    .split('\n')
    .map((l) => l.replace(/\t/g, ' ').trim())
    .filter((l) => countLetters(l) >= 2 && !/^(page|prep|cook|total|mins?|yield)\b/i.test(l));
  if (lines.length === 0) return '';
  const isCaps = (l) => l === l.toUpperCase();
  // A capitalised title can span several lines ("RED VELVET / WITH CREAM CHEESE / FROSTING");
  // it ends at the first line that is not capitals or that starts content ("Garnish:").
  const titleLines = [];
  if (isCaps(lines[0])) {
    for (const l of lines) {
      if (titleLines.length >= 5 || l.includes(':') || !/^[\p{Lu}\d\s()&'’,.\-/]+(\([^)]*\))?$/u.test(l)) break;
      titleLines.push(l);
    }
  }
  const heading = (titleLines.length ? titleLines : [lines[0]]).join(' ').replace(/\s+/g, ' ').trim().slice(0, 100);
  if (!heading) return '';
  // Title-case headings written in capitals for readable citations.
  return heading === heading.toUpperCase()
    ? heading.toLowerCase().replace(/(^|[\s(\-/])(\p{L})/gu, (m, p, c) => p + c.toUpperCase())
    : heading;
}

/** Splits an oversized body on line boundaries into parts of ~CHUNK_TARGET_CHARS with overlap. */
function splitLongBody(body) {
  const lines = body.split('\n');
  const parts = [];
  let current = [];
  let len = 0;
  for (const line of lines) {
    if (len + line.length + 1 > CHUNK_TARGET_CHARS && current.length > 0) {
      parts.push(current.join('\n'));
      // Carry trailing lines forward as overlap so no step is cut from its context.
      const overlap = [];
      let olen = 0;
      for (let i = current.length - 1; i >= 0 && olen + current[i].length <= CHUNK_OVERLAP_CHARS; i--) {
        overlap.unshift(current[i]);
        olen += current[i].length + 1;
      }
      current = overlap;
      len = olen;
    }
    current.push(line);
    len += line.length + 1;
  }
  if (current.length) parts.push(current.join('\n'));
  return parts;
}

/**
 * Groups pages into sections. A short heading page starts a new section and is joined
 * with the content page(s) that follow it, so a recipe title stays with its recipe.
 * Consecutive content pages are packed up to CHUNK_TARGET_CHARS.
 */
// ---------------------------------------------------------------------------
// Manuals and textbooks: running page headers ("Element 1: Prepare and bake cakes", "© ASEAN 2013",
// "Trainee Manual") repeat at the top of most pages and say nothing about the page's topic.
// They are removed, the chapter line is kept as context, and the page's own sub-headings
// ("Two Stage method", "Choux pastry") become the section heading used for retrieval.
// Documents without running headers (e.g. the recipe book) keep the page-grouping logic below.
// ---------------------------------------------------------------------------
const HEADER_ZONE_LINES = 5;
const RECIPE_MARKER_RE = /^(step\s*\d+|ingredients?:?|directions?:?|method:?|prep:?|mins?|servings?:?|total\s+time:?|cook\s+time:?)$/i;
const normLine = (l) => l.replace(/\d+/g, '').replace(/\s+/g, ' ').trim().toLowerCase();

/** Lines that repeat in the top zone of many pages. Returns null when the document has none. */
export function detectRunningHeaders(pages) {
  const content = pages.filter((p) => countLetters(p.text) >= MIN_PAGE_LETTERS);
  if (content.length < 10) return null;
  const counts = new Map();
  for (const p of content) {
    const top = new Set(
      p.text.split('\n').map((l) => l.trim()).filter(Boolean).slice(0, HEADER_ZONE_LINES)
        .filter((l) => countLetters(l) >= 3 && !RECIPE_MARKER_RE.test(l))
        .map(normLine)
    );
    for (const l of top) counts.set(l, (counts.get(l) || 0) + 1);
  }
  const minPages = Math.max(5, Math.ceil(content.length * 0.03));
  const headers = new Set([...counts].filter(([, n]) => n >= minPages).map(([l]) => l));
  // Only a document where most pages carry a running header is treated as a manual.
  const pagesWithHeader = content.filter((p) =>
    p.text.split('\n').slice(0, HEADER_ZONE_LINES + 2).some((l) => headers.has(normLine(l.trim())))
  ).length;
  if (!headers.size || pagesWithHeader < content.length * 0.6) return null;
  // Headers on most pages ("© ASEAN 2013", "Trainee Manual") are constant boilerplate; the rest
  // ("Introduction", "Element 3: Prepare and produce pastries") name the current chapter.
  const constant = new Set([...headers].filter((l) => counts.get(l) >= content.length * 0.6));
  return { headers, constant };
}

const HEADING_TAIL_STOP = new Set(['a', 'an', 'the', 'and', 'or', 'of', 'to', 'in', 'with', 'for', 'is', 'are', 'by', 'as', 'at', 'on', 'from', 'that', 'which', 'be', 'it', 'its']);

function isSubHeading(line) {
  const l = line.trim();
  if (l.length < 3 || l.length > 70) return false;
  if (!/^\p{Lu}/u.test(l)) return false; // bullets (), numbers and continuations are not headings
  if (/[.,;!?]$/.test(l) || /:\s*\S/.test(l) || /,\s/.test(l)) return false; // sentences, "Usage ratio: 2%", wrapped prose
  if (/^(item|ingredients?)\s+(ingredients?|weight|%)/i.test(l)) return false; // recipe table header rows
  if (HEADING_TAIL_STOP.has(l.replace(/:$/, '').split(/\s+/).pop().toLowerCase())) return false;
  const words = l.split(/\s+/);
  if (words.length > 9) return false;
  if (/\b\d+\s*(gm|g|kg|ml|%|°)/i.test(l)) return false;
  if (/\s(\d*\.?\d+|pinch)(\s*\(.*\))?$/i.test(l)) return false; // a repaired table row ("A Butter 200")
  return countLetters(l) >= 3;
}

// Ingredient tables come out of the PDF column by column:
//   "A Butter" "Water" "Salt" "Sugar" "200" "500" "pinch" "pinch"
// Equal-length runs of names followed by values are zipped back into rows:
//   "A Butter 200" "Water 500" "Salt pinch" "Sugar pinch"
// so a quantity can never be read against the wrong ingredient.
const TABLE_VALUE_RE = /^(\+\s*\/\s*-\s*)?\d*\.?\d+\s*(gm|g|kg|ml|l|%)?$|^#\s*\d+$|^(pinch|to taste|as required|q\.?s\.?|-)$/i;
const TABLE_HEADER_RE = /^item\b.*\b(ingredients?|weight)\b/i;
const isTableName = (l) => !TABLE_VALUE_RE.test(l) && !TABLE_HEADER_RE.test(l) && l.length <= 40 && !/[.!?]$/.test(l) && /\p{L}/u.test(l);

export function repairColumnTables(lines) {
  const out = [];
  let percentColumn = false; // the current table's header has a "%" column after the weight
  let i = 0;
  const valueRun = (from, max) => {
    let k = from;
    while (k < lines.length && TABLE_VALUE_RE.test(lines[k]) && k - from < max) k += 1;
    return k - from;
  };
  while (i < lines.length) {
    if (TABLE_HEADER_RE.test(lines[i])) percentColumn = /%/.test(lines[i]);
    let j = i;
    while (j < lines.length && isTableName(lines[j])) j += 1;
    const names = j - i;
    if (names >= 2 && valueRun(j, names) === names) {
      // A second equal run right after is the next column ("%" or method notes).
      const second = valueRun(j + names, names) === names;
      for (let x = 0; x < names; x += 1) {
        const extra = second ? (percentColumn ? ` (${lines[j + names + x]}%)` : ` | ${lines[j + names + x]}`) : '';
        out.push(`${lines[i + x]} ${lines[j + x]}${extra}`);
      }
      i = j + names * (second ? 2 : 1);
    } else {
      out.push(lines[i]);
      i += 1;
    }
  }
  return out;
}

function manualSections(pages, { headers, constant }) {
  const sections = [];
  let chapter = '';
  let lastSub = '';
  for (const p of pages) {
    if (countLetters(p.text) < MIN_PAGE_LETTERS) continue;
    const lines = p.text.split('\n').map((l) => l.trim()).filter(Boolean);
    // The chapter title is printed just above the constant boilerplate ("© ASEAN 2013").
    const firstConstant = lines.slice(0, HEADER_ZONE_LINES + 2).findIndex((l) => constant.has(normLine(l)));
    const pageChapter = firstConstant > 0
      ? lines.slice(0, firstConstant).filter((l) => !/^\d{1,3}$/.test(l)).join(' ').replace(/\s+/g, ' ').trim()
      : '';
    if (pageChapter && pageChapter !== chapter) {
      chapter = pageChapter;
      lastSub = ''; // a topic never continues into a new chapter
    }
    const chapterNorm = normLine(chapter);
    const body = [];
    lines.forEach((l, i) => {
      const n = normLine(l);
      if (i < HEADER_ZONE_LINES + 2 && (headers.has(n) || i < firstConstant)) return; // running header
      if (i < HEADER_ZONE_LINES + 2 && /^\d{1,3}$/.test(l)) return; // page number (in the header zone only: table values are numbers too)
      // The chapter title repeated on its first page ("Element 5:" / "Store cakes and pastries").
      if (body.length < 2 && n.length >= 3 && chapterNorm.includes(n)) return;
      body.push(l);
    });
    body.splice(0, body.length, ...repairColumnTables(body));
    if (countLetters(body.join(' ')) < 30) continue;

    const subs = body.filter(isSubHeading).slice(0, 3);
    const continues = !isSubHeading(body[0]);
    const topics = [...(continues && lastSub && !subs.includes(lastSub) ? [lastSub] : []), ...subs].slice(0, 3);
    if (subs.length) lastSub = subs[subs.length - 1];
    const heading = [chapter, topics.join(' · ')].filter(Boolean).join(' — ').slice(0, 160) || headingFromText(body.join('\n'));
    sections.push({ heading, pageStart: p.page, pageEnd: p.page, bodies: [body.join('\n')], hasContent: true });
  }
  return sections;
}

export function groupPagesIntoSections(pages) {
  const runningHeaders = detectRunningHeaders(pages);
  if (runningHeaders) return manualSections(pages, runningHeaders);

  const sections = [];
  let cur = null;

  const flush = () => {
    if (cur && cur.bodies.length) sections.push(cur);
    cur = null;
  };

  for (const p of pages) {
    if (countLetters(p.text) < MIN_PAGE_LETTERS) continue;
    const isHeadingPage = p.text.length <= HEADING_PAGE_MAX_CHARS;

    if (isHeadingPage) {
      // Two heading pages in a row: the earlier one (e.g. a contents page) becomes its own section.
      flush();
      cur = { heading: headingFromText(p.text), pageStart: p.page, pageEnd: p.page, bodies: [p.text], hasContent: false };
      continue;
    }

    const curLen = cur ? cur.bodies.reduce((s, b) => s + b.length, 0) : 0;
    if (cur && (!cur.hasContent || curLen + p.text.length <= CHUNK_TARGET_CHARS)) {
      cur.bodies.push(p.text);
      cur.pageEnd = p.page;
      cur.hasContent = true;
    } else {
      flush();
      cur = { heading: headingFromText(p.text), pageStart: p.page, pageEnd: p.page, bodies: [p.text], hasContent: true };
    }
  }
  flush();
  return sections;
}

function pageLabel(start, end) {
  if (start == null) return '';
  return start === end ? `p. ${start}` : `pp. ${start}-${end}`;
}

export function buildBakingKnowledgeChunks(doc) {
  const id = String(doc._id);
  const sections = groupPagesIntoSections(splitIntoPages(doc.content));
  const chunks = [];

  sections.forEach((sec, sIdx) => {
    const body = sec.bodies.join('\n\n');
    const parts = body.length > CHUNK_MAX_CHARS ? splitLongBody(body) : [body];
    const heading = sec.heading || doc.title;
    const pages = pageLabel(sec.pageStart, sec.pageEnd);

    parts.forEach((part, pIdx) => {
      const partLabel = parts.length > 1 ? ` (part ${pIdx + 1}/${parts.length})` : '';
      // The header line puts the section name first, so it falls inside the embedding model's token window.
      const header = `${heading}${partLabel} | ${doc.title}${pages ? `, ${pages}` : ''}`;
      const text = `${header}\n${part}`;
      chunks.push({
        chunk_id: `${id}:${id}:knowledge:${sIdx}:${pIdx}`,
        entity_type: 'baking_knowledge',
        entity_id: doc._id,
        version_id: doc._id,
        source_id: doc.source_id || null,
        title: `${doc.title}: ${heading}`,
        section: pages || doc.source_page_or_section || doc.content_type,
        page: sec.pageStart ?? undefined,
        content_type: doc.content_type,
        category: doc.content_type,
        language: doc.language,
        visibility: 'public',
        text,
        normalized_text: normalizeForEmbedding(text),
        content_hash: sha256(text),
        metadata: {
          tags: doc.tags || [],
          heading,
          section_index: sIdx,
          part_index: pIdx,
          part_count: parts.length,
          page_start: sec.pageStart,
          page_end: sec.pageEnd,
        },
      });
    });
  });

  return chunks;
}
