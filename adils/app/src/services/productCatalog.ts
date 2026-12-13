export interface CatalogProduct {
  id: string;
  title: string;
  price: number;
  rating: number;
  reviewsCount: number;
  image: string | null;
  category: string;
  bakerName: string;
  bakerAvatar: string;
  bakerTitle: string;
  description: string;
  ingredients: string;
  isPopular: boolean;
  isAvailable: boolean;
  discount: number;
}

type ProductRecord = Record<string, unknown>;

const asRecord = (value: unknown): ProductRecord | null =>
  typeof value === 'object' && value !== null && !Array.isArray(value)
    ? value as ProductRecord
    : null;

const asText = (value: unknown, fallback = ''): string =>
  typeof value === 'string' ? value : typeof value === 'number' ? String(value) : fallback;

const asNumber = (value: unknown, fallback: number): number => {
  const parsed = typeof value === 'number' ? value : Number(value);
  return Number.isFinite(parsed) ? parsed : fallback;
};

export function normalizeCatalogProduct(value: unknown): CatalogProduct {
  const product = asRecord(value);
  if (!product) throw new Error('The product response contains an invalid product.');

  const id = asText(product._id) || asText(product.id);
  const title = asText(product.title) || asText(product.name);
  if (!id || !title) throw new Error('The product response is missing an id or title.');

  const images = Array.isArray(product.images) ? product.images : [];
  const image = asText(product.image) || asText(images[0]) || null;
  const ingredients = Array.isArray(product.ingredients)
    ? product.ingredients.map((item) => asText(item)).filter(Boolean).join(', ')
    : asText(product.ingredients);

  return {
    id,
    title,
    price: asNumber(product.price, 0),
    rating: asNumber(product.rating, 4.8),
    reviewsCount: asNumber(product.reviewsCount, 0),
    image,
    category: asText(product.category),
    bakerName: asText(product.bakerName, 'BakeCraft'),
    bakerAvatar: asText(product.bakerAvatar),
    bakerTitle: asText(product.bakerTitle),
    description: asText(product.description),
    ingredients,
    isPopular: product.isPopular === true,
    isAvailable: typeof product.isAvailable === 'boolean'
      ? product.isAvailable
      : product.inStock !== false,
    discount: asNumber(product.discount, 0),
  };
}

export function normalizeProductsResponse(responseData: unknown): CatalogProduct[] {
  const root = asRecord(responseData);
  const payload = root?.data ?? responseData;
  const payloadRecord = asRecord(payload);
  const items = Array.isArray(payload)
    ? payload
    : Array.isArray(payloadRecord?.items)
      ? payloadRecord.items
      : Array.isArray(payloadRecord?.products)
        ? payloadRecord.products
        : Array.isArray(root?.items)
          ? root.items
          : Array.isArray(root?.products)
            ? root.products
            : null;

  if (!items) throw new Error('The products response has an unexpected format.');
  return items.map(normalizeCatalogProduct);
}

export function normalizeProductResponse(responseData: unknown): CatalogProduct {
  const root = asRecord(responseData);
  const product = root?.data ?? root?.product ?? responseData;
  return normalizeCatalogProduct(product);
}
