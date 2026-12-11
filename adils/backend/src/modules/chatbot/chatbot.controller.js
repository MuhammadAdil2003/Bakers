import Joi from 'joi';
import { asyncHandler } from '../../utils/asyncHandler.js';
import { ApiResponse } from '../../utils/ApiResponse.js';
import { ApiError } from '../../utils/ApiError.js';
import * as chatService from './chatbot.service.js';

const chatSchema = Joi.object({
  conversation_id: Joi.string().hex().length(24).allow(null, ''),
  message: Joi.string().trim().min(1).max(2000).required(),
  client_locale: Joi.string().max(20).allow(null, ''),
});

const feedbackSchema = Joi.object({
  conversation_id: Joi.string().hex().length(24).required(),
  message_id: Joi.string().hex().length(24).required(),
  rating: Joi.string().valid('up', 'down').required(),
  reason_code: Joi.string().max(100).allow(null, ''),
  comment: Joi.string().max(1000).allow(null, ''),
});

export const postChat = asyncHandler(async (req, res) => {
  const { error, value } = chatSchema.validate(req.body);
  if (error) throw new ApiError(400, error.details.map((d) => d.message).join('; '));

  const result = await chatService.handleChatMessage({
    userId: req.user._id,
    conversationId: value.conversation_id || null,
    message: value.message,
    requestId: req.id || `req_${Date.now()}`,
  });

  res.status(200).json(new ApiResponse(200, result, 'Chat response generated'));
});

export const createConversation = asyncHandler(async (req, res) => {
  const conv = await chatService.createConversation(req.user._id, req.body?.title);
  res.status(201).json(new ApiResponse(201, conv, 'Conversation created'));
});

export const getConversationMessages = asyncHandler(async (req, res) => {
  const result = await chatService.getConversationMessages(req.params.id, req.user._id);
  res.status(200).json(new ApiResponse(200, result, 'Conversation messages fetched'));
});

export const postFeedback = asyncHandler(async (req, res) => {
  const { error, value } = feedbackSchema.validate(req.body);
  if (error) throw new ApiError(400, error.details.map((d) => d.message).join('; '));

  const fb = await chatService.submitFeedback({
    userId: req.user._id,
    ...value,
  });
  res.status(201).json(new ApiResponse(201, fb, 'Feedback recorded'));
});
