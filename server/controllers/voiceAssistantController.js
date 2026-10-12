
import Product from "../models/Product.js";

const CATEGORY_MAP = {
  fashion: ["fashion", "clothes", "clothing", "dress", "dresses", "handbag", "handbags", "shoes"],
  electronics: ["electronics", "electronic", "gadget", "gadgets"],
  phones: ["phone", "phones", "mobile", "smartphone", "smartphones"],
  toys: ["toy", "toys"],
  laptops: ["laptop", "laptops", "notebook"],
  gaming: ["gaming", "game", "games", "console", "consoles"],
  accessories: ["accessory", "accessories", "jewellery", "jewelry", "watch", "watches"],
};

const STOP_WORDS = new Set([
  "find", "search", "show", "me", "get", "want", "need", "looking",
  "for", "a", "an", "the", "some", "please", "product", "products",
  "item", "items", "buy", "purchase", "with", "and", "or", "of",
  "in", "on", "to", "from", "under", "below", "less", "than",
  "over", "above", "more", "between", "price", "cost", "naira",
  "available", "availability", "stock", "featured", "popular",
  "cheap", "cheapest", "expensive", "affordable", "showing",
]);

function escapeRegex(value) {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function parseAmount(value) {
  const normalized = value.toLowerCase().replace(/,/g, "").trim();
  const match = normalized.match(/(\d+(?:\.\d+)?)\s*(k|m)?/);

  if (!match) return null;

  let amount = Number(match[1]);

  if (match[2] === "k") amount *= 1000;
  if (match[2] === "m") amount *= 1000000;

  return Number.isFinite(amount) ? amount : null;
}

function getPriceFilters(message) {
  const text = message.toLowerCase().replace(/,/g, "");
  const filters = {};

  const betweenMatch = text.match(
    /between\s+₦?\s*(\d+(?:\.\d+)?\s*[km]?)\s+(?:and|to)\s+₦?\s*(\d+(?:\.\d+)?\s*[km]?)/
  );

  if (betweenMatch) {
    const first = parseAmount(betweenMatch[1]);
    const second = parseAmount(betweenMatch[2]);

    if (first !== null && second !== null) {
      filters.minPrice = Math.min(first, second);
      filters.maxPrice = Math.max(first, second);
      return filters;
    }
  }

  const maxMatch = text.match(
    /(?:under|below|less than|at most|maximum|max|up to|within|not more than)\s+₦?\s*(\d+(?:\.\d+)?\s*[km]?)/
  );

  const minMatch = text.match(
    /(?:over|above|more than|at least|minimum|min|from)\s+₦?\s*(\d+(?:\.\d+)?\s*[km]?)/ 
  );

  if (maxMatch) filters.maxPrice = parseAmount(maxMatch[1]);
  if (minMatch) filters.minPrice = parseAmount(minMatch[1]);

  return filters;
}

function getCategory(message) {
  const text = message.toLowerCase();

  for (const [category, keywords] of Object.entries(CATEGORY_MAP)) {
    if (keywords.some((keyword) => text.includes(keyword))) {
      return category;
    }
  }

  return null;
}

function getSearchTerms(message) {
  const text = message
    .toLowerCase()
    .replace(/₦/g, " ")
    .replace(/[^\p{L}\p{N}\s]/gu, " ");

  return [...new Set(text.split(/\s+/).filter((word) => {
    if (!word || STOP_WORDS.has(word)) return false;
    if (/^\d+(?:\.\d+)?$/.test(word)) return false;
    if (/^\d+(?:\.\d+)?[km]$/.test(word)) return false;
    return true;
  }))];
}

function getEffectivePrice(product) {
  return product.discountPrice > 0
    ? product.discountPrice
    : product.price;
}


function buildProductFilter(message) {
  const text = message.toLowerCase();
  const category = getCategory(text);
  const terms = getSearchTerms(text);
  const { minPrice, maxPrice } = getPriceFilters(text);

  const filters = [];

  if (category) {
    filters.push({ category });
  }

  // Match at least one keyword instead of requiring every word.
  if (terms.length > 0) {
    filters.push({
      $or: terms.map((term) => {
        const regex = new RegExp(escapeRegex(term), "i");

        return {
          $or: [
            { name: regex },
            { description: regex },
            { brand: regex },
            { category: regex },
          ],
        };
      }),
    });
  }

  if (text.includes("in stock") || text.includes("available")) {
    filters.push({ stock: { $gt: 0 } });
  }

  if (
    text.includes("featured") ||
    text.includes("popular") ||
    text.includes("recommended")
  ) {
    filters.push({ isFeatured: true });
  }

  // Enforce price constraints using the discounted price when available.
  if (minPrice !== undefined || maxPrice !== undefined) {
    const effectivePrice = {
      $cond: [
        { $gt: [{ $ifNull: ["$discountPrice", 0] }, 0] },
        "$discountPrice",
        "$price",
      ],
    };

    const priceConditions = [];

    if (minPrice !== undefined && minPrice !== null) {
      priceConditions.push({ $gte: [effectivePrice, minPrice] });
    }

    if (maxPrice !== undefined && maxPrice !== null) {
      priceConditions.push({ $lte: [effectivePrice, maxPrice] });
    }

    filters.push({
      $expr: priceConditions.length === 1
        ? priceConditions[0]
        : { $and: priceConditions },
    });
  }

  return filters.length ? { $and: filters } : {};
}


export const voiceAssistant = async (req, res) => {
  try {
    const { message } = req.body;

    if (typeof message !== "string" || !message.trim()) {
      return res.status(400).json({
        success: false,
        reply: "Please tell me what product you're looking for.",
        products: [],
      });
    }

    const text = message.trim().toLowerCase();

    const greetings = /^(hi|hello|hey|good morning|good afternoon|good evening)[!. ]*$/i;

    if (greetings.test(text)) {
      return res.json({
        success: true,
        intent: "general",
        reply: "Hello! I can help you find products. Tell me what you need and your budget.",
        products: [],
      });
    }

    const filter = buildProductFilter(text);
    const matchedProducts = await Product.find(filter)
      .sort({ isFeatured: -1, createdAt: -1 })
      .limit(8)
      .lean();

    const products = matchedProducts.map((product) => ({
      ...product,
      effectivePrice: getEffectivePrice(product),
    }));

    let reply;

    if (products.length > 0) {
      reply = `I found ${products.length} matching ${
        products.length === 1 ? "product" : "products"
      }. You can review them and add your choice to your cart.`;
    } else {
      reply =
        "I couldn't find an exact match. Try another product name, brand, category, or price range.";
    }

    return res.json({
      success: true,
      intent: "search_products",
      reply,
      products,
    });
  } catch (error) {
    console.error("Voice shopping assistant error:", error);

    return res.status(500).json({
      success: false,
      reply: "Sorry, I couldn't search the products right now. Please try again.",
      products: [],
    });
  }
};
