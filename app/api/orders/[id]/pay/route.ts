
import { NextResponse } from "next/server";
import Stripe from "stripe";
import { createClient } from "@supabase/supabase-js";
import { supabaseAdmin } from "@/lib/supabaseAdmin";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(
  request: Request,
  context: {
    params: Promise<{ id: string }>;
  }
) {
  try {
    // MANTENER LOS PAGOS BLOQUEADOS DURANTE LAS PRUEBAS

    if (process.env.DASAIA_CHECKOUT_ENABLED !== "true") {
      return NextResponse.json(
        {
          error:
            "Estamos mejorando nuestro sistema de pagos.",
        },
        { status: 503 }
      );
    }

    const stripeSecret = process.env.STRIPE_SECRET_KEY;

    if (!stripeSecret) {
      return NextResponse.json(
        { error: "Falta configuración de Stripe." },
        { status: 500 }
      );
    }

    const stripe = new Stripe(stripeSecret);

    const { id } = await context.params;

    // COMPROBAR LA SESIÓN DEL CLIENTE

    const authHeader =
      request.headers.get("authorization");

    if (!authHeader?.startsWith("Bearer ")) {
      return NextResponse.json(
        { error: "Debes iniciar sesión." },
        { status: 401 }
      );
    }

    const accessToken = authHeader.substring(7);

    const supabaseAuth = createClient(
      process.env.NEXT_PUBLIC_SUPABASE_URL!,
      process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!
    );

    const {
      data: { user },
      error: userError,
    } = await supabaseAuth.auth.getUser(accessToken);

    if (userError || !user) {
      return NextResponse.json(
        {
          error:
            "Tu sesión ha caducado. Inicia sesión de nuevo.",
        },
        { status: 401 }
      );
    }

    // BUSCAR EL PEDIDO DEL CLIENTE

    const { data: order, error: orderError } =
      await supabaseAdmin
        .from("orders")
        .select(
          "id, user_id, status, payment_status, payment_expires_at, stripe_session_id, total, stock_processed_at"
        )
        .eq("id", id)
        .eq("user_id", user.id)
        .single();

    if (orderError || !order) {
      return NextResponse.json(
        {
          error: "No se ha encontrado el pedido.",
        },
        { status: 404 }
      );
    }

    // IMPEDIR PAGOS DUPLICADOS

    if (
      order.payment_status === "paid" ||
      order.stock_processed_at
    ) {
      return NextResponse.json(
        {
          error: "Este pedido ya está pagado.",
        },
        { status: 409 }
      );
    }

    if (
      order.payment_status !== "pending" ||
      order.status !== "Pago pendiente"
    ) {
      return NextResponse.json(
        {
          error:
            "Este pedido ya no admite pagos.",
        },
        { status: 400 }
      );
    }

    if (!order.stripe_session_id) {
      return NextResponse.json(
        {
          error:
            "No existe una sesión de pago válida.",
        },
        { status: 400 }
      );
    }

    // COMPROBAR EL ENTORNO DE STRIPE

    const expectedLiveMode =
      stripeSecret.startsWith("sk_live_");

    const expectedPrefix = expectedLiveMode
      ? "cs_live_"
      : "cs_test_";

    if (
      !order.stripe_session_id.startsWith(expectedPrefix)
    ) {
      return NextResponse.json(
        {
          error:
            "Este pedido pertenece a otro entorno de pago.",
        },
        { status: 400 }
      );
    }

    // CONSULTAR EL ESTADO REAL EN STRIPE

    const session =
      await stripe.checkout.sessions.retrieve(
        order.stripe_session_id
      );

    if (
      session.livemode !== expectedLiveMode ||
      session.mode !== "payment" ||
      session.metadata?.orderId !== order.id ||
      session.currency !== "eur" ||
      session.amount_total !==
        Math.round(Number(order.total) * 100)
    ) {
      return NextResponse.json(
        {
          error:
            "Los datos del pago no coinciden.",
        },
        { status: 409 }
      );
    }

    // COMPROBAR SI EL PAGO YA SE HA REALIZADO

    if (session.payment_status === "paid") {
      return NextResponse.json(
        {
          error:
            "Tu pago ya se ha recibido. Estamos confirmando el pedido.",
        },
        { status: 409 }
      );
    }

    // LIBERAR LAS RESERVAS SI STRIPE CONFIRMA
    // QUE EL PAGO HA CADUCADO SIN REALIZARSE

    if (
      session.status === "expired" &&
      session.payment_status === "unpaid"
    ) {
      const {
        data: releaseResult,
        error: releaseError,
      } = await supabaseAdmin.rpc(
        "release_order_stock",
        {
          p_order_id: order.id,
          p_session_id: session.id,
        }
      );

      if (releaseError) {
        console.error(
          "Error liberando reservas:",
          releaseError
        );

        await supabaseAdmin
          .from("orders")
          .update({
            payment_processing_error:
              releaseError.message,
          })
          .eq("id", order.id)
          .eq("stripe_session_id", session.id)
          .eq("payment_status", "pending")
          .is("stock_processed_at", null);

        return NextResponse.json(
          {
            error:
              "No se pudo actualizar el pedido caducado. Contacta con DASAIA.",
          },
          { status: 500 }
        );
      }

      if (releaseResult === "already_paid") {
        return NextResponse.json(
          {
            error:
              "Este pedido ya está pagado.",
          },
          { status: 409 }
        );
      }

      if (
        releaseResult !== "released" &&
        releaseResult !== "already_expired"
      ) {
        throw new Error(
          "Resultado de liberación inesperado."
        );
      }

      return NextResponse.json(
        {
          error:
            "El tiempo para completar el pago ha terminado.",
        },
        { status: 400 }
      );
    }

    // SOLO PERMITIR SESIONES ABIERTAS

    if (
      session.status !== "open" ||
      session.payment_status !== "unpaid" ||
      !session.url ||
      session.expires_at <=
        Math.floor(Date.now() / 1000)
    ) {
      return NextResponse.json(
        {
          error:
            "Este pago ya no está disponible.",
        },
        { status: 400 }
      );
    }

    // COMPROBAR LOS ARTÍCULOS DEL PEDIDO

    const {
      data: items,
      error: itemsError,
    } = await supabaseAdmin
      .from("order_items")
      .select("product_id, quantity")
      .eq("order_id", order.id);

    if (itemsError || !items || items.length === 0) {
      throw new Error(
        "No se pudieron comprobar los artículos."
      );
    }

    const quantities = new Map<string, number>();

    for (const item of items) {
      if (
        !item.product_id ||
        !Number.isSafeInteger(Number(item.quantity)) ||
        Number(item.quantity) <= 0
      ) {
        throw new Error(
          "El pedido contiene artículos incorrectos."
        );
      }

      quantities.set(
        item.product_id,
        (quantities.get(item.product_id) || 0) +
          Number(item.quantity)
      );
    }

    // COMPROBAR LAS RESERVAS DE EXISTENCIAS

    const {
      data: reservations,
      error: reservationsError,
    } = await supabaseAdmin
      .from("stock_reservations")
      .select(
        "product_id, quantity, status, expires_at"
      )
      .eq("order_id", order.id)
      .eq("status", "active");

    if (reservationsError || !reservations) {
      throw new Error(
        "No se pudieron comprobar las reservas."
      );
    }

    const validReservations =
      reservations.length === quantities.size &&
      reservations.every(
        (reservation) =>
          quantities.get(reservation.product_id) ===
            Number(reservation.quantity) &&
          new Date(reservation.expires_at).getTime() >
            Date.now()
      );

    if (!validReservations) {
      return NextResponse.json(
        {
          error:
            "Las existencias de este pedido necesitan una revisión. Contacta con DASAIA antes de pagar.",
        },
        { status: 409 }
      );
    }

    // CONTINUAR CON LA MISMA SESIÓN DE PAGO

    return NextResponse.json(
      {
        url: session.url,
      },
      {
        headers: {
          "Cache-Control": "no-store",
        },
      }
    );

  } catch (error) {
    console.error(
      "ERROR CONTINUANDO EL PAGO:",
      error
    );

    return NextResponse.json(
      {
        error:
          "No se ha podido continuar con el pago.",
      },
      { status: 500 }
    );
  }
}
