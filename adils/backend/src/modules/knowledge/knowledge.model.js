import mongoose from 'mongoose';

const { Schema } = mongoose;

export const KB_STATES = [
  'DRAFT',
  'PENDING_REVIEW',
  'REJECTED',
  'APPROVED',
  'INDEXING',
  'PUBLISHED',
  'INDEX_FAILED',
  'ARCHIVED',
  'DELETED',
];

export const SUPPORTED_LANGUAGES = ['en', 'ur', 'roman_ur'];

const knowledgeSourceSchema = new Schema(
  {
    type: {
      type: String,
      enum: ['recipe', 'tutorial', 'troubleshooting', 'baking_reference', 'substitution', 'pdf', 'docx', 'html', 'json_import'],
      required: true,
    },
    title: { type: String, required: true, trim: true },
    storage_uri: { type: String, trim: true },
    source_format: { type: String, enum: ['structured', 'pdf', 'docx', 'html', 'text', 'json'], default: 'structured' },
    checksum: { type: String, trim: true },
    owner_uid: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    visibility: { type: String, enum: ['public', 'authenticated', 'admin'], default: 'public' },
    status: { type: String, enum: KB_STATES, default: 'DRAFT' },
    approved_by: { type: Schema.Types.ObjectId, ref: 'User' },
    approved_at: { type: Date },
  },
  { timestamps: true, collection: 'kb_sources' }
);

const ingredientSchema = new Schema(
  {
    position: { type: Number, required: true },
    name: { type: String, required: true, trim: true },
    canonical_ingredient_id: { type: String, trim: true },
    // quantity/unit may be omitted only when raw_text keeps the source line verbatim
    // (e.g. "handful dried chips, for decoration" from a PDF).
    quantity: { type: Number, min: 0, required: function requireQuantity() { return !this.raw_text; } },
    unit: { type: String, trim: true, required: function requireUnit() { return !this.raw_text; } },
    raw_text: { type: String, trim: true },
    preparation_note: { type: String, trim: true },
    optional: { type: Boolean, default: false },
    group_name: { type: String, trim: true },
    substitution_reference_ids: [{ type: String }],
  },
  { _id: false }
);

const stepSchema = new Schema(
  {
    position: { type: Number, required: true },
    instruction: { type: String, required: true, trim: true },
    duration_minutes: { type: Number, min: 0 },
    temperature: { type: Number },
    temperature_unit: { type: String, enum: ['C', 'F'] },
    equipment: { type: String, trim: true },
    visual_asset_path: { type: String, trim: true },
    safety_note: { type: String, trim: true },
  },
  { _id: false }
);

const recipeSchema = new Schema(
  {
    title: { type: String, required: true, trim: true },
    slug: { type: String, required: true, unique: true, trim: true, lowercase: true },
    category_id: { type: String, required: true, trim: true },
    language: { type: String, enum: SUPPORTED_LANGUAGES, default: 'en' },
    alternate_names: [{ type: String, trim: true }],
    status: { type: String, enum: KB_STATES, default: 'DRAFT' },
    active_version_id: { type: Schema.Types.ObjectId, ref: 'RecipeVersion', default: null },
    latest_version_number: { type: Number, default: 1 },
    created_by: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    updated_by: { type: Schema.Types.ObjectId, ref: 'User' },
  },
  { timestamps: true, collection: 'recipes' }
);

