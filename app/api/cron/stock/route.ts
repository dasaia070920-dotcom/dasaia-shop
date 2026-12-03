
import { NextResponse } from "next/server";
import Stripe from "stripe";
import { supabaseAdmin } from "@/lib/supabaseAdmin";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  try {
    // PROTEGER LA API DE MANTENIMIENTO

    const cronSecret = process.env.CRON_SECRET;

    if (!cronSecret) {
      return NextResponse.json(
        { error: "Falta CRON_SECRET." },
        { status: 500 }
      );
    }

    const authorization =
      request.headers.get("authorization");

    if (authorization !== `Bearer ${cronSecret}`) {
      return NextResponse.json(
        { error: "Acceso no autorizado." },
        { status: 401 }
      );
    }

    const stripeSecret =
      process.env.STRIPE_SECRET_KEY;

    if (!stripeSecret) {
      return NextResponse.json(
        { error: "Falta configuración de Stripe." },
        { status: 500 }
      );
    }

    const stripe = new Stripe(stripeSecret);

    // BUSCAR RESERVAS CADUCADAS

    const {
      data: orders,
      error: ordersError,
    } = await supabaseAdmin.rpc(
      "get_expired_reservations"
    );

    if (ordersError || !orders) {
      throw new Error(
        "No se pudieron consultar las reservas."
      );
    }

    let released = 0;
    let paid = 0;
    let review = 0;
    let errors = 0;

    const expectedPrefix =
      stripeSecret.startsWith("sk_live_")
        ? "cs_live_"
        : "cs_test_";

    for (const order of orders) {
      try {
        // NO LIBERAR RESERVAS SIN VERIFICAR EL PAGO

        if (
          !order.stripe_session_id ||
          !order.stripe_session_id.startsWith(
            expectedPrefix
          )
        ) {
          review++;

          await supabaseAdmin
            .from("orders")
            .update({
              payment_processing_error:
                "Reserva pendiente de revisión de la sesión de Stripe.",
            })
            .eq("id", order.order_id)
            .eq("payment_status", "pending");

          continue;
        }

        // COMPROBAR LA SESIÓN DIRECTAMENTE EN STRIPE

        const session =
          await stripe.checkout.sessions.retrieve(
            order.stripe_session_id
          );

        if (
          session.metadata?.orderId !== order.order_id ||
          session.mode !== "payment" ||
          session.currency !== "eur"
        ) {
          throw new Error(
            "Los datos de la sesión no coinciden."
          );
        }

        // SI EL CLIENTE HA PAGADO, NO LIBERAR SU RESERVA

        if (session.payment_status === "paid") {
          paid++;

          await supabaseAdmin
            .from("orders")
            .update({
              payment_processing_error:
                "Pago recibido en Stripe. Revisar confirmación del pedido.",
            })
            .eq("id", order.order_id)
            .is("stock_processed_at", null);

          continue;
        }

        // LIBERAR SOLO SESIONES CADUCADAS Y SIN PAGAR

        if (
          session.status === "expired" &&
          session.payment_status === "unpaid"
        ) {
          const {
            data: result,
            error: releaseError,
          } = await supabaseAdmin.rpc(
            "release_order_stock",
            {
              p_order_id: order.order_id,
              p_session_id: session.id,
            }
          );

          if (releaseError) {
            throw new Error(releaseError.message);
          }

          if (result === "released") {
            released++;
          } else if (result === "already_paid") {
            paid++;
          } else if (result !== "already_expired") {
            review++;
          }

          continue;
        }

        review++;

      } catch (error) {
        errors++;

        const message =
          error instanceof Error
            ? error.message
            : "Error revisando la reserva.";

        console.error(
          "Error revisando reserva:",
          order.order_id,
          message
        );

        await supabaseAdmin
          .from("orders")
          .update({
            payment_processing_error: message,
          })
          .eq("id", order.order_id)
          .eq("payment_status", "pending")
          .is("stock_processed_at", null);
      }
    }

    return NextResponse.json(
      {
        success: errors === 0,
        checked: orders.length,
        released,
        paid,
        review,
        errors,
        checkedAt: new Date().toISOString(),
      },
      {
        status: errors > 0 ? 500 : 200,
        headers: {
          "Cache-Control": "no-store",
        },
      }
    );

  } catch (error) {
    console.error(
      "ERROR MANTENIMIENTO DE STOCK:",
      error
    );

    return NextResponse.json(
      {
        error:
          "No se pudo completar el mantenimiento.",
      },
      { status: 500 }
    );
  }
}