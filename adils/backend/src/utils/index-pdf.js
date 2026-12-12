/**
 * Index (or re-index) a PDF into the knowledge base: MongoDB chunks + LanceDB vectors.
 * Re-running with the same title updates the existing document instead of duplicating it.
 *
 *   npm run index:pdf                                  # the bundled recipe book
 *   npm run index:pdf -- path/to/book.pdf "Book Title"
 */
import fs from 'fs';
import path from 'path';
import mongoose from 'mongoose';
import { fileURLToPath } from 'url';
import { config } from '../config/env.js';
import { User } from '../modules/users/user.model.js';
import { ingestPdfKnowledge } from '../modules/knowledge/knowledge.pdf.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const pdfPath = path.resolve(process.argv[2] || path.join(__dirname, '../docs/Bakers-Choice-Recipe-Book.pdf'));
const title = process.argv[3] || (process.argv[2] ? path.basename(pdfPath, '.pdf') : 'Bakers Choice Recipe Book');

async function main() {
  if (!fs.existsSync(pdfPath)) throw new Error(`PDF not found: ${pdfPath}`);
  await mongoose.connect(config.mongodbUri);
  const admin = await User.findOne({ role: 'admin' }).select('_id email');
  if (!admin) throw new Error('No admin user found; seed one first (npm run seed:admin)');

  const t0 = Date.now();
  const { workerResult, stats, article } = await ingestPdfKnowledge({
    buffer: fs.readFileSync(pdfPath),
    title,
    userId: admin._id,
  });
  if (!workerResult.ok) throw new Error(`Indexing failed: ${workerResult.error}`);
  console.log(
    `Indexed "${title}" (${article._id}): ${stats.pages} pages, ${stats.characters} characters -> ${workerResult.chunks} chunks in ${Date.now() - t0}ms`
  );
  await mongoose.disconnect();
}

main().catch(async (err) => {
  console.error(err.message);
  await mongoose.disconnect();
  process.exit(1);
});
