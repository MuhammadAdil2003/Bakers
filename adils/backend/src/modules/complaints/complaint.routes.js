import express from 'express';
import { protect } from '../../middlewares/auth.middleware.js';
import { getMyComplaints, submitComplaint } from './complaint.controller.js';

const router = express.Router();

router.use(protect);
router.post('/', submitComplaint);
router.get('/my', getMyComplaints);

export default router;
