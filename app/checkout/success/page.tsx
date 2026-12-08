"use client";

import { T } from "@/app/components/Language";


import { Suspense, useEffect, useRef, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { useCart } from "@/app/context/CartContext";

const CHECKOUT_STORAGE_KEY = "dasaia_checkout_request_id";
const SESSION_KEY = "dasaia_checkout_session";

type PaymentStatus =
  | "loading"
  | "paid"
  | "processing"
  | "pending"
  | "expired"
  | "review"
  | "invalid"
  | "error";

function CheckoutSuccessContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { clearCart } = useCart();

  const sessionId = searchParams.get("session_id");

  const [status, setStatus] =
    useState<PaymentStatus>("loading");

  const [checking, setChecking] = useState(true);

  const cartCleared = useRef<string | null>(null);
  const clearCartRef = useRef(clearCart);

  useEffect(() => {
    clearCartRef.current = clearCart;
  }, [clearCart]);

  useEffect(() => {
    if (!sessionId) {
      setStatus("invalid");
      setChecking(false);
      return;
    }

    let active = true;
    let attempts = 0;
    let timer: ReturnType<typeof setTimeout>;
    let controller: AbortController;

    function clearMatchingCheckout(
      verifiedSessionId: string,
      clearProducts: boolean
    ) {
      try {
        const raw = sessionStorage.getItem(SESSION_KEY);

        const requestId = sessionStorage.getItem(
          CHECKOUT_STORAGE_KEY
        );

        if (!raw || !requestId) {
          return;
        }

        const saved = JSON.parse(raw);

        // COMPROBAR QUE ES LA MISMA COMPRA

        if (
          !saved ||
          saved.sessionId !== verifiedSessionId ||
          saved.requestId !== requestId
        ) {
          return;
        }

        // SOLO VACIAR EL CARRITO SI EL PAGO
        // CORRESPONDE A LA SESIÓN GUARDADA

        if (
          clearProducts &&
          cartCleared.current !== verifiedSessionId
        ) {
          clearCartRef.current();
          cartCleared.current = verifiedSessionId;
        }

        sessionStorage.removeItem(SESSION_KEY);

        sessionStorage.removeItem(
          CHECKOUT_STORAGE_KEY
        );

      } catch (error) {
        console.error(
          "Error limpiando la sesión de compra:",
          error
        );
      }
    }

    async function verifyPayment() {
      if (!active) return;

      attempts++;

      controller = new AbortController();

      try {
        const response = await fetch(
          `/api/stripe/verify?session_id=${encodeURIComponent(
            sessionId!
          )}`,
          {
            cache: "no-store",
            signal: controller.signal,
          }
        );

        const data = await response.json();

        if (!active) return;

        // PAGO CONFIRMADO CORRECTAMENTE

        if (
          response.ok &&
          data.status === "paid" &&
          data.verified === true &&
          data.sessionId === sessionId
        ) {
          setStatus("paid");
          setChecking(false);

          clearMatchingCheckout(
            data.sessionId,
            true
          );

          return;
        }

        // PAGO CADUCADO SIN REALIZARSE

        if (
          response.ok &&
          data.status === "expired" &&
          data.sessionId === sessionId
        ) {
          setStatus("expired");
          setChecking(false);

          // PERMITIR UNA NUEVA COMPRA
          // SIN ELIMINAR LOS PRODUCTOS DEL CARRITO

          clearMatchingCheckout(
            data.sessionId,
            false
          );

          return;
        }

        // PAGO RECIBIDO Y PENDIENTE DE PROCESAR

        if (
          response.ok &&
          data.status === "processing" &&
          data.verified === true
        ) {
          setStatus("processing");

          if (attempts < 15) {
            timer = setTimeout(
              verifyPayment,
              3000
            );
          } else {
            setChecking(false);
          }

          return;
        }

        if (
          data.status === "pending" ||
          data.status === "review" ||
          data.status === "invalid"
        ) {
          setStatus(data.status);
        } else {
          setStatus("error");
        }

        setChecking(false);

      } catch {
        if (!active) return;

        setStatus("error");
        setChecking(false);
      }
    }

    setStatus("loading");
    setChecking(true);

    verifyPayment();

    return () => {
      active = false;
      clearTimeout(timer);
      controller?.abort();
    };

  }, [sessionId]);

  const messages = {
    loading: {
      icon: "…",
      title: "Comprobando tu pago",
      description:
        "Estamos verificando tu compra de forma segura.",
      detail:
        "Por favor, no vuelvas a realizar el pago.",
    },

    paid: {
      icon: "✓",
      title: "¡Pago realizado correctamente!",
      description:
        "Gracias por tu compra en DASAIA. Hemos recibido tu pago correctamente.",
      detail:
        "Tu pedido está confirmado. Recibirás la información en tu correo electrónico.",
    },

    processing: {
      icon: "…",
      title: "Estamos preparando tu confirmación",
      description:
        "Hemos recibido tu pago y estamos procesando tu pedido.",
      detail:
        "No necesitas volver a pagar.",
    },

    pending: {
      icon: "!",
      title: "Pago pendiente",
      description:
        "Todavía no hemos recibido la confirmación del pago.",
      detail:
        "Consulta el estado de tu pedido antes de volver a pagar.",
    },

    expired: {
      icon: "!",
      title: "Sesión de pago caducada",
      description:
        "El tiempo disponible para completar el pago ha terminado.",
      detail:
        "Puedes volver al carrito para realizar una nueva compra.",
    },

    review: {
      icon: "!",
      title: "Tu pedido necesita una revisión",
      description:
        "No hemos podido completar la confirmación automática de tu pedido.",
      detail:
        "No realices otro pago. Contacta con DASAIA para comprobar tu compra.",
    },

    invalid: {
      icon: "!",
      title: "No se ha encontrado el pago",
      description:
        "No hay una sesión de pago válida asociada a esta página.",
      detail:
        "Puedes volver a la tienda o consultar tus pedidos.",
    },

    error: {
      icon: "!",
      title: "No hemos podido verificar tu pago",
      description:
        "Ha ocurrido un problema durante la comprobación.",
      detail:
        "No vuelvas a pagar hasta comprobar el estado de tu pedido.",
    },
  };

  const message = messages[status];

  return (
    <main className="min-h-screen bg-[#faf9f7] px-6 py-32">
      <div className="mx-auto max-w-2xl rounded-3xl bg-white p-10 text-center shadow-sm">

        <p className="mb-8 text-2xl font-semibold tracking-[0.3em]">
          DASAIA
        </p>

        <div
          className={`mx-auto flex h-20 w-20 items-center justify-center rounded-full text-4xl ${
            status === "paid"
              ? "bg-green-100 text-green-700"
              : status === "loading" ||
                status === "processing"
              ? "bg-neutral-100 text-neutral-600"
              : "bg-amber-100 text-amber-700"
          }`}
        >
          {message.icon}
        </div>

        <h1 className="mt-8 text-4xl font-bold">
          {message.title}
        </h1>

        <p className="mt-5 text-lg leading-8 text-gray-600">
          {message.description}
        </p>

        <p className="mt-3 text-gray-500">
          {message.detail}
        </p>

        {checking && (
          <p className="mt-6 animate-pulse text-sm text-gray-400">
            Verificando pedido...
          </p>
        )}

        {!checking &&
          (status === "processing" ||
            status === "error" ||
            status === "pending") && (
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="mt-8 rounded-full border border-black px-8 py-4 font-semibold transition hover:bg-gray-100"
            >
              Comprobar de nuevo
            </button>
          )}

        {status === "expired" && (
          <button
            type="button"
            onClick={() => router.push("/cart")}
            className="mt-8 rounded-full bg-black px-8 py-4 font-semibold text-white transition hover:bg-neutral-800"
          >
            <T text="Volver al carrito" />
          </button>
        )}

        <div className="mt-10 flex flex-wrap justify-center gap-4">

          <button
            type="button"
            onClick={() => router.push("/")}
            className="rounded-full bg-black px-8 py-4 font-semibold text-white transition hover:bg-neutral-800"
          >
            Volver a DASAIA
          </button>

          <button
            type="button"
            onClick={() => router.push("/account/orders")}
            className="rounded-full border border-gray-300 px-8 py-4 font-semibold transition hover:bg-gray-100"
          >
            <T text="Mis pedidos" />
          </button>

        </div>

        <p className="mt-12 text-sm text-[#aa9065]">
          Elegancia para cada día
        </p>

      </div>
    </main>
  );
}

export default function CheckoutSuccessPage() {
  return (
    <Suspense
      fallback={
        <main className="min-h-screen bg-[#faf9f7] px-6 py-32 text-center">
          Comprobando tu pedido...
        </main>
      }
    >
      <CheckoutSuccessContent />
    </Suspense>
  );
}
