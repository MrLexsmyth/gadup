
"use client";

import Image from "next/image";

import {
  FormEvent,
  useCallback,
  useEffect,
  useRef,
  useState,
} from "react";
import {
  addProductToCart,
  readCart,
  subscribeToCart,
  type CartProduct,
} from "@/utils/cart";

interface VoiceProduct {
  _id: string;
  name: string;
  description?: string;
  price: number;
  discountPrice?: number;
  discountPercentage?: number;
  effectivePrice?: number;
  images?: { url: string; public_id?: string }[];
  image?: { url: string };
  stock?: number;
  category?: string;
  brand?: string;
}

interface AssistantResponse {
  success: boolean;
  intent?: string;
  reply?: string;
  products?: VoiceProduct[];
  message?: string;
}

interface ChatMessage {
  id: string;
  role: "user" | "assistant";
  text: string;
}

const API_URL =
  process.env.NEXT_PUBLIC_API_URL || "http://localhost:5000/api";

function getProductPrice(product: VoiceProduct): number {
  if (
    typeof product.effectivePrice === "number" &&
    Number.isFinite(product.effectivePrice)
  ) {
    return product.effectivePrice;
  }

  if (
    typeof product.discountPrice === "number" &&
    product.discountPrice > 0
  ) {
    return product.discountPrice;
  }

  return product.price;
}

function formatNaira(amount: number): string {
  return `₦${amount.toLocaleString("en-NG")}`;
}

