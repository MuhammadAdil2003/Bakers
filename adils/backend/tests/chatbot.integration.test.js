import { jest } from '@jest/globals';
import mongoose from 'mongoose';
import {
  createRecipeDraft,
  submitRecipeForReview,
  approveRecipeVersion,
  publishRecipeVersion,
  updateRecipeDraft,
  archiveRecipe,
  rollbackRecipe,
} from '../src/modules/knowledge/knowledge.service.js';
import { KnowledgeChunk } from '../src/modules/knowledge/knowledge.model.js';
import { handleChatMessage, getConversationMessages } from '../src/modules/chatbot/chatbot.service.js';
import { processIngestionJob } from '../src/workers/knowledge-ingestion.worker.js';
import { KbJob } from '../src/modules/knowledge/knowledge.model.js';

const MONGODB_URI = process.env.MONGODB_URI;
const describeIfDb = MONGODB_URI ? describe : describe.skip;

describeIfDb('RAG Chatbot & Knowledge Lifecycle Integration Tests', () => {
  const adminId = new mongoose.Types.ObjectId();
  const userA = new mongoose.Types.ObjectId();
  const userB = new mongoose.Types.ObjectId();

  beforeAll(async () => {
    await mongoose.connect(MONGODB_URI, { serverSelectionTimeoutMS: 5000 });
  });

  afterAll(async () => {
    await mongoose.disconnect();
  });

  test('Full Admin Lifecycle: draft -> submit -> approve -> publish -> edit -> fail -> rollback -> archive', async () => {
    // 1. Create draft
    const { recipe, version: v1 } = await createRecipeDraft(
      {
        title: 'Classic Chocolate Sponge Cake',
        category_id: 'cakes',
        language: 'en',
        yield: { value: 8, unit: 'servings' },
        oven: { temperature: 180, unit: 'C' },
        ingredients: [{ position: 1, name: 'Flour', quantity: 200, unit: 'g' }],
        steps: [{ position: 1, instruction: 'Bake at 180C for 30 minutes.' }],
      },
      adminId,
      'req-1'
    );

    // 2. Draft is NOT retrievable
    const draftChunks = await KnowledgeChunk.find({ entity_id: recipe._id, status: 'PUBLISHED' });
    expect(draftChunks.length).toBe(0);

    // 3. Submit & Approve
    await submitRecipeForReview(recipe._id, adminId, 'req-2');
    await approveRecipeVersion(recipe._id, adminId, 'req-3');

    // 4. Publish & Index
    const pub1 = await publishRecipeVersion(recipe._id, adminId, 'req-4');
    expect(pub1.version.status).toBe('PUBLISHED');

    // 5. Edit -> creates v2 draft while v1 stays PUBLISHED
    const { version: v2 } = await updateRecipeDraft(
      recipe._id,
      {
        title: 'Classic Chocolate Sponge Cake v2',
        category_id: 'cakes',
        language: 'en',
        yield: { value: 10, unit: 'servings' },
        ingredients: [{ position: 1, name: 'Flour', quantity: 250, unit: 'g' }],
        steps: [{ position: 1, instruction: 'Bake at 180C for 35 minutes.' }],
      },
      adminId,
      'req-5'
    );
    expect(v2.version_number).toBe(2);

    // 6. Simulate indexing failure on v2 -> v1 remains active
    await submitRecipeForReview(recipe._id, adminId, 'req-6');
    const { job: job2 } = await approveRecipeVersion(recipe._id, adminId, 'req-7');
    const failRes = await processIngestionJob(job2, { simulateFailure: true });
    expect(failRes.ok).toBe(false);

    // 7. Rollback to v1
    const rb = await rollbackRecipe(recipe._id, v1._id, 'v2 failed', adminId, 'req-8');
    expect(rb.recipe.active_version_id.toString()).toBe(v1._id.toString());

    // 8. Archive -> immediately revokes PUBLISHED chunks
    await archiveRecipe(recipe._id, adminId, 'req-9');
    const afterArchive = await KnowledgeChunk.find({ entity_id: recipe._id, status: 'PUBLISHED' });
    expect(afterArchive.length).toBe(0);
  });

  test('Cross-user conversation isolation', async () => {
    const resA = await handleChatMessage({
      userId: userA,
      message: 'Assalam o Alaikum',
      requestId: 'req-iso-1',
    });
    await expect(getConversationMessages(resA.conversation_id, userB)).rejects.toThrow('Conversation not found');
  });
});
