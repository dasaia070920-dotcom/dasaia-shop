"use client";

import { T } from "@/app/components/Language";


import { useState, useRef, useEffect } from "react";
import Link from "next/link";
import { useShipping } from "@/lib/useShipping";

import { useCart } from "../context/CartContext";
import { supabase } from "@/lib/supabase";

const CHECKOUT_STORAGE_KEY = "dasaia_checkout_request_id";
const SESSION_KEY = "dasaia_checkout_session";

type SavedPayment = {
  requestId: string;
  sessionId: string;
  url: string;
};

function readSavedPayment(): SavedPayment | null {
  const raw = sessionStorage.getItem(SESSION_KEY);
  if (!raw) return null;
  const saved = JSON.parse(raw) as SavedPayment;
  if (
    saved.requestId !== sessionStorage.getItem(CHECKOUT_STORAGE_KEY) ||
    !/^cs_(test|live)_[a-zA-Z0-9]+$/.test(saved.sessionId) ||
    new URL(saved.url).origin !== "https://checkout.stripe.com"
  ) {
    throw new Error("No se pudo identificar el pago anterior. Contacta con DASAIA.");
  }
  return saved;
}

export default function CheckoutPage() {
  const { cart } = useCart();

  const [customerName, setCustomerName] = useState("");
  const [customerLastname, setCustomerLastname] = useState("");
  const [email, setEmail] = useState("");
  const [phone, setPhone] = useState("");
  const [address, setAddress] = useState("");
  const [city, setCity] = useState("");
  const [postalCode, setPostalCode] = useState("");
  const [customerComments, setCustomerComments] = useState("");

  const [loading, setLoading] = useState(false);

  const [hasPreviousPayment, setHasPreviousPayment] = useState(false);
  useEffect(() => {
    try {
      setHasPreviousPayment(Boolean(sessionStorage.getItem(SESSION_KEY)));
    } catch {
      // El pago no se iniciará si no se puede conservar su identificador.
    }
  }, []);

  const paymentInProgress = useRef(false);
  const checkoutRequestId = useRef<string | null>(null);

  const subtotal = cart.reduce(
    (sum, item) => sum + item.price * item.quantity,
    0
  );

  const { countries, country, setCountry, shipping, loadingShipping, shippingError } = useShipping(subtotal);
  const total = shipping === null ? null : subtotal + shipping;

  function getCheckoutRequestId() {
    if (checkoutRequestId.current) {
      return checkoutRequestId.current;
    }

    const savedId = sessionStorage.getItem(
      CHECKOUT_STORAGE_KEY
    );

    if (
      savedId &&
      /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(
        savedId
      )
    ) {
      checkoutRequestId.current = savedId;
      return savedId;
    }

    const newId = crypto.randomUUID();

    sessionStorage.setItem(
      CHECKOUT_STORAGE_KEY,
      newId
    );

    checkoutRequestId.current = newId;

    return newId;
  }

  async function continuePreviousPayment(resume = true) {
    if (paymentInProgress.current) return;
    paymentInProgress.current = true;
    setLoading(true);
    try {
      const saved = readSavedPayment();
      if (!saved) {
        setHasPreviousPayment(false);
        return;
      }
      const response = await fetch(
        `/api/stripe/verify?session_id=${encodeURIComponent(saved.sessionId)}`,
        { cache: "no-store" }
      );
      const data = await response.json();
      if (!response.ok) throw new Error("No se pudo comprobar el pago anterior. No vuelvas a pagar.");
      if (data.status === "expired" && data.sessionId === saved.sessionId) {
        sessionStorage.removeItem(SESSION_KEY);
        sessionStorage.removeItem(CHECKOUT_STORAGE_KEY);
        checkoutRequestId.current = null;
        setHasPreviousPayment(false);
        if (resume) alert("El pago anterior ha caducado. Ya puedes preparar una nueva compra.");
        return;
      }
      if (data.status === "pending" && data.sessionId === saved.sessionId) {
        // Continuar el pedido original, no los datos actuales del formulario.
        if (resume) window.location.assign(saved.url);
        return;
      }
      if ((data.status === "paid" || data.status === "processing") && data.verified === true) {
        window.location.assign(`/checkout/success?session_id=${encodeURIComponent(saved.sessionId)}`);
        return;
      }
      throw new Error("El pedido anterior necesita revisión. Contacta con DASAIA antes de pagar de nuevo.");
    } catch (error) {
      if (resume) alert(error instanceof Error ? error.message : "No se pudo comprobar el pago anterior.");
    } finally {
      paymentInProgress.current = false;
      setLoading(false);
    }
  }

  useEffect(() => {
    if (sessionStorage.getItem(SESSION_KEY)) {
      void continuePreviousPayment(false);
    }
  }, []);

  async function handlePayment() {
    // IMPEDIR VARIOS CLICS SIMULTÁNEOS

    if (paymentInProgress.current) {
      return;
    }

    try {
      if (sessionStorage.getItem(SESSION_KEY)) {
        await continuePreviousPayment();
        return;
      }
    } catch {
      alert("No se puede acceder a la sesión de compra. Comprueba los ajustes de tu navegador.");
      return;
    }

    if (shipping === null || total === null) {
      alert("No hay una tarifa de envio disponible.");
      return;
    }

    if (cart.length === 0) {
      alert("Tu carrito está vacío.");
      return;
    }

    if (
      !customerName.trim() ||
      !customerLastname.trim() ||
      !email.trim() ||
      !phone.trim() ||
      !address.trim() ||
      !city.trim() ||
      !postalCode.trim()
    ) {
      alert("Completa todos los campos.");
      return;
    }

    if (
      !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(
        email.trim()
      )
    ) {
      alert("Introduce un correo electrónico válido.");
      return;
    }

    paymentInProgress.current = true;

    try {
      setLoading(true);

      // UTILIZAR EL MISMO IDENTIFICADOR
      // SI SE REPITE EL INTENTO DE COMPRA

      const requestId = getCheckoutRequestId();

      const {
        data: { session },
        error: sessionError,
      } = await supabase.auth.getSession();

      if (sessionError) {
        throw new Error(
          "No se pudo comprobar tu sesión."
        );
      }

      const headers: HeadersInit = {
        "Content-Type": "application/json",
      };

      if (session?.access_token) {
        headers.Authorization =
          `Bearer ${session.access_token}`;
      }

      const response = await fetch("/api/checkout", {
        method: "POST",
        headers,
        body: JSON.stringify({
          checkoutRequestId: requestId,
          country,
          expectedTotalCents: Math.round(total * 100),
          customerName: customerName.trim(),
          customerLastname: customerLastname.trim(),
          email: email.trim(),
          phone: phone.trim(),
          address: address.trim(),
          city: city.trim(),
          postalCode: postalCode.trim(),
          customerComments: customerComments.trim(),
          cart,
        }),
      });

      const data = await response.json();

      if (!response.ok) {
        throw new Error(
          data?.error ||
            "No se ha podido iniciar el pago."
        );
      }

      if (
        typeof data.url !== "string" ||
        typeof data.sessionId !== "string" ||
        !/^cs_(test|live)_[a-zA-Z0-9]+$/.test(data.sessionId) ||
        new URL(data.url).origin !== "https://checkout.stripe.com"
      ) {
        throw new Error(
          "Stripe no ha devuelto la dirección de pago."
        );
      }

      // MANTENER EL IDENTIFICADOR HASTA
      // QUE EL PAGO ESTÉ CONFIRMADO

      sessionStorage.setItem(SESSION_KEY, JSON.stringify({
        requestId,
        sessionId: data.sessionId,
        url: data.url,
      }));
      setHasPreviousPayment(true);
      window.location.href = data.url;

    } catch (error: unknown) {
      console.error(error);

      alert(
        error instanceof Error
          ? error.message
          : "Ha ocurrido un error al iniciar el pago."
      );

      paymentInProgress.current = false;

      setLoading(false);
    }
  }

  return (
    <main className="min-h-screen bg-[#faf9f7] px-6 py-32">
      <div className="mx-auto max-w-7xl">
        <h1 className="mb-10 text-4xl font-bold">
          <T text="Finalizar compra" />
        </h1>

        <div className="grid gap-10 lg:grid-cols-2">
          <div className="rounded-3xl bg-white p-8 shadow-sm">
            <h2 className="mb-6 text-2xl font-bold">
              <T text="Datos del cliente" />
            </h2>

            <div className="space-y-5">
              <input
                type="text"
                placeholder="Nombre"
                value={customerName}
                disabled={loading}
                onChange={(e) =>
                  setCustomerName(e.target.value)
                }
                className="w-full rounded-xl border border-gray-300 p-3 outline-none focus:border-black"
              />

              <input
                type="text"
                placeholder="Apellidos"
                value={customerLastname}
                disabled={loading}
                onChange={(e) =>
                  setCustomerLastname(e.target.value)
                }
                className="w-full rounded-xl border border-gray-300 p-3 outline-none focus:border-black"
              />

              <input
                type="email"
                placeholder="Correo electrónico"
                value={email}
                disabled={loading}
                onChange={(e) =>
                  setEmail(e.target.value)
                }
                className="w-full rounded-xl border border-gray-300 p-3 outline-none focus:border-black"
              />

              <input
                type="tel"
                placeholder="Teléfono"
                value={phone}
                disabled={loading}
                onChange={(e) =>
                  setPhone(e.target.value)
                }
                className="w-full rounded-xl border border-gray-300 p-3 outline-none focus:border-black"
              />

              <input
                type="text"
                placeholder="Dirección"
                value={address}
                disabled={loading}
                onChange={(e) =>
                  setAddress(e.target.value)
                }
                className="w-full rounded-xl border border-gray-300 p-3 outline-none focus:border-black"
              />

              <input
                type="text"
                placeholder="Ciudad"
                value={city}
                disabled={loading}
                onChange={(e) =>
                  setCity(e.target.value)
                }
                className="w-full rounded-xl border border-gray-300 p-3 outline-none focus:border-black"
              />

              <label className="block">
                <span className="mb-2 block text-sm font-medium">
                  <T text="Pais de entrega" />
                </span>
                <select
                  value={country}
                  disabled={loading || loadingShipping}
                  onChange={e => setCountry(e.target.value)}
                  className="w-full rounded-xl border border-gray-300 p-3"
                >
                  {countries.length === 0 && (
                    <option value="">Consultando destinos...</option>
                  )}
                  {countries.map(c => (
                    <option key={c.code} value={c.code}>
                      {c.name}
                    </option>
                  ))}
                </select>
              </label>

              <input
                type="text"
                placeholder="Código postal"
                value={postalCode}
                disabled={loading}
                onChange={(e) =>
                  setPostalCode(e.target.value)
                }
                className="w-full rounded-xl border border-gray-300 p-3 outline-none focus:border-black"
              />

              <div>
                <label className="mb-2 block text-sm font-medium text-gray-700">
                  Comentarios sobre el pedido (opcional)
                </label>

                <textarea
                  placeholder="Escribe aquí cualquier comentario sobre tu pedido..."
                  value={customerComments}
                  disabled={loading}
                  onChange={(e) =>
                    setCustomerComments(e.target.value)
                  }
                  rows={4}
                  className="w-full resize-none rounded-xl border border-gray-300 p-3 outline-none focus:border-black"
                />
              </div>
            </div>
          </div>

          <div className="rounded-3xl bg-white p-8 shadow-sm">
            <h2 className="mb-6 text-2xl font-bold">
              <T text="Resumen del pedido" />
            </h2>

            <div className="space-y-4">
              {cart.map((item) => (
                <div
                  key={item.id}
                  className="flex justify-between gap-4 border-b pb-3"
                >
                  <span>
                    {item.name} × {item.quantity}
                  </span>

                  <span className="font-medium">
                    {(item.price * item.quantity).toFixed(2)} €
                  </span>
                </div>
              ))}
            </div>

            <div className="mt-8 space-y-3 border-t pt-6">
              <div className="flex justify-between">
                <span>Subtotal</span>
                <span>{subtotal.toFixed(2)} €</span>
              </div>

              <div className="flex justify-between">
                <span><T text="Envío" /></span>

                <span>
                  {shipping === null ? "Por calcular" : shipping === 0
                    ? "Gratis"
                    : `${shipping.toFixed(2)} €`}
                </span>
              </div>

              <div className="flex justify-between pt-4 text-2xl font-bold">
                <span>Total</span>
                <span>{total === null ? "Por calcular" : `${total.toFixed(2)} €`}</span>
              </div>
            </div>

            {shippingError && (
              <p className="mt-4 text-sm text-red-600">
                {shippingError}
              </p>
            )}

            {hasPreviousPayment && (
              <div className="mt-6 rounded-xl border border-amber-300 bg-amber-50 p-4 text-sm text-amber-900">
                Tienes un intento de compra anterior. Comprueba su estado antes de iniciar otro. Si sigue pendiente, continuarás con los artículos y datos del pedido original.
              </div>
            )}

            <button
              type="button"
              onClick={() => hasPreviousPayment ? void continuePreviousPayment() : void handlePayment()}
              disabled={loading || (!hasPreviousPayment && (cart.length === 0 || loadingShipping || shipping === null))}
              className="mt-8 w-full rounded-full bg-black py-4 text-lg font-semibold text-white transition hover:bg-neutral-800 disabled:cursor-not-allowed disabled:opacity-50"
            >
              {loading
                ? "Preparando pago..."
                : hasPreviousPayment ? "Comprobar pago anterior" : "Pagar ahora"}
            </button>

            <p className="mt-4 text-center text-sm text-gray-500">
              Serás redirigida a Stripe para realizar el pago de forma
              segura.
            </p>

            <Link
              href="/cart"
              className="mt-4 block text-center text-gray-500 hover:text-black"
            >
              <T text="Volver al carrito" />
            </Link>
          </div>
        </div>
      </div>
    </main>
  );
}
