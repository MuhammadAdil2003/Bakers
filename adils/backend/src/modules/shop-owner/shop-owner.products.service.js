import mongoose from 'mongoose';
import { Product } from '../products/product.model.js';
import { ApiError } from '../../utils/ApiError.js';

function uploadedImageUrls(files) {
  return files.map((file) => `/uploads/${encodeURIComponent(file.filename)}`);
}

function assertProductId(productId) {
  if (!mongoose.isValidObjectId(productId)) {
    throw new ApiError(404, 'Product not found');
  }
}

export class ShopOwnerProductService {
  static async getProducts(ownerId) {
    return Product.find({ shopOwner: ownerId }).sort({ createdAt: -1 });
  }

  static async createProduct(owner, data, files) {
    if (!files.length) {
      throw new ApiError(400, 'Add at least one product image');
    }

    const images = uploadedImageUrls(files);
    return Product.create({
      shopOwner: owner._id,
      name: data.name,
      title: data.name,
      description: data.description,
      category: data.category,
      price: data.price,
      discount: data.discount,
      stock: data.stock,
      inStock: data.stock > 0,
      isAvailable: data.stock > 0,
      image: images[0],
      images,
      bakerName: owner.shop.name,
      bakerTitle: 'Shop Owner',
      bakerAvatar: owner.shop.logo || '',
    });
  }

  static async updateProduct(ownerId, productId, data, files) {
    assertProductId(productId);
    const product = await Product.findOne({ _id: productId, shopOwner: ownerId });
    if (!product) {
      throw new ApiError(404, 'Product not found');
    }

    if (data.name !== undefined) {
      product.name = data.name;
      product.title = data.name;
    }
    if (data.description !== undefined) product.description = data.description;
    if (data.category !== undefined) product.category = data.category;
    if (data.price !== undefined) product.price = data.price;
    if (data.discount !== undefined) product.discount = data.discount;
    if (data.stock !== undefined) {
      product.stock = data.stock;
      product.inStock = data.stock > 0;
      product.isAvailable = data.stock > 0;
    }

    if (data.imageUrls !== undefined || files.length) {
      const requestedImages = data.imageUrls ?? product.images;
      const retainedImages = requestedImages.filter((image) => product.images.includes(image));
      if (retainedImages.length + files.length > 8) {
        throw new ApiError(400, 'A product can have up to 8 images');
      }
      product.images = [...retainedImages, ...uploadedImageUrls(files)];
      if (!product.images.length) {
        throw new ApiError(400, 'A product must have at least one image');
      }
      product.image = product.images[0];
    }

    await product.save();
    return product;
  }

  static async deleteProduct(ownerId, productId) {
    assertProductId(productId);
    const product = await Product.findOneAndDelete({ _id: productId, shopOwner: ownerId });
    if (!product) {
      throw new ApiError(404, 'Product not found');
    }
  }

  static async setProductHidden(ownerId, productId, isHidden) {
    assertProductId(productId);
    const product = await Product.findOneAndUpdate(
      { _id: productId, shopOwner: ownerId },
      { $set: { isHidden } },
      { new: true, runValidators: true }
    );
    if (!product) {
      throw new ApiError(404, 'Product not found');
    }
    return product;
  }
}
