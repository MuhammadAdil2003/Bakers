import { jest } from '@jest/globals';
import mongoose from 'mongoose';
import { Product } from '../src/modules/products/product.model.js';
import {
  createShopProductSchema,
  updateShopProductSchema,
} from '../src/modules/shop-owner/shop-owner.products.validation.js';
import { ShopOwnerProductService } from '../src/modules/shop-owner/shop-owner.products.service.js';
import { hasShopOwnerImageSignature } from '../src/middlewares/upload.middleware.js';

describe('Shop owner product management', () => {
  it('validates product prices, discounts, and stock without accepting ownership fields', () => {
    const validProduct = {
      name: 'Chocolate Cake',
      description: 'Rich cocoa sponge',
      category: 'Cakes',
      price: 250,
      discount: 10,
      stock: 5,
    };

    expect(createShopProductSchema.validate(validProduct).error).toBeUndefined();
    expect(createShopProductSchema.validate({ ...validProduct, discount: 101 }).error).toBeDefined();
    expect(
      createShopProductSchema.validate({ ...validProduct, shopOwner: new mongoose.Types.ObjectId() }).error
    ).toBeDefined();
    expect(updateShopProductSchema.validate({ price: -1 }).error).toBeDefined();
  });

  it('looks up editable products using both product and authenticated owner ids', async () => {
    const findOne = jest.spyOn(Product, 'findOne').mockResolvedValueOnce(null);
    const ownerId = new mongoose.Types.ObjectId();
    const productId = new mongoose.Types.ObjectId();

    await expect(
      ShopOwnerProductService.updateProduct(ownerId, productId, { price: 200 }, [])
    ).rejects.toMatchObject({ statusCode: 404 });

    expect(findOne).toHaveBeenCalledWith({ _id: productId, shopOwner: ownerId });
    findOne.mockRestore();
  });

  it('checks uploaded image content against its declared image type', () => {
    const pngSignature = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10, 0, 0, 0, 0]);
    const webpSignature = Buffer.alloc(12);
    webpSignature.write('RIFF', 0);
    webpSignature.write('WEBP', 8);

    expect(hasShopOwnerImageSignature(pngSignature, 'image/png')).toBe(true);
    expect(hasShopOwnerImageSignature(webpSignature, 'image/webp')).toBe(true);
    expect(hasShopOwnerImageSignature(pngSignature, 'image/jpeg')).toBe(false);
  });
});
