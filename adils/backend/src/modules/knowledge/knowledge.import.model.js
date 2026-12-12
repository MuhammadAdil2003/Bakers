import mongoose from 'mongoose';

const { Schema } = mongoose;

const recordResultSchema = new Schema(
  {
    index: { type: Number, required: true },
    type: { type: String, enum: ['recipe', 'article', 'tutorial'], required: true },
    external_id: { type: String },
    title: { type: String },
    status: {
      type: String,
      enum: ['valid', 'invalid', 'duplicate_in_package', 'duplicate_existing', 'created', 'skipped', 'failed'],
      required: true,
    },
    issues: [{ path: { type: String }, message: { type: String }, _id: false }],
    existing_id: { type: String },
    created_id: { type: String },
    note: { type: String },
    // PDF extraction only
    pages: { type: String },
    confidence: { type: Number },
    warnings: [{ type: String }],
  },
  { _id: false }
);

/** One bulk JSON knowledge import: its validated package, per-record report, and outcome. */
const kbImportBatchSchema = new Schema(
  {
    status: { type: String, enum: ['VALIDATED', 'REJECTED', 'COMMITTING', 'COMMITTED', 'PARTIAL'], required: true },
    package_checksum: { type: String, required: true, index: true },
    package_version: { type: String },
    source: { type: Schema.Types.Mixed, default: {} },
    kind: { type: String, enum: ['json', 'pdf'], default: 'json' },
    file_name: { type: String },
    on_duplicate: { type: String, enum: ['skip', 'new_version'], default: 'skip' },
    counts: {
      total: { type: Number, default: 0 },
      valid: { type: Number, default: 0 },
      invalid: { type: Number, default: 0 },
      duplicate_in_package: { type: Number, default: 0 },
      duplicate_existing: { type: Number, default: 0 },
      created: { type: Number, default: 0 },
      skipped: { type: Number, default: 0 },
      failed: { type: Number, default: 0 },
    },
    package_errors: [{ path: { type: String }, message: { type: String }, _id: false }],
    warnings: [{ type: String }],
    results: [recordResultSchema],
    // The validated package is kept so that commit creates exactly what was reviewed in the dry run.
    package: { type: Schema.Types.Mixed, select: false },
    knowledge_source_id: { type: Schema.Types.ObjectId, ref: 'KnowledgeSource' },
    created_by: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    committed_by: { type: Schema.Types.ObjectId, ref: 'User' },
    committed_at: { type: Date },
  },
  { timestamps: true, collection: 'kb_import_batches' }
);

export const KbImportBatch = mongoose.model('KbImportBatch', kbImportBatchSchema);
