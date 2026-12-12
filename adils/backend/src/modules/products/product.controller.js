import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import mongoose from 'mongoose';
import { Product } from './product.model.js';
import { ProductService } from './product.service.js';
import { createProductSchema, updateProductSchema } from './product.validation.js';
import { ApiResponse } from '../../utils/ApiResponse.js';
import { ApiError } from '../../utils/ApiError.js';
import { asyncHandler } from '../../utils/asyncHandler.js';

export const createProduct = asyncHandler(async (req, res) => {
  const { error, value } = createProductSchema.validate(req.body);
  if (error) {
    throw new ApiError(400, error.details[0].message);
  }

  const product = await ProductService.createProduct(value);
  res.status(201).json(new ApiResponse(201, product, 'Product created successfully'));
});

export const getProducts = asyncHandler(async (req, res) => {
  const canSeeHiddenProducts = ['admin', 'staff'].includes(req.user?.role);
  const productsData = await ProductService.getAllProducts(req.query, canSeeHiddenProducts);
  res.status(200).json(new ApiResponse(200, productsData, 'Products retrieved successfully'));
});

export const getProductById = asyncHandler(async (req, res) => {
  const canSeeHiddenProducts = ['admin', 'staff'].includes(req.user?.role);
  const product = await ProductService.getProductById(req.params.id, canSeeHiddenProducts);
  res.status(200).json(new ApiResponse(200, product, 'Product retrieved successfully'));
});

export const updateProduct = asyncHandler(async (req, res) => {
  const { error, value } = updateProductSchema.validate(req.body);
  if (error) {
    throw new ApiError(400, error.details[0].message);
  }

  const product = await ProductService.updateProduct(req.params.id, value);
  res.status(200).json(new ApiResponse(200, product, 'Product updated successfully'));
});

export const deleteProduct = asyncHandler(async (req, res) => {
  await ProductService.deleteProduct(req.params.id);
  res.status(200).json(new ApiResponse(200, null, 'Product deleted successfully'));
});

/**
 * GET /products/:id/image — the product's main image as a normal image URL, whatever way it is stored
 * (base64 data URL, file in /uploads, or external link). Used by small product cards (chatbot) so they
 * don't have to download base64 inside JSON. Hidden shop products are not served.
 */
const UPLOADS_DIR = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../../uploads');
const IMAGE_TYPES = { png: 'image/png', jpg: 'image/jpeg', jpeg: 'image/jpeg', webp: 'image/webp', gif: 'image/gif', avif: 'image/avif' };

export const getProductImage = asyncHandler(async (req, res) => {
  if (!mongoose.isValidObjectId(req.params.id)) throw new ApiError(404, 'Image not found');
  const product = await Product.findById(req.params.id).select('image images shopOwner isHidden').lean();
  if (!product || (product.shopOwner && product.isHidden)) throw new ApiError(404, 'Image not found');

  const src = [product.image, ...(Array.isArray(product.images) ? product.images : [])].find((s) => typeof s === 'string' && s.trim());
  if (!src) throw new ApiError(404, 'Image not found');

  // Product images are public catalogue content: allow the web app on another port to show them.
  res.set('Cross-Origin-Resource-Policy', 'cross-origin');
  res.set('Cache-Control', 'public, max-age=3600');

  const data = src.match(/^data:(image\/(?:png|jpe?g|webp|gif|avif));base64,(.+)$/s);
  if (data) {
    return res.type(data[1]).send(Buffer.from(data[2], 'base64'));
  }
  if (/^https?:\/\//i.test(src)) {
    return res.redirect(302, src);
  }
  if (src.startsWith('/uploads/')) {
    const file = path.resolve(UPLOADS_DIR, decodeURIComponent(src.slice('/uploads/'.length)));
    const ext = path.extname(file).slice(1).toLowerCase();
    if (!file.startsWith(UPLOADS_DIR + path.sep) || !IMAGE_TYPES[ext] || !fs.existsSync(file)) throw new ApiError(404, 'Image not found');
    return res.type(IMAGE_TYPES[ext]).sendFile(file);
  }
  throw new ApiError(404, 'Image not found');
});