const recipeVersionSchema = new Schema(
  {
    recipe_id: { type: Schema.Types.ObjectId, ref: 'Recipe', required: true, index: true },
    version_number: { type: Number, required: true },
    schema_version: { type: String, default: '2.0' },
    title: { type: String, required: true, trim: true },
    description: { type: String, trim: true },
    category_id: { type: String, required: true, trim: true },
    language: { type: String, enum: SUPPORTED_LANGUAGES, default: 'en' },
    alternate_names: [{ type: String, trim: true }],
    yield: {
      value: { type: Number, required: true, min: 0.01 },
      unit: { type: String, required: true, trim: true },
    },
    timing: {
      prep_minutes: { type: Number, min: 0 },
      cook_minutes: { type: Number, min: 0 },
      total_minutes: { type: Number, min: 0 },
    },
    oven: {
      temperature: { type: Number },
      unit: { type: String, enum: ['C', 'F'] },
    },
    pan: {
      shape: { type: String, trim: true },
      size: { type: String, trim: true },
    },
    dietary_tags: [{ type: String, trim: true }],
    difficulty: { type: String, enum: ['beginner', 'intermediate', 'advanced'], default: 'beginner' },
    ingredients: { type: [ingredientSchema], required: true },
    steps: { type: [stepSchema], required: true },
    tutorial_ids: [{ type: Schema.Types.ObjectId, ref: 'TutorialLink' }],
    source_id: { type: Schema.Types.ObjectId, ref: 'KnowledgeSource' },
    notes: { type: String, trim: true },
    provenance: { type: String, trim: true },
    // Set for drafts produced by PDF extraction: { method, confidence, warnings[], page_start, page_end, file_sha256 }.
    extraction: { type: Schema.Types.Mixed },
    status: { type: String, enum: KB_STATES, default: 'DRAFT', index: true },
    rejection_reason: { type: String, trim: true },
    checksum: { type: String, required: true },
    created_by: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    approved_by: { type: Schema.Types.ObjectId, ref: 'User' },
    approved_at: { type: Date },
    published_at: { type: Date },
  },
  { timestamps: true, collection: 'recipe_versions' }
);

recipeVersionSchema.index({ recipe_id: 1, version_number: 1 }, { unique: true });

const tutorialLinkSchema = new Schema(
  {
    title: { type: String, required: true, trim: true },
    description: { type: String, trim: true },
    language: { type: String, enum: SUPPORTED_LANGUAGES, default: 'en' },
    category: { type: String, trim: true },
    exact_url: { type: String, required: true, trim: true },
    provider: { type: String, trim: true },
    duration: { type: String, trim: true },
    steps: [{ type: String }],
    source_id: { type: Schema.Types.ObjectId, ref: 'KnowledgeSource' },
    status: { type: String, enum: KB_STATES, default: 'DRAFT' },
    access_level: { type: String, enum: ['public', 'authenticated', 'enrolled'], default: 'public' },
    last_verified_at: { type: Date },
    version_number: { type: Number, default: 1 },
  },
  { timestamps: true, collection: 'tutorial_links' }
);

const bakingKnowledgeSchema = new Schema(
  {
    title: { type: String, required: true, trim: true },
    content: { type: String, required: true },
    content_type: {
      type: String,
      enum: ['technique', 'troubleshooting', 'storage', 'equipment', 'baking_science', 'substitution', 'beginner_guide'],
      required: true,
    },
    language: { type: String, enum: SUPPORTED_LANGUAGES, default: 'en' },
    tags: [{ type: String, trim: true }],
    source_id: { type: Schema.Types.ObjectId, ref: 'KnowledgeSource' },
    source_page_or_section: { type: String, trim: true },
    // Set for drafts produced by PDF extraction: { method, confidence, warnings[], page_start, page_end, file_sha256 }.
    extraction: { type: Schema.Types.Mixed },
    status: { type: String, enum: KB_STATES, default: 'DRAFT' },
    version_number: { type: Number, default: 1 },
    checksum: { type: String },
    created_by: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    approved_by: { type: Schema.Types.ObjectId, ref: 'User' },
    approved_at: { type: Date },
    published_at: { type: Date },
  },
  { timestamps: true, collection: 'baking_knowledge' }
);

