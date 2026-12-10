import { ApiError } from '../../utils/ApiError.js';
import { ApiResponse } from '../../utils/ApiResponse.js';
import { asyncHandler } from '../../utils/asyncHandler.js';
import { ShopOwnerProductService } from './shop-owner.products.service.js';
import {
  createShopProductSchema,
  setShopProductVisibilitySchema,
  updateShopProductSchema,
} from './shop-owner.products.validation.js';

function parseImageUrls(body) {
  if (body.imageUrls === undefined) return body;
  if (Array.isArray(body.imageUrls)) return body;

  try {
    const imageUrls = JSON.parse(body.imageUrls);
    if (!Array.isArray(imageUrls)) throw new Error('Expected an array');
    return { ...body, imageUrls };
  } catch {
    throw new ApiError(400, 'Product image list is invalid');
  }
}

function validate(schema, body) {
  const { error, value } = schema.validate(body);
  if (error) {
    throw new ApiError(400, error.details[0].message);
  }
  return value;
}

export const getShopProducts = asyncHandler(async (req, res) => {
  const products = await ShopOwnerProductService.getProducts(req.user._id);
  res.status(200).json(new ApiResponse(200, products, 'Shop products retrieved'));
});

export const createShopProduct = asyncHandler(async (req, res) => {
  const data = validate(createShopProductSchema, parseImageUrls(req.body));
  const product = await ShopOwnerProductService.createProduct(req.user, data, req.files || []);
  res.status(201).json(new ApiResponse(201, product, 'Product created'));
});

export const updateShopProduct = asyncHandler(async (req, res) => {
  const data = validate(updateShopProductSchema, parseImageUrls(req.body));
  const product = await ShopOwnerProductService.updateProduct(
    req.user._id,
    req.params.id,
    data,
    req.files || []
  );
  res.status(200).json(new ApiResponse(200, product, 'Product updated'));
});

export const deleteShopProduct = asyncHandler(async (req, res) => {
  await ShopOwnerProductService.deleteProduct(req.user._id, req.params.id);
  res.status(200).json(new ApiResponse(200, null, 'Product deleted'));
});

export const setShopProductVisibility = asyncHandler(async (req, res) => {
  const data = validate(setShopProductVisibilitySchema, req.body);
  const product = await ShopOwnerProductService.setProductHidden(
    req.user._id,
    req.params.id,
    data.isHidden
  );
  res.status(200).json(new ApiResponse(200, product, 'Product visibility updated'));
});
