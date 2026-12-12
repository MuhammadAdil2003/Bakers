/**
 * Read-only, predefined catalogue queries for the chatbot (products, courses, categories,
 * tutorials, shops, recipe list). Every query uses a fixed field whitelist and only the
 * products are chosen by meaning (embedding similarity), never by a query built from user text.
 */
import { Product } from '../../products/product.model.js';
import { Course } from '../../courses/course.model.js';
import { Category } from '../../categories/category.model.js';
import { User } from '../../users/user.model.js';
import { Recipe, TutorialLink, KnowledgeChunk } from '../../knowledge/knowledge.model.js';
import { cosine, vectorFor } from './suggest.source.js';

const PRODUCT_FIELDS = 'name title description price discount category isAvailable inStock stock rating reviewsCount allergens bakerName shopOwner image images isPopular';
const MAX_PRODUCTS = 10;

function escapeRegex(str) {
  return String(str).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

// Same rule as ProductService.getAllProducts: products a shop owner has hidden are never shown.
const VISIBLE_PRODUCT_FILTER = { $nor: [{ shopOwner: { $exists: true, $ne: null }, isHidden: true }] };

export function isInStock(p) {
  return p.isAvailable !== false && p.inStock !== false && (p.stock == null || p.stock > 0);
}

export function effectivePrice(p) {
  const discount = Math.min(100, Math.max(0, Number(p.discount) || 0));
  return Number((Number(p.price) * (1 - discount / 100)).toFixed(2));
}

async function approvedShopNames(ownerIds) {
  const ids = [...new Set(ownerIds.filter(Boolean).map(String))];
  if (ids.length === 0) return new Map();
  const owners = await User.find({ _id: { $in: ids }, role: 'shop_owner', 'shop.status': 'approved' })
    .select('shop.name')
    .lean();
  return new Map(owners.map((o) => [String(o._id), o.shop?.name]));
}

function toItem(p, shops) {
  return {
    id: String(p._id),
    name: p.name || p.title,
    category: p.category,
    price: p.price,
    discount: p.discount || 0,
    final_price: effectivePrice(p),
    in_stock: isInStock(p),
    rating: p.rating ?? null,
    reviews: p.reviewsCount ?? 0,
    popular: Boolean(p.isPopular),
    // The image itself is served by GET /products/:id/image (base64 is never sent in chat JSON).
    has_image: [p.image, ...(Array.isArray(p.images) ? p.images : [])].some((x) => typeof x === 'string' && x.trim()),
    allergens: p.allergens || [],
    description: p.description || '',
    shop: p.shopOwner ? shops.get(String(p.shopOwner)) || null : null,
  };
}

/**
 * Visible products ranked by meaning against an embedded question (name, category, description).
 * Price, stock and discount are read live from MongoDB on every call; only the text vectors are cached.
 */
export async function rankProducts(questionVector, { limit = MAX_PRODUCTS } = {}) {
  const docs = await Product.find(VISIBLE_PRODUCT_FILTER)
    .select(`${PRODUCT_FIELDS} ingredients updatedAt`)
    .limit(500)
    .lean();
  const scored = [];
  for (const p of docs) {
    const text = [p.name || p.title, p.category, p.description, ...(p.ingredients || [])].filter(Boolean).join('. ');
    const v = await vectorFor(`product:${p._id}`, String(p.updatedAt || ''), text);
    scored.push({ p, similarity: cosine(questionVector, v) });
  }
  scored.sort((a, b) => b.similarity - a.similarity);
  const top = scored.slice(0, limit);
  const shops = await approvedShopNames(top.map((x) => x.p.shopOwner));
  return top.map(({ p, similarity }) => ({ ...toItem(p, shops), similarity: Number(similarity.toFixed(3)) }));
}

export async function searchProducts({ terms = [], max_price = null, min_price = null, in_stock = false, cheapest_first = false } = {}) {
  const categories = (await Product.distinct('category', VISIBLE_PRODUCT_FILTER)).filter(Boolean);
  const and = [VISIBLE_PRODUCT_FILTER];
  const applied = [];

  for (const term of terms) {
    const re = new RegExp(escapeRegex(term), 'i');
    // A word naming a category ("cake" -> "Cakes") filters by category; other words must match the product.
    const isCategoryWord = categories.some((c) => c.toLowerCase().includes(term));
    if (isCategoryWord) {
      and.push({ category: re });
    } else {
      and.push({ $or: [{ name: re }, { title: re }, { description: re }, { bakerName: re }] });
    }
    applied.push(term);
  }

  const docs = await Product.find({ $and: and }).select(PRODUCT_FIELDS).limit(200).lean();
  let products = docs.map((p) => ({ ...p, finalPrice: effectivePrice(p), available: isInStock(p) }));
  if (in_stock) products = products.filter((p) => p.available);
  if (max_price != null) products = products.filter((p) => p.finalPrice <= max_price);
  if (min_price != null) products = products.filter((p) => p.finalPrice >= min_price);
  products.sort((a, b) => (cheapest_first ? a.finalPrice - b.finalPrice : String(a.name || a.title).localeCompare(String(b.name || b.title))));
  products = products.slice(0, MAX_PRODUCTS);

  const shops = await approvedShopNames(products.map((p) => p.shopOwner));
  return {
    categoryTerms: applied.filter((t) => categories.some((c) => c.toLowerCase().includes(t))),
    filters: { terms: applied, max_price, min_price, in_stock },
    items: products.map((p) => ({
      id: String(p._id),
      name: p.name || p.title,
      category: p.category,
      price: p.price,
      discount: p.discount || 0,
      final_price: p.finalPrice,
      in_stock: p.available,
      rating: p.rating ?? null,
      reviews: p.reviewsCount ?? 0,
      popular: Boolean(p.isPopular),
      // The image itself is served by GET /products/:id/image (base64 is never sent in chat JSON).
      has_image: [p.image, ...(Array.isArray(p.images) ? p.images : [])].some((x) => typeof x === 'string' && x.trim()),
      allergens: p.allergens || [],
      shop: p.shopOwner ? shops.get(String(p.shopOwner)) || null : null,
    })),
  };
}

export async function listCourses({ terms = [] } = {}) {
  const filter = { isPublished: { $ne: false } };
  if (terms.length) {
    filter.$and = terms.map((t) => {
      const re = new RegExp(escapeRegex(t), 'i');
      return { $or: [{ title: re }, { description: re }, { category: re }, { level: re }] };
    });
  }
  const courses = await Course.find(filter).select('title price level duration category instructor lessons.title').limit(15).lean();
  return courses.map((c) => ({
    id: String(c._id),
    title: c.title,
    price: c.price ?? 0,
    level: c.level || null,
    duration: c.duration || null,
    category: c.category || null,
    instructor: c.instructor || null,
    lessons: (c.lessons || []).length,
  }));
}

export async function listCategories() {
  const [productCats, categoryDocs] = await Promise.all([
    Product.distinct('category', VISIBLE_PRODUCT_FILTER),
    Category.find({ isActive: { $ne: false } }).select('name').lean(),
  ]);
  return [...new Set([...categoryDocs.map((c) => c.name), ...productCats].filter(Boolean))].sort();
}

export async function listTutorials({ terms = [] } = {}) {
  // Chat users are signed in, so public and authenticated tutorials qualify. "enrolled" tutorials
  // are excluded: tutorials carry no course link, so enrollment cannot be verified.
  const filter = { status: 'PUBLISHED', access_level: { $in: ['public', 'authenticated'] } };
  if (terms.length) {
    filter.$and = terms.map((t) => {
      const re = new RegExp(escapeRegex(t), 'i');
      return { $or: [{ title: re }, { description: re }, { category: re }] };
    });
  }
  const tutorials = await TutorialLink.find(filter).select('title exact_url provider duration language').limit(15).lean();
  return tutorials.map((t) => ({ id: String(t._id), title: t.title, url: t.exact_url, provider: t.provider || null, duration: t.duration || null }));
}

export async function listShops() {
  const shops = await User.find({ role: 'shop_owner', 'shop.status': 'approved' }).select('shop.name shop.description').limit(25).lean();
  return shops.map((s) => ({ name: s.shop?.name, description: s.shop?.description || '' })).filter((s) => s.name);
}

/** Published structured recipes plus recipe sections of published books (e.g. the PDF recipe book). */
export async function listRecipes() {
  const [recipes, sections] = await Promise.all([
    Recipe.find({ status: 'PUBLISHED' }).select('title category_id').sort({ title: 1 }).limit(50).lean(),
    KnowledgeChunk.find({
      entity_type: 'baking_knowledge',
      status: 'PUBLISHED',
      visibility: 'public',
      'metadata.part_index': 0,
      text: /\bingredients\b/i,
    })
      .select('metadata.heading title section')
      .sort({ 'metadata.section_index': 1 })
      .limit(100)
      .lean(),
  ]);
  const bookTitle = (c) => String(c.title || '').split(':')[0];
  return {
    recipes: recipes.map((r) => ({ title: r.title, category: r.category_id })),
    book_sections: sections.map((c) => ({ title: c.metadata?.heading, book: bookTitle(c), pages: c.section })),
  };
}