const knowledgeChunkSchema = new Schema(
  {
    chunk_id: { type: String, required: true, unique: true },
    entity_type: { type: String, enum: ['recipe', 'tutorial', 'baking_knowledge'], required: true },
    entity_id: { type: Schema.Types.ObjectId, required: true, index: true },
    version_id: { type: Schema.Types.ObjectId, required: true, index: true },
    source_id: { type: Schema.Types.ObjectId, ref: 'KnowledgeSource' },
    title: { type: String, required: true },
    section: { type: String, required: true },
    page: { type: Number },
    content_type: { type: String, required: true },
    category: { type: String },
    language: { type: String, enum: SUPPORTED_LANGUAGES, required: true },
    visibility: { type: String, enum: ['public', 'authenticated', 'enrolled', 'admin'], default: 'public' },
    status: { type: String, enum: ['STAGING', 'PUBLISHED', 'RETIRED'], default: 'STAGING', index: true },
    text: { type: String, required: true },
    normalized_text: { type: String, required: true },
    embedding: { type: [Number], required: true },
    embedding_model: { type: String, required: true },
    content_hash: { type: String, required: true },
    metadata: { type: Schema.Types.Mixed, default: {} },
  },
  { timestamps: true, collection: 'knowledge_chunks' }
);

knowledgeChunkSchema.index({ title: 'text', normalized_text: 'text', category: 'text' });
knowledgeChunkSchema.index({ status: 1, language: 1, entity_type: 1, entity_id: 1 });

const kbJobSchema = new Schema(
  {
    entity_type: { type: String, enum: ['recipe', 'tutorial', 'baking_knowledge'], required: true },
    entity_id: { type: Schema.Types.ObjectId, required: true },
    version_id: { type: Schema.Types.ObjectId, required: true },
    operation: { type: String, enum: ['INDEX', 'REINDEX', 'DELETE_CHUNKS'], required: true },
    status: { type: String, enum: ['PENDING', 'RUNNING', 'COMPLETED', 'FAILED', 'DEAD_LETTER'], default: 'PENDING', index: true },
    attempts: { type: Number, default: 0 },
    max_attempts: { type: Number, default: 3 },
    idempotency_key: { type: String, required: true, unique: true },
    locked_until: { type: Date, default: null },
    error_code: { type: String },
    error_message: { type: String },
    started_at: { type: Date },
    completed_at: { type: Date },
  },
  { timestamps: true, collection: 'kb_jobs' }
);

const kbOutboxSchema = new Schema(
  {
    event_type: { type: String, required: true },
    entity_type: { type: String, required: true },
    entity_id: { type: Schema.Types.ObjectId, required: true },
    version_id: { type: Schema.Types.ObjectId, required: true },
    status: { type: String, enum: ['PENDING', 'PROCESSED', 'FAILED'], default: 'PENDING', index: true },
    processed_at: { type: Date },
  },
  { timestamps: true, collection: 'kb_outbox' }
);

const kbAuditLogSchema = new Schema(
  {
    actor_uid: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    action: { type: String, required: true },
    entity_type: { type: String, required: true },
    entity_id: { type: Schema.Types.ObjectId, required: true },
    version_id: { type: Schema.Types.ObjectId },
    before_hash: { type: String },
    after_hash: { type: String },
    reason: { type: String },
    request_id: { type: String },
  },
  { timestamps: { createdAt: 'timestamp', updatedAt: false }, collection: 'kb_audit_logs' }
);

export const KnowledgeSource = mongoose.model('KnowledgeSource', knowledgeSourceSchema);
export const Recipe = mongoose.model('Recipe', recipeSchema);
export const RecipeVersion = mongoose.model('RecipeVersion', recipeVersionSchema);
export const TutorialLink = mongoose.model('TutorialLink', tutorialLinkSchema);
export const BakingKnowledge = mongoose.model('BakingKnowledge', bakingKnowledgeSchema);
export const KnowledgeChunk = mongoose.model('KnowledgeChunk', knowledgeChunkSchema);
export const KbJob = mongoose.model('KbJob', kbJobSchema);
export const KbOutbox = mongoose.model('KbOutbox', kbOutboxSchema);
export const KbAuditLog = mongoose.model('KbAuditLog', kbAuditLogSchema);