export default function VoiceShoppingAssistant() {
  const [isOpen, setIsOpen] = useState(false);
  const [input, setInput] = useState("");
  const [messages, setMessages] = useState<ChatMessage[]>([
    {
      id: "welcome",
      role: "assistant",
      text: "Hi! I'm your shopping assistant. Ask me to find a product, compare options, or search within your budget.",
    },
  ]);
  const [products, setProducts] = useState<VoiceProduct[]>([]);
  const [cartCount, setCartCount] = useState(0);
  const [loading, setLoading] = useState(false);
  const [listening, setListening] = useState(false);
  const [error, setError] = useState("");
  const [speechSupported, setSpeechSupported] = useState(false);

  const recognitionRef = useRef<VoiceRecognitionInstance | null>(null);
  const messagesEndRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const refreshCart = () => {
      setCartCount(
        readCart().reduce((total, item) => total + item.quantity, 0)
      );
    };

    refreshCart();
    return subscribeToCart(refreshCart);
  }, []);

  useEffect(() => {
    setSpeechSupported(
      typeof window !== "undefined" &&
        Boolean(window.SpeechRecognition || window.webkitSpeechRecognition)
    );
  }, []);

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages, products, loading]);

  useEffect(() => {
    return () => {
      recognitionRef.current?.abort();

      if (typeof window !== "undefined") {
        window.speechSynthesis?.cancel();
      }
    };
  }, []);

  const speak = useCallback((text: string) => {
    if (
      typeof window === "undefined" ||
      !("speechSynthesis" in window)
    ) {
      return;
    }

    window.speechSynthesis.cancel();

    const utterance = new SpeechSynthesisUtterance(text);
    utterance.lang = "en-NG";
    utterance.rate = 1;
    utterance.pitch = 1;

    window.speechSynthesis.speak(utterance);
  }, []);

  const addMessage = useCallback(
    (role: ChatMessage["role"], text: string) => {
      setMessages((current) => [
        ...current,
        {
          id: `${Date.now()}-${Math.random().toString(36).slice(2)}`,
          role,
          text,
        },
      ]);
    },
    []
  );

  const sendMessage = useCallback(
    async (rawMessage: string) => {
      const message = rawMessage.trim();

      if (!message || loading) return;

      setError("");
      setInput("");
      setProducts([]);
      addMessage("user", message);
      setLoading(true);

      try {
        const response = await fetch(`${API_URL}/voice-assistant`, {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
          },
          body: JSON.stringify({ message }),
        });

        const data = (await response.json()) as AssistantResponse;

        if (!response.ok || data.success === false) {
          throw new Error(
            data.message || "I couldn't process that request. Please try again."
          );
        }

        const reply =
          data.reply ||
          (data.products?.length
            ? `I found ${data.products.length} product options for you.`
            : "I couldn't find a matching response. Try using different keywords.");

        addMessage("assistant", reply);
        setProducts(Array.isArray(data.products) ? data.products : []);
        speak(reply);
      } catch (caught) {
        const message =
          caught instanceof Error
            ? caught.message
            : "Something went wrong. Please try again.";

        setError(message);
        addMessage(
          "assistant",
          "Sorry, I couldn't connect to the shopping service. Please try again."
        );
      } finally {
        setLoading(false);
      }
    },
    [addMessage, loading, speak]
  );

  const startListening = () => {
    if (typeof window === "undefined") return;

    const Recognition =
      window.SpeechRecognition || window.webkitSpeechRecognition;

    if (!Recognition) {
      setError(
        "Voice input isn't supported in this browser. Please type your message instead."
      );
      return;
    }

    if (loading) return;

    recognitionRef.current?.abort();

    const recognition = new Recognition();
    recognition.lang = "en-NG";
    recognition.continuous = false;
    recognition.interimResults = false;

    recognition.onresult = (event) => {
      const transcript = Array.from(
        { length: event.results.length },
        (_, index) => event.results[index][0].transcript
      )
        .join(" ")
        .trim();

      if (transcript) {
        setInput(transcript);
        void sendMessage(transcript);
      }
    };

    recognition.onerror = (event) => {
      if (event.error !== "aborted") {
        setError(
          event.error === "not-allowed"
            ? "Please allow microphone access in your browser settings."
            : "I couldn't hear that clearly. Please try again or type your request."
        );
      }

      setListening(false);
    };

    recognition.onend = () => {
      setListening(false);
    };

    recognitionRef.current = recognition;
    setError("");

    try {
      recognition.start();
      setListening(true);
    } catch {
      setListening(false);
      setError("Unable to start the microphone. Please try again.");
    }
  };

  const stopListening = () => {
    recognitionRef.current?.stop();
    setListening(false);
  };

  const handleSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    void sendMessage(input);
  };

  const handleAddToCart = (product: VoiceProduct) => {
    const price = getProductPrice(product);

    if (!Number.isFinite(price) || price < 0) {
      setError("This product has an invalid price and cannot be added.");
      return;
    }

    const imageUrl = product.images?.[0]?.url || product.image?.url;

    const cartProduct: CartProduct = {
      _id: product._id,
      name: product.name,
      price,
      image: imageUrl ? { url: imageUrl } : undefined,
      quantity: 1,
    };

    addProductToCart(cartProduct);

    const confirmation = `${product.name} has been added to your cart at ${formatNaira(price)}. Your cart contains ${readCart().reduce((sum, item) => sum + item.quantity, 0)} items.`;

    addMessage("assistant", confirmation);
    speak(confirmation);
    setError("");
  };

  return (
    < >
      {/* Floating launcher */}
      <button
        type="button"
        onClick={() => setIsOpen((open) => !open)}
        aria-label={isOpen ? "Close shopping assistant" : "Open shopping assistant"}
        aria-expanded={isOpen}
        className="fixed bottom-5 right-5 z-100 flex h-16 w-16 items-center justify-center rounded-full bg-[#00817c] text-2xl text-white shadow-xl transition hover:scale-105 hover:bg-teal-700"
      >
        {isOpen ? "×" : "🎙️"}
        {cartCount > 0 && (
          <span className="absolute -right-1 -top-1 flex h-6 min-w-6 items-center justify-center rounded-full bg-red-600 px-1 text-xs font-bold text-white">
            {cartCount}
          </span>
        )}
      </button>

      {/* Assistant panel */}
      {isOpen && (
        <section
          aria-label="Voice shopping assistant"
          className="fixed bottom-24 right-3 z-100 flex h-[min(680px,calc(100dvh-130px))] w-[min(410px,calc(100vw-24px))] flex-col overflow-hidden rounded-2xl border border-gray-200 bg-white shadow-2xl"
        >
          <header className="flex items-center justify-between bg-[#00817c] px-4 py-4 text-white">
            <div
            style={{ fontFamily: "Playfair Display, serif" }}>
              <h2 className="font-semibold">Shopping Assistant</h2>
              <p className="text-xs text-white/85">
                Find products by voice or text
              </p>
            </div>

            <button
              type="button"
              onClick={() => setIsOpen(false)}
              aria-label="Close assistant"
              className="rounded p-2 text-xl hover:bg-white/15"
            >
              ×
            </button>
          </header>

          <div
            className="flex-1 space-y-3 overflow-y-auto bg-gray-50 p-3"
            aria-live="polite"
          >
            {messages.map((message) => (
              <div
              style={{ fontFamily: "Playfair Display, serif" }}
                key={message.id}
                className={`flex ${
                  message.role === "user" ? "justify-end" : "justify-start"
                }`}
              >
                <p
                  className={`max-w-[88%] whitespace-pre-wrap rounded-2xl px-3 py-2 text-sm ${
                    message.role === "user"
                      ? "rounded-br-sm bg-[#00817c] text-white"
                      : "rounded-bl-sm border bg-white text-gray-800"
                  }`}
                >
                  {message.text}
                </p>
              </div>
            ))}

            {loading && (
              <p className="text-sm text-gray-500" role="status">
                Searching products…
              </p>
            )}

            {products.map((product) => {
              const price = getProductPrice(product);
              const imageUrl =
                product.images?.[0]?.url ||
                product.image?.url ||
                "/placeholder.jpg";

              const originalPrice =
                product.discountPrice && product.discountPrice > 0
                  ? product.price
                  : undefined;

              return (
                <article
                  key={product._id}
                  className="flex gap-3 rounded-xl border bg-white p-3 shadow-sm"
                >
                  <div className="h-20 w-20 shrink-0 overflow-hidden rounded-lg bg-gray-100">
                    {/* A regular img avoids requiring remote image host configuration. */}
                  <Image
  src={imageUrl}
  alt={product.name}
  width={500}
  height={500}
  className="h-full w-full object-cover"
  loading="lazy"
/>
                  </div>

                  <div className="min-w-0 flex-1">
                    <h3 className="line-clamp-2 text-sm font-semibold text-gray-900">
                      {product.name}
                    </h3>

                    {product.brand && (
                      <p className="mt-1 text-xs text-gray-500">
                        {product.brand}
                      </p>
                    )}

                    <p className="mt-1 font-bold text-[#00817c]">
                      {formatNaira(price)}
                    </p>

                    {originalPrice !== undefined && originalPrice > price && (
                      <p className="text-xs text-gray-500 line-through">
                        {formatNaira(originalPrice)}
                      </p>
                    )}

                    <button
                      type="button"
                      onClick={() => handleAddToCart(product)}
                      className="mt-2 rounded-lg bg-[#00817c] px-3 py-2 text-xs font-medium text-white hover:bg-teal-700"
                    >
                      Add to cart
                    </button>
                  </div>
                </article>
              );
            })}

            <div ref={messagesEndRef} />
          </div>

          {error && (
            <p
              role="alert"
              className="border-t border-red-100 bg-red-50 px-3 py-2 text-xs text-red-700"
            >
              {error}
            </p>
          )}

          {listening && (
            <div className="bg-teal-50 px-3 py-2 text-center text-sm text-teal-800">
              Listening… Speak now.
              <button
                type="button"
                onClick={stopListening}
                className="ml-2 font-semibold underline"
              >
                Stop
              </button>
            </div>
          )}

          <form onSubmit={handleSubmit} className="border-t bg-white p-3"
          style={{ fontFamily: "Playfair Display, serif" }}>
            <div className="flex items-end gap-2">
              <textarea
                value={input}
                onChange={(event) => setInput(event.target.value)}
                onKeyDown={(event) => {
                  if (
                    event.key === "Enter" &&
                    !event.shiftKey &&
                    !event.nativeEvent.isComposing
                  ) {
                    event.preventDefault();
                    void sendMessage(input);
                  }
                }}
                placeholder="e.g. Find speakers under ₦15,000"
                rows={2}
                maxLength={500}
                aria-label="Your shopping message"
                className="min-w-0 flex-1 resize-none rounded-xl border border-gray-300 px-3 py-2 text-sm outline-none focus:border-[#00817c] focus:ring-1 focus:ring-[#00817c]"
              />

              <div className="flex flex-col gap-2">
                <button
                  type="submit"
                  disabled={loading || !input.trim()}
                  className="rounded-lg bg-[#00817c] px-3 py-2 text-sm font-medium text-white disabled:cursor-not-allowed disabled:opacity-50"
                >
                  Send
                </button>

                {speechSupported && (
                  <button
                    type="button"
                    onClick={listening ? stopListening : startListening}
                    disabled={loading}
                    aria-label={listening ? "Stop listening" : "Start voice search"}
                    className={`rounded-lg px-3 py-2 text-sm ${
                      listening
                        ? "bg-red-100 text-red-700"
                        : "bg-gray-100 text-gray-800"
                    } disabled:opacity-50`}
                  >
                    {listening ? "Stop" : "🎤 Voice"}
                  </button>
                )}
              </div>
            </div>

            <div className="mt-2 flex items-center justify-between text-xs text-gray-500"
            style={{ fontFamily: "Playfair Display, serif" }}>
              <span>{cartCount} item{cartCount === 1 ? "" : "s"} in cart</span>
              <a href="/cart" className="font-medium text-[#00817c] underline">
                View cart
              </a>
            </div>
          </form>
        </section>
      )}
    </>
  );
}
