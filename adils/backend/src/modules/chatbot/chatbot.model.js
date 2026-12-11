import mongoose from 'mongoose';

const { Schema } = mongoose;

const conversationSchema = new Schema(
  {
    user_id: { type: Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    title: { type: String, trim: true, default: 'Baking Chat' },
    active_baking_context: {
      item: { type: String },
      flavour: { type: String },
      occasion: { type: String },
      yield_or_size: { type: String },
      dietary_preference: { type: String },
      last_recipe_id: { type: Schema.Types.ObjectId, ref: 'Recipe' },
      last_version_id: { type: Schema.Types.ObjectId, ref: 'RecipeVersion' },
      language: { type: String, enum: ['en', 'ur', 'roman_ur'], default: 'en' },
    },
    status: { type: String, enum: ['ACTIVE', 'ARCHIVED', 'DELETED'], default: 'ACTIVE' },
    expires_at: { type: Date },
  },
  { timestamps: true, collection: 'conversations' }
);

const chatMessageSchema = new Schema(
  {
    conversation_id: { type: Schema.Types.ObjectId, ref: 'Conversation', required: true, index: true },
    user_id: { type: Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    role: { type: String, enum: ['user', 'assistant'], required: true },
    text: { type: String, required: true },
    language: { type: String, enum: ['en', 'ur', 'roman_ur'], required: true },
    intent: { type: String },
    policy_rule: { type: String },
    status: { type: String, enum: ['answered', 'needs_clarification', 'abstained', 'rejected', 'medical_refusal'] },
    citations: [
      {
        source_id: { type: String },
        version_id: { type: String },
        title: { type: String },
        section: { type: String },
      },
    ],
    tutorial_links: [
      {
        tutorial_id: { type: String },
        title: { type: String },
        url: { type: String },
      },
    ],
    request_id: { type: String },
  },
  { timestamps: true, collection: 'conversation_messages' }
);

const chatTraceSchema = new Schema(
  {
    request_id: { type: String, required: true, index: true },
    user_id: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    conversation_id: { type: Schema.Types.ObjectId, ref: 'Conversation' },
    model: { type: String },
    prompt_version: { type: String, default: 'v2.0' },
    retrieved_chunk_ids: [{ type: String }],
    scores: [{ type: Number }],
    outcome: { type: String },
    latency_ms: { type: Number },
    token_usage: {
      prompt_tokens: { type: Number, default: 0 },
      completion_tokens: { type: Number, default: 0 },
      total_tokens: { type: Number, default: 0 },
    },
    estimated_cost_usd: { type: Number, default: 0 },
  },
  { timestamps: true, collection: 'chat_traces' }
);

const chatFeedbackSchema = new Schema(
  {
    user_id: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    conversation_id: { type: Schema.Types.ObjectId, ref: 'Conversation', required: true },
    message_id: { type: Schema.Types.ObjectId, ref: 'ChatMessage', required: true },
    rating: { type: String, enum: ['up', 'down'], required: true },
    reason_code: { type: String, trim: true },
    comment: { type: String, trim: true, maxLength: 1000 },
  },
  { timestamps: true, collection: 'chatbot_feedback' }
);

const policyEventSchema = new Schema(
  {
    request_id: { type: String, required: true },
    user_id: { type: Schema.Types.ObjectId, ref: 'User' },
    rule_id: { type: String, required: true },
    outcome: { type: String, required: true },
  },
  { timestamps: true, collection: 'policy_events' }
);

export const Conversation = mongoose.model('Conversation', conversationSchema);
export const ChatMessage = mongoose.model('ChatMessage', chatMessageSchema);
export const ChatTrace = mongoose.model('ChatTrace', chatTraceSchema);
export const ChatFeedback = mongoose.model('ChatFeedback', chatFeedbackSchema);
export const PolicyEvent = mongoose.model('PolicyEvent', policyEventSchema);
