
"use client";

import { useEffect, useState } from "react";
import Image from "next/image";
import Link from "next/link";
import {
  readCart,
  subscribeToCart,
  updateCartQuantity,
  removeCartProduct,
  type CartProduct,
} from "@/utils/cart";

export default function CartPage() {
  const [cart, setCart] = useState<CartProduct[]>([]);
  const [isLoaded, setIsLoaded] = useState(false);

  useEffect(() => {
    // Load the existing cart and subscribe to assistant/cart updates.
    setCart(readCart());
    setIsLoaded(true);

    return subscribeToCart(setCart);
  }, []);

  // Update quantity and synchronize localStorage.
  const updateQuantity = (id: string, quantity: number) => {
    setCart(updateCartQuantity(id, quantity));
  };

  // Remove product and synchronize localStorage.
  const removeItem = (id: string) => {
    setCart(removeCartProduct(id));
  };

  // Calculate total.
  const totalPrice = cart.reduce(
    (sum, item) => sum + Number(item.price) * item.quantity,
    0
  );

  if (!isLoaded) {
    return (
      <div className="mx-auto max-w-5xl p-6 text-center">
        Loading your cart...
      </div>
    );
  }

  if (cart.length === 0) {
    return (
      <div className="mx-auto max-w-5xl p-6 text-center">
        <h1 className="mb-3 text-2xl font-semibold">Your Cart</h1>

        <p className="mb-5 text-gray-600">
          Your cart is empty.
        </p>

        <Link
          href="/"
          className="inline-block rounded bg-[#008080] px-6 py-3 text-white transition-colors hover:bg-teal-700"
        >
          Continue Shopping
        </Link>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-5xl p-6">
      <h1 className="mb-6 text-2xl font-semibold">Your Cart</h1>

      <div className="flex flex-col gap-6">
        {cart.map((item) => (
          <div
            key={item._id}
            className="flex items-center gap-4 rounded border p-4 shadow-sm"
          >
            <div className="relative h-24 w-24 shrink-0">
              <Image
                src={item.image?.url || "/placeholder.jpg"}
                alt={item.name}
                fill
                sizes="96px"
                className="rounded object-cover"
              />
            </div>

            <div className="min-w-0 flex-1">
              <h3 className="font-semibold">{item.name}</h3>

              <p className="font-semibold text-red-600">
                ₦{Number(item.price).toLocaleString("en-NG")}
              </p>

              <p className="mt-1 text-sm text-gray-600">
                Subtotal: ₦
                {(Number(item.price) * item.quantity).toLocaleString("en-NG")}
              </p>

              <div className="mt-3 flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  aria-label={`Decrease quantity of ${item.name}`}
                  disabled={item.quantity <= 1}
                  className="rounded bg-gray-200 px-3 py-1 transition hover:bg-gray-300 disabled:cursor-not-allowed disabled:opacity-50"
                  onClick={() =>
                    updateQuantity(item._id, item.quantity - 1)
                  }
                >
                  -
                </button>

                <span
                  className="min-w-6 text-center"
                  aria-label="Quantity"
                >
                  {item.quantity}
                </span>

                <button
                  type="button"
                  aria-label={`Increase quantity of ${item.name}`}
                  className="rounded bg-gray-200 px-3 py-1 transition hover:bg-gray-300"
                  onClick={() =>
                    updateQuantity(item._id, item.quantity + 1)
                  }
                >
                  +
                </button>

                <button
                  type="button"
                  className="ml-2 rounded bg-red-600 px-3 py-1 text-white transition hover:bg-red-700"
                  onClick={() => removeItem(item._id)}
                >
                  Remove
                </button>
              </div>
            </div>
          </div>
        ))}
      </div>

      <div className="mt-6 flex flex-col gap-4 rounded-lg border p-4 sm:flex-row sm:items-center sm:justify-between">
        <p className="text-xl font-semibold">
          Total: ₦{totalPrice.toLocaleString("en-NG")}
        </p>

        <Link
          href="/checkout"
          className="inline-block rounded bg-[#008080] px-6 py-3 text-center text-white transition-colors hover:bg-teal-700"
        >
          Proceed to Checkout
        </Link>
      </div>
    </div>
  );
}
