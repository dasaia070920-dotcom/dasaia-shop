"use client";

import {
  createContext,
  useContext,
  useState,
  useEffect,
  useCallback,
  ReactNode,
} from "react";

import type { CartItem } from "../types/cart";

const CHECKOUT_STORAGE_KEY =
  "dasaia_checkout_request_id";

const SESSION_KEY =
  "dasaia_checkout_session";

type CartContextType = {
  cart: CartItem[];
  addToCart: (item: CartItem) => void;
  removeFromCart: (id: string) => void;
  increaseQuantity: (id: string) => void;
  decreaseQuantity: (id: string) => void;
  clearCart: () => void;
};

const CartContext =
  createContext<CartContextType | undefined>(
    undefined
  );

// COMPROBAR SI EXISTE UNA COMPRA PENDIENTE

function hasPendingCheckout(): boolean {
  if (typeof window === "undefined") {
    return false;
  }

  try {
    const savedSession =
      sessionStorage.getItem(SESSION_KEY);

    const savedRequestId =
      sessionStorage.getItem(CHECKOUT_STORAGE_KEY);

    if (!savedSession) {
      return false;
    }

    const session = JSON.parse(savedSession);

    if (
      session &&
      typeof session.sessionId === "string" &&
      session.sessionId.length > 0
    ) {
      return true;
    }

    return Boolean(savedRequestId);

  } catch (error) {
    console.error(
      "Error comprobando la compra pendiente:",
      error
    );

    return true;
  }
}

// PROTEGER LOS PRODUCTOS DEL CARRITO

async function canModifyCart(): Promise<boolean> {
  if (!hasPendingCheckout()) return true;
  try {
    const raw = sessionStorage.getItem(SESSION_KEY);
    const requestId = sessionStorage.getItem(CHECKOUT_STORAGE_KEY);
    const saved = raw ? JSON.parse(raw) : null;
    if (saved && requestId && saved.requestId === requestId &&
        typeof saved.sessionId === "string" &&
        /^cs_(test|live)_[a-zA-Z0-9]+$/.test(saved.sessionId)) {
      const response = await fetch(
        `/api/stripe/verify?session_id=${encodeURIComponent(saved.sessionId)}`,
        { cache: "no-store" }
      );
      const data = await response.json();
      if (response.ok && data.status === "expired" &&
          data.sessionId === saved.sessionId &&
          sessionStorage.getItem(SESSION_KEY) === raw &&
          sessionStorage.getItem(CHECKOUT_STORAGE_KEY) === requestId) {
        sessionStorage.removeItem(SESSION_KEY);
        sessionStorage.removeItem(CHECKOUT_STORAGE_KEY);
        return true;
      }
      if (response.ok && data.verified === true &&
          ["paid", "processing"].includes(data.status) &&
          sessionStorage.getItem(SESSION_KEY) === raw) {
        window.location.assign(`/checkout/success?session_id=${encodeURIComponent(saved.sessionId)}`);
        return false;
      }
    }
  } catch (error) {
    console.error("No se pudo comprobar el pago anterior:", error);
  }
  alert("Tienes una compra pendiente de confirmación. Comprueba su estado antes de modificar el carrito.");
  return false;
}

export function CartProvider({
  children,
}: {
  children: ReactNode;
}) {
  const [cart, setCart] =
    useState<CartItem[]>([]);

  const [loaded, setLoaded] =
    useState(false);

  // RECUPERAR EL CARRITO GUARDADO

  useEffect(() => {
    try {
      const saved =
        localStorage.getItem("cart");

      if (saved) {
        const parsed = JSON.parse(saved);

        if (Array.isArray(parsed)) {
          setCart(parsed);
        }
      }

    } catch (error) {
      console.error(
        "No se ha podido cargar el carrito:",
        error
      );

      setCart([]);

    } finally {
      setLoaded(true);
    }
  }, []);

  // GUARDAR EL CARRITO

  useEffect(() => {
    if (!loaded) return;

    try {
      localStorage.setItem(
        "cart",
        JSON.stringify(cart)
      );

    } catch (error) {
      console.error(
        "No se ha podido guardar el carrito:",
        error
      );
    }
  }, [cart, loaded]);

  // AÑADIR PRODUCTOS

  const addToCart = useCallback(
    async (item: CartItem) => {
      if (!(await canModifyCart())) return;

      if (
        !item.id ||
        !Number.isSafeInteger(item.quantity) ||
        item.quantity <= 0 ||
        item.quantity > 999
      ) {
        return;
      }

      setCart((prev) => {
        const existing = prev.find(
          (p) => p.id === item.id
        );

        if (existing) {
          return prev.map((p) =>
            p.id === item.id
              ? {
                  ...p,
                  quantity: Math.min(
                    p.quantity + item.quantity,
                    999
                  ),
                }
              : p
          );
        }

        return [...prev, { ...item }];
      });
    },
    []
  );

  // AUMENTAR CANTIDAD

  const increaseQuantity = useCallback(
    async (id: string) => {
      if (!(await canModifyCart())) return;

      setCart((prev) =>
        prev.map((p) =>
          p.id === id
            ? {
                ...p,
                quantity: Math.min(
                  p.quantity + 1,
                  999
                ),
              }
            : p
        )
      );
    },
    []
  );

  // DISMINUIR CANTIDAD

  const decreaseQuantity = useCallback(
    async (id: string) => {
      if (!(await canModifyCart())) return;

      setCart((prev) =>
        prev
          .map((p) =>
            p.id === id
              ? {
                  ...p,
                  quantity: p.quantity - 1,
                }
              : p
          )
          .filter((p) => p.quantity > 0)
      );
    },
    []
  );

  // ELIMINAR PRODUCTOS

  const removeFromCart = useCallback(
    async (id: string) => {
      if (!(await canModifyCart())) return;

      setCart((prev) =>
        prev.filter((p) => p.id !== id)
      );
    },
    []
  );

  // VACIAR EL CARRITO
  // LA PÁGINA DE CONFIRMACIÓN NECESITA
  // PODER EJECUTAR ESTA FUNCIÓN

  const clearCart = useCallback(() => {
    setCart([]);
  }, []);

  return (
    <CartContext.Provider
      value={{
        cart,
        addToCart,
        removeFromCart,
        increaseQuantity,
        decreaseQuantity,
        clearCart,
      }}
    >
      {children}
    </CartContext.Provider>
  );
}

export function useCart() {
  const context = useContext(CartContext);

  if (!context) {
    throw new Error(
      "useCart debe usarse dentro de CartProvider"
    );
  }

  return context;
}
