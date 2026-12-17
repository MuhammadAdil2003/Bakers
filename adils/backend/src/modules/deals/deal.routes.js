import express from 'express';
import { getPublicDeals } from './deal.controller.js';

const router = express.Router();

router.get('/', getPublicDeals);

export default router;
