export function getCart() {
  if (typeof window === "undefined") {
    return [];
  }

  try {
    return JSON.parse(localStorage.getItem("cart") || "[]");
  } catch {
    return [];
  }
}

export function saveCart(cart) {
  localStorage.setItem("cart", JSON.stringify(cart));

  // Notify components that listen for cart changes.
  window.dispatchEvent(new Event("cartUpdated"));
}

export function addProductToCart(product) {
  const cart = getCart();

  const existingItem = cart.find(
    (item) => item._id === product._id
  );

  let updatedCart;

  if (existingItem) {
    updatedCart = cart.map((item) =>
      item._id === product._id
        ? { ...item, quantity: item.quantity + 1 }
        : item
    );
  } else {
    updatedCart = [
      ...cart,
      {
        _id: product._id,
        name: product.name,
        price:
          product.discountPrice > 0
            ? product.discountPrice
            : product.price,
        image: product.images?.[0]
          ? { url: product.images[0].url }
          : undefined,
        quantity: 1,
      },
    ];
  }

  saveCart(updatedCart);

  return updatedCart;
}