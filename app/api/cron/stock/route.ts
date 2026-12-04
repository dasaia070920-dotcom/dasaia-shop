import { sendConfirmationEmail } from "@/lib/sendConfirmationEmail";

import { NextResponse } from "next/server";
import Stripe from "stripe";
import { supabaseAdmin } from "@/lib/supabaseAdmin";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  try {
    const cronSecret = process.env.CRON_SECRET;
    const stripeSecret = process.env.STRIPE_SECRET_KEY;

    if (!cronSecret || !stripeSecret) {
      return NextResponse.json(
        { error: "Falta configuración." },
        { status: 500 }
      );
    }

    if (
      request.headers.get("authorization") !==
      `Bearer ${cronSecret}`
    ) {
      return NextResponse.json(
        { error: "Acceso no autorizado." },
        { status: 401 }
      );
    }

    const liveMode = stripeSecret.startsWith("sk_live_");

    const expectedUrl = liveMode
      ? "https://toztyoykztpofzlfnulb.supabase.co"
      : "https://knbbqfslitkqvhwwfeop.supabase.co";

    if (
      process.env.NEXT_PUBLIC_SUPABASE_URL?.replace(/\/+$/, "") !==
      expectedUrl
    ) {
      return NextResponse.json(
        { error: "Entorno incorrecto." },
        { status: 500 }
      );
    }

    const stripe = new Stripe(stripeSecret);

    const { data: orders, error: ordersError } =
      await supabaseAdmin.rpc("get_expired_reservations");

    if (ordersError || !orders) {
      throw new Error("No se pudieron consultar las reservas.");
    }

    let released = 0;
    let paid = 0;
    let recovered = 0;
    let review = 0;
    let errors = 0;

    for (const order of orders) {
      try {
        const { data: current, error: currentError } =
          await supabaseAdmin
            .from("orders")
            .select(
              "id, created_at, total, payment_status, stripe_session_id, stock_processed_at, payment_expires_at"
            )
            .eq("id", order.order_id)
            .single();

        if (currentError || !current) {
          throw new Error("Pedido no encontrado.");
        }

        let session: Stripe.Checkout.Session;

        if (current.stripe_session_id) {
          session = await stripe.checkout.sessions.retrieve(
            current.stripe_session_id
          );
        } else {
          const created = Math.floor(
            new Date(current.created_at).getTime() / 1000
          );

          const expires = Math.ceil(
            new Date(current.payment_expires_at).getTime() / 1000
          );

          if (!Number.isFinite(created) ||
              !Number.isFinite(expires)) {
            throw new Error("Fechas incorrectas.");
          }

          const matches: Stripe.Checkout.Session[] = [];

          for await (const candidate of
            stripe.checkout.sessions.list({
              limit: 100,
              created: {
                gte: created - 120,
                lte: expires + 120,
              },
            })
          ) {
            if (
              candidate.metadata?.orderId === current.id &&
              candidate.client_reference_id === current.id
            ) {
              matches.push(candidate);
            }

            if (matches.length > 1) break;
          }

          if (matches.length !== 1) {
            review++;

            await supabaseAdmin
              .from("orders")
              .update({
                payment_processing_error:
                  "No se pudo identificar una sesión única de Stripe.",
              })
              .eq("id", current.id)
              .eq("payment_status", "pending");

            continue;
          }

          session = await stripe.checkout.sessions.retrieve(
            matches[0].id
          );
        }

        if (
          session.livemode !== liveMode ||
          session.metadata?.orderId !== current.id ||
          session.client_reference_id !== current.id ||
          session.mode !== "payment" ||
          session.currency !== "eur" ||
          session.amount_total !==
            Math.round(Number(current.total) * 100)
        ) {
          throw new Error("Los datos del pago no coinciden.");
        }

        if (!current.stripe_session_id) {
          const { data: linked, error: linkError } =
            await supabaseAdmin
              .from("orders")
              .update({
                stripe_session_id: session.id,
              })
              .eq("id", current.id)
              .eq("payment_status", "pending")
              .is("stripe_session_id", null)
              .select("id")
              .maybeSingle();

          if (linkError || !linked) {
            throw new Error("No se pudo recuperar la sesión.");
          }

          recovered++;
        }

        if (
          session.status === "complete" &&
          session.payment_status === "paid"
        ) {
          const paymentIntentId =
            typeof session.payment_intent === "string"
              ? session.payment_intent
              : session.payment_intent?.id;

          if (!paymentIntentId) {
            throw new Error("Falta identificador de pago.");
          }

          const { data: result, error: processError } =
            await supabaseAdmin.rpc("process_paid_order", {
              p_order_id: current.id,
              p_session_id: session.id,
              p_payment_intent_id: paymentIntentId,
              p_amount_total: session.amount_total,
            });

          if (
            processError ||
            !["processed", "already_processed"].includes(result)
          ) {
            throw new Error("No se pudo recuperar el pago.");
          }

          if (liveMode) {
            try {
              await sendConfirmationEmail(current.id);
            } catch (emailError) {
              await supabaseAdmin
                .from("orders")
                .update({
                  confirmation_email_error:
                    emailError instanceof Error
                      ? emailError.message
                      : "Error enviando correo recuperado.",
                })
                .eq("id", current.id)
                .is("confirmation_email_sent_at", null);

              throw emailError;
            }
          }

          paid++;
          continue;
        }

        if (
          session.status === "expired" &&
          session.payment_status === "unpaid"
        ) {
          const { data: result, error: releaseError } =
            await supabaseAdmin.rpc("release_order_stock", {
              p_order_id: current.id,
              p_session_id: session.id,
            });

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
            : "Error de recuperación.";

        console.error(
          "Error recuperando pedido:",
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

    let emailsRetried = 0;
    let emailErrors = 0;
    if (liveMode) {
      const cutoff = new Date(Date.now() - 23 * 3600000).toISOString();
      const { error: staleError } = await supabaseAdmin.from("orders")
        .update({ confirmation_email_error: "Revisar correo en Resend: ventana de reintento agotada." })
        .eq("payment_status", "paid")
        .like("stripe_session_id", "cs_live_%")
        .not("checkout_request_id", "is", null)
        .not("stock_processed_at", "is", null)
        .is("confirmation_email_sent_at", null)
        .lt("confirmation_email_started_at", cutoff);
      if (staleError) emailErrors++;
      const { data: pendingEmails, error: pendingError } = await supabaseAdmin.from("orders")
        .select("id")
        .eq("payment_status", "paid")
        .like("stripe_session_id", "cs_live_%")
        .not("checkout_request_id", "is", null)
        .not("stock_processed_at", "is", null)
        .is("confirmation_email_sent_at", null)
        .or(`confirmation_email_started_at.is.null,confirmation_email_started_at.gte.${cutoff}`)
        .order("stock_processed_at", { ascending: true })
        .limit(20);
      if (pendingError) emailErrors++;
      for (const order of pendingEmails ?? []) {
        try {
          await sendConfirmationEmail(order.id);
          emailsRetried++;
        } catch (error) {
          emailErrors++;
          await supabaseAdmin.from("orders").update({
            confirmation_email_error: error instanceof Error ? error.message : "Error de correo."
          }).eq("id", order.id).is("confirmation_email_sent_at", null);
        }
      }
    }

    return NextResponse.json(
      {
        success: errors === 0 && emailErrors === 0,
        emailsRetried,
        emailErrors,
        checked: orders.length,
        released,
        paid,
        recovered,
        review,
        errors,
        checkedAt: new Date().toISOString(),
      },
      {
        status: errors > 0 || emailErrors > 0 ? 500 : 200,
        headers: {
          "Cache-Control": "no-store",
        },
      }
    );
  } catch (error) {
    console.error("ERROR MANTENIMIENTO:", error);

    return NextResponse.json(
      { error: "No se pudo completar el mantenimiento." },
      { status: 500 }
    );
  }
}
