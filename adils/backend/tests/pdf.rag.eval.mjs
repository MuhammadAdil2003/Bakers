/**
 * PDF RAG evaluation: indexes the real recipe book into an isolated test DB + LanceDB,
 * then asks real questions through the full chatbot pipeline (policy -> hybrid retrieval
 * -> Qwen3 via llama-server -> validation) and checks the retrieved section and the answer.
 *
 * Usage (llama-server must be running):
 *   LLM_PROVIDER=llama_cpp LLAMA_SERVER_URL=http://127.0.0.1:8088 node tests/pdf.rag.eval.mjs
 */
import fs from 'fs';
import path from 'path';
import mongoose from 'mongoose';
import { fileURLToPath } from 'url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const EVAL_LANCE_DIR = path.resolve(__dirname, '../data/lancedb_pdf_eval');
process.env.LANCEDB_PATH = EVAL_LANCE_DIR;
const MONGODB_URI = process.env.EVAL_MONGODB_URI || 'mongodb://127.0.0.1:27017/bakery_rag_pdf_eval';
const PDF_PATH = path.resolve(__dirname, '../src/docs/Bakers-Choice-Recipe-Book.pdf');
const BOOK_TITLE = 'Bakers Choice Recipe Book';

const { ingestPdfKnowledge } = await import('../src/modules/knowledge/knowledge.pdf.js');
const { KnowledgeChunk } = await import('../src/modules/knowledge/knowledge.model.js');
const { handleChatMessage } = await import('../src/modules/chatbot/chatbot.service.js');
const { FIXED_ABSTENTION_MESSAGE } = await import('../src/modules/chatbot/chatbot.messages.js');
const { ChatTrace } = await import('../src/modules/chatbot/chatbot.model.js');

// Each case: the section that must be retrieved first, and facts from that recipe the answer must contain.
const CASES = [
  { q: 'Give me the red velvet cake recipe', section: 'Red Velvet With Cream Cheese Frosting', facts: [/350|175/, /buttermilk/i] },
  // Ingredients printed in a second PDF column (cocoa, food coloring) must not be dropped.
  { q: 'Recipe of making red velvet cake', section: 'Red Velvet With Cream Cheese Frosting', facts: [/350|175/, /cocoa/i, /food colou?ring/i] },
  { q: 'How do I make lemon cake?', section: 'Lemon Cake', facts: [/350/, /lemon/i] },
  { q: 'What temperature do I bake chocolate chip cookies at?', section: 'Chocolate Chip Cookies', facts: [/375/] },
  { q: 'Banana cake ingredients', section: 'Banana Cake', facts: [/140\s?g/i] },
  { q: 'How to make royal icing with eggs', section: 'Royal Icing', facts: [/egg white/i, /lemon juice/i] },
  { q: 'How long to bake zebra marble cake?', section: 'Zebra Marble Cake', facts: [/40/] },
  { q: 'red velvet sandwich cookies', section: 'Red Velvet Sandwich Cookies', facts: [/375/] },
  { q: 'Give me a croissant recipe', abstain: true },
];

function topSection(res) {
  return res.citations?.[0]?.title || '';
}

async function main() {
  if (fs.existsSync(EVAL_LANCE_DIR)) fs.rmSync(EVAL_LANCE_DIR, { recursive: true, force: true });
  await mongoose.connect(MONGODB_URI);
  await mongoose.connection.dropDatabase();
  await KnowledgeChunk.createIndexes();

  const adminId = new mongoose.Types.ObjectId();
  const t0 = Date.now();
  const ingest = await ingestPdfKnowledge({
    buffer: fs.readFileSync(PDF_PATH),
    title: BOOK_TITLE,
    language: 'en',
    userId: adminId,
  });
  if (!ingest.workerResult.ok) throw new Error(`Indexing failed: ${ingest.workerResult.error}`);
  console.log(
    `INDEXED: ${ingest.stats.pages} pages, ${ingest.stats.characters} chars -> ${ingest.workerResult.chunks} chunks in ${Date.now() - t0}ms`
  );

  // Re-uploading the same book must update it in place, not duplicate it.
  const again = await ingestPdfKnowledge({ buffer: fs.readFileSync(PDF_PATH), title: BOOK_TITLE, userId: adminId });
  const published = await KnowledgeChunk.countDocuments({ status: 'PUBLISHED' });
  const reindexOk = String(again.article._id) === String(ingest.article._id) && published === ingest.workerResult.chunks;
  console.log(`${reindexOk ? 'PASS' : 'FAIL'}: re-index is idempotent (${published} published chunks, same document)`);

  let passed = reindexOk ? 1 : 0;
  let total = 1;
  const userId = new mongoose.Types.ObjectId();

  for (const c of CASES) {
    total++;
    const t = Date.now();
    let res;
    try {
      res = await handleChatMessage({ userId, message: c.q, requestId: `eval-${total}` });
    } catch (err) {
      console.log(`FAIL: "${c.q}" -> error ${err.message}`);
      continue;
    }
    const ms = Date.now() - t;
    const answer = res.answer || '';
    let ok;
    let detail;
    if (c.abstain) {
      ok = answer.startsWith(FIXED_ABSTENTION_MESSAGE);
      detail = 'abstained';
    } else {
      const sectionOk = topSection(res).includes(c.section);
      const missing = c.facts.filter((f) => !f.test(answer));
      ok = sectionOk && missing.length === 0;
      detail = `top source "${topSection(res)}"${missing.length ? `, missing ${missing.join(', ')}` : ''}`;
    }
    if (ok) passed++;
    const trace = await ChatTrace.findOne({ request_id: `eval-${total}` }).lean();
    console.log(`${ok ? 'PASS' : 'FAIL'}: "${c.q}" -> ${detail} [${trace?.model || trace?.outcome || 'n/a'}] (${ms}ms)`);
    if (!ok || process.env.EVAL_VERBOSE) console.log(`      answer: ${answer.replace(/\s+/g, ' ').slice(0, 400)}`);
  }

  // Follow-up uses the remembered recipe from the previous answer in the same conversation.
  total++;
  const first = await handleChatMessage({ userId, message: 'Give me the banana cake recipe', requestId: 'eval-fu-1' });
  const follow = await handleChatMessage({
    userId,
    conversationId: first.conversation_id,
    message: 'How long do I bake it?',
    requestId: 'eval-fu-2',
  });
  const fuOk = topSection(follow).includes('Banana Cake') && /30/.test(follow.answer);
  if (fuOk) passed++;
  console.log(`${fuOk ? 'PASS' : 'FAIL'}: follow-up "How long do I bake it?" after banana cake -> top source "${topSection(follow)}"`);
  if (!fuOk) console.log(`      answer: ${follow.answer.replace(/\s+/g, ' ').slice(0, 400)}`);

  await mongoose.connection.dropDatabase();
  await mongoose.disconnect();
  if (fs.existsSync(EVAL_LANCE_DIR)) fs.rmSync(EVAL_LANCE_DIR, { recursive: true, force: true });

  console.log(`\nPDF RAG EVAL: ${passed}/${total} passed`);
  process.exit(passed === total ? 0 : 1);
}

main().catch((err) => {
  console.error('EVAL ERROR:', err);
  process.exit(1);
});
