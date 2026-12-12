import fs from 'fs';
import path from 'path';

// The chatbot's live data access must stay read-only and limited to predefined queries.
// Sources are chosen by embedding similarity; no file here builds a query from the message text.
const FILES = [
  'src/modules/chatbot/chatbot.evidence.js',
  ...fs.readdirSync('src/modules/chatbot/sources').map((f) => path.join('src/modules/chatbot/sources', f)),
];

const WRITE_CALL_RE =
  /\.(create|save|insertMany|insertOne|updateOne|updateMany|update|findOneAndUpdate|findByIdAndUpdate|findOneAndDelete|findByIdAndDelete|findOneAndReplace|replaceOne|deleteOne|deleteMany|remove|bulkWrite|drop|dropDatabase|aggregate)\s*\(/;

describe('Chatbot data sources are read-only', () => {
  test.each(FILES)('%s performs no writes and no raw aggregation', (file) => {
    const code = fs.readFileSync(file, 'utf8');
    expect(code).not.toMatch(WRITE_CALL_RE);
    expect(code).not.toMatch(/\$where|eval\(|new Function/);
  });
});
