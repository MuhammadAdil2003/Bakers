import express from 'express';
import { protect } from '../../middlewares/auth.middleware.js';
import * as ctrl from './chatbot.controller.js';

const router = express.Router();

router.use(protect);

router.post('/chat', ctrl.postChat);
router.post('/conversations', ctrl.createConversation);
router.get('/conversations/:id/messages', ctrl.getConversationMessages);
router.post('/feedback', ctrl.postFeedback);

export default router;
