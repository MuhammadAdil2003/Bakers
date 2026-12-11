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

router.get('/jobs', ctrl.listJobs);
router.get('/jobs/:jobId', ctrl.getJobStatus);
router.get('/audit', ctrl.listAuditLogs);

export default router;
