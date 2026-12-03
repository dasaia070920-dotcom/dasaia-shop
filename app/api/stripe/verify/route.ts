
import { NextResponse } from "next/server";
import Stripe from "stripe";
import { supabaseAdmin } from "@/lib/supabaseAdmin";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

function respond(
  data: Record<string, unknown>,
  status = 200
) {
  return NextResponse.json(data, {
    status,
    headers: {
      "Cache-Control": "no-store",
    },
  });
}

export async function GET(request: Request) {
  try {
    const { searchParams } = new URL(request.url);

    const sessionId = searchParams.get("session_id");

    if (
      !sessionId ||
      sessionId.length > 255 ||
      !/^cs_(test|live)_[a-zA-Z0-9]+$/.test(sessionId)
    ) {
      return respond(
        { status: "invalid" },
        400
      );
    }

    const stripeSecret = process.env.STRIPE_SECRET_KEY;

    if (!stripeSecret) {
      return respond(
        { status: "error" },
        500
      );
    }

    const expectedLiveMode =
      stripeSecret.startsWith("sk_live_");

    const expectedPrefix = expectedLiveMode
      ? "cs_live_"
      : "cs_test_";

    if (!sessionId.startsWith(expectedPrefix)) {
      return respond(
        { status: "invalid" },
        400
      );
    }

    const stripe = new Stripe(stripeSecret);

    // COMPROBAR EL PAGO DIRECTAMENTE EN STRIPE

    const session =
      await stripe.checkout.sessions.retrieve(sessionId);

    const orderId = session.metadata?.orderId;

    if (
      !orderId ||
      session.livemode !== expectedLiveMode ||
      session.mode !== "payment" ||
      session.currency !== "eur"
    ) {
      return respond(
        { status: "invalid" },
        400
      );
    }

    // COMPROBAR EL PEDIDO EN SUPABASE

    const { data: order, error: orderError } =
      await supabaseAdmin
        .from("orders")
        .select(
          "id, total, payment_status, stripe_session_id, stock_processed_at, payment_processing_error, checkout_request_id"
        )
        .eq("id", orderId)
        .eq("stripe_session_id", sessionId)
        .single();

    if (orderError || !order) {
      return respond(
        { status: "invalid" },
        404
      );
    }

    // VERIFICAR EL IMPORTE

    if (
      session.amount_total !==
      Math.round(Number(order.total) * 100)
    ) {
      return respond(
        { status: "review" },
        409
      );
    }

    // COMPROBAR SI EL PAGO HA CADUCADO

    if (
      session.status === "expired" &&
      session.payment_status === "unpaid"
    ) {
      if (
        order.payment_status === "paid" ||
        order.stock_processed_at
      ) {
        return respond(
          { status: "review" },
          409
        );
      }

      const {
        data: result,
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
          "Error liberando reserva:",
          releaseError
        );

        return respond(
          { status: "review" },
          500
        );
      }

      if (
        result !== "released" &&
        result !== "already_expired"
      ) {
        return respond(
          { status: "review" },
          409
        );
      }

      return respond({
        status: "expired",
        verified: false,
        sessionId: session.id,
      });
    }

    // COMPROBAR SI EL PAGO SE HA COMPLETADO

    if (
      session.status === "complete" &&
      session.payment_status === "paid"
    ) {
      if (
        order.payment_status === "paid" &&
        order.stock_processed_at
      ) {
        return respond({
          status: "paid",
          verified: true,
          sessionId: session.id,
        });
      }

      if (order.payment_processing_error) {
        return respond({
          status: "review",
          verified: true,
        });
      }

      // STRIPE HA RECIBIDO EL PAGO, PERO
      // EL WEBHOOK TODAVÍA ESTÁ PROCESÁNDOLO

      return respond({
        status: "processing",
        verified: true,
      });
    }

    // COMPROBAR SI LA SESIÓN SIGUE ABIERTA

    if (
      session.status === "open" &&
      session.payment_status === "unpaid"
    ) {
      return respond({
        status: "pending",
        verified: false,
        sessionId: session.id,
      });
    }

    return respond({
      status: "review",
      verified: false,
    });

  } catch (error) {
    console.error(
      "ERROR VERIFICANDO PAGO:",
      error
    );

    return respond(
      { status: "error" },
      500
    );
  }
}
