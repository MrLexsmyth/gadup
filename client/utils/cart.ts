
export interface CartProduct {
  _id: string;
  name: string;
  price: number;
  image?: { url: string };
  quantity: number;
}

const CART_KEY = "cart";
const CART_EVENT = "cart-updated";

export function readCart(): CartProduct[] {
  if (typeof window === "undefined") return [];

  try {
    const value: unknown = JSON.parse(
      localStorage.getItem(CART_KEY) || "[]"
    );

    if (!Array.isArray(value)) return [];

    return value.filter(
      (item): item is CartProduct =>
        item !== null &&
        typeof item === "object" &&
        typeof item._id === "string" &&
        typeof item.name === "string" &&
        Number.isFinite(Number(item.price)) &&
        Number(item.price) >= 0 &&
        Number.isFinite(Number(item.quantity)) &&
        Number(item.quantity) >= 1
    );
  } catch {
    return [];
  }
}

export function writeCart(cart: CartProduct[]): void {
  if (typeof window === "undefined") return;

  localStorage.setItem(CART_KEY, JSON.stringify(cart));
  window.dispatchEvent(new Event(CART_EVENT));
}

export function addProductToCart(
  product: CartProduct
): CartProduct[] {
  const cart = readCart();
  const existing = cart.find((item) => item._id === product._id);

  const updated = existing
    ? cart.map((item) =>
        item._id === product._id
          ? { ...item, quantity: item.quantity + product.quantity }
          : item
      )
    : [...cart, product];

  writeCart(updated);
  return updated;
}

export function updateCartQuantity(
  id: string,
  quantity: number
): CartProduct[] {
  const updated = readCart().map((item) =>
    item._id === id
      ? { ...item, quantity: Math.max(1, quantity) }
      : item
  );

  writeCart(updated);
  return updated;
}

export function removeCartProduct(id: string): CartProduct[] {
  const updated = readCart().filter((item) => item._id !== id);
  writeCart(updated);
  return updated;
}

export function subscribeToCart(
  callback: (cart: CartProduct[]) => void
): () => void {
  if (typeof window === "undefined") return () => {};

  const refresh = () => callback(readCart());

  window.addEventListener(CART_EVENT, refresh);
  window.addEventListener("storage", refresh);

  return () => {
    window.removeEventListener(CART_EVENT, refresh);
    window.removeEventListener("storage", refresh);
  };
}
