import express from 'express';
import multer from 'multer';
import { protect } from '../../middlewares/auth.middleware.js';
import { authorize } from '../../middlewares/role.middleware.js';
import * as ctrl from './knowledge.controller.js';

const uploadPdf = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 20 * 1024 * 1024 },
  fileFilter: (_req, file, cb) => {
    if (file.mimetype === 'application/pdf' || file.originalname.toLowerCase().endsWith('.pdf')) {
      cb(null, true);
    } else {
      cb(new Error('Only PDF files are allowed'));
    }
  },
});

const uploadJson = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 10 * 1024 * 1024 },
  fileFilter: (_req, file, cb) => {
    if (file.mimetype === 'application/json' || file.originalname.toLowerCase().endsWith('.json')) {
      cb(null, true);
    } else {
      cb(new Error('Only .json files are allowed'));
    }
  },
});

// multipart only when the request is multipart; a plain JSON body is read by express.json().
const optionalJsonFile = (req, res, next) => (req.is('multipart/form-data') ? uploadJson.single('file')(req, res, next) : next());

const router = express.Router();

router.use(protect, authorize('admin'));

router.post('/recipes', ctrl.createRecipe);
router.get('/recipes', ctrl.listRecipes);
router.get('/recipes/:id', ctrl.getRecipe);
router.put('/recipes/:id/draft', ctrl.updateRecipeDraft);
router.post('/recipes/:id/submit', ctrl.submitRecipe);
router.post('/recipes/:id/approve', ctrl.approveRecipe);
router.post('/recipes/:id/reject', ctrl.rejectRecipe);
router.post('/recipes/:id/publish', ctrl.publishRecipe);
router.post('/recipes/:id/archive', ctrl.archiveRecipe);
router.post('/recipes/:id/rollback', ctrl.rollbackRecipe);

router.post('/tutorials', ctrl.createAndPublishTutorial);
router.post('/articles', ctrl.createAndPublishKnowledge);
router.post('/upload-pdf', uploadPdf.single('file'), ctrl.uploadPdfKnowledge);

// Bulk JSON import: dry run by default; commit creates DRAFTs only.
router.post('/imports', optionalJsonFile, ctrl.createImport);
router.get('/imports', ctrl.listImports);
router.get('/imports/:id', ctrl.getImport);
router.get('/imports/:id/errors', ctrl.getImportErrors);
router.post('/imports/:id/commit', ctrl.commitImport);

// Review queue for articles and tutorials (recipes use the /recipes routes above).
router.post('/review/bulk', ctrl.bulkReview);
for (const kind of ['articles', 'tutorials']) {
  const setKind = (req, _res, next) => {
    req.reviewKind = kind;
    next();
  };
  router.get(`/${kind}`, setKind, ctrl.listReviewContent);
  router.get(`/${kind}/:id`, setKind, ctrl.getReviewContent);
  router.put(`/${kind}/:id`, setKind, ctrl.updateReviewDraft);
  router.post(`/${kind}/:id/:action`, setKind, ctrl.reviewAction);
}

router.get('/jobs', ctrl.listJobs);
router.get('/jobs/:jobId', ctrl.getJobStatus);
router.get('/audit', ctrl.listAuditLogs);

export default router;
