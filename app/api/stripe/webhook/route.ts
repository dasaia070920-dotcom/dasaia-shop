import { sendConfirmationEmail } from "@/lib/sendConfirmationEmail";
import { NextResponse } from "next/server";
import Stripe from "stripe";
import { supabaseAdmin } from "@/lib/supabaseAdmin";

export const runtime = "nodejs";

export async function POST(request: Request) {
  const stripeSecret =
    process.env.STRIPE_SECRET_KEY;

  const webhookSecret =
    process.env.STRIPE_WEBHOOK_SECRET;

  if (!stripeSecret || !webhookSecret) {
    return NextResponse.json(
      {
        error: "Falta configuración de Stripe.",
      },
      { status: 500 }
    );
  }

  const stripe = new Stripe(stripeSecret);

  const signature =
    request.headers.get("stripe-signature");

  if (!signature) {
    return NextResponse.json(
      {
        error: "Falta la firma de Stripe.",
      },
      { status: 400 }
    );
  }

  let event: Stripe.Event;

  try {
    const body = await request.text();

    event = stripe.webhooks.constructEvent(
      body,
      signature,
      webhookSecret
    );

  } catch {
    return NextResponse.json(
      {
        error: "Firma del webhook incorrecta.",
      },
      { status: 400 }
    );
  }

  try {
    const expectedLiveMode =
      stripeSecret.startsWith("sk_live_");

    if (event.livemode !== expectedLiveMode) {
      return NextResponse.json(
        {
          error: "Entorno de Stripe incorrecto.",
        },
        { status: 400 }
      );
    }

    // Impedir que eventos de prueba modifiquen la tienda real
    // y que eventos reales modifiquen la base de datos de pruebas.
    const expectedSupabaseUrl = expectedLiveMode
      ? "https://toztyoykztpofzlfnulb.supabase.co"
      : "https://knbbqfslitkqvhwwfeop.supabase.co";

    if (
      process.env.NEXT_PUBLIC_SUPABASE_URL?.replace(/\/+$/, "") !==
      expectedSupabaseUrl
    ) {
      console.error("Entorno de Supabase incompatible con Stripe.");
      return NextResponse.json(
        { error: "Entorno de Supabase incorrecto." },
        { status: 500 }
      );
    }

    console.log(
      "EVENTO STRIPE:",
      event.type,
      event.id
    );

    // CONFIRMAR PAGOS Y CONSUMIR RESERVAS

    if (
      event.type === "checkout.session.completed" ||
      event.type === "checkout.session.async_payment_succeeded"
    ) {
      const eventSession =
        event.data.object as Stripe.Checkout.Session;

      const session =
        await stripe.checkout.sessions.retrieve(
          eventSession.id
        );

      if (
        session.mode !== "payment" ||
        session.status !== "complete" ||
        session.payment_status !== "paid"
      ) {
        return NextResponse.json({
          received: true,
          processed: false,
        });
      }

      const orderId =
        session.metadata?.orderId;

      if (
        !orderId ||
        session.currency !== "eur" ||
        session.amount_total === null
      ) {
        throw new Error(
          "Datos del pago incorrectos."
        );
      }

      const paymentIntentId =
        typeof session.payment_intent === "string"
          ? session.payment_intent
          : session.payment_intent?.id;

      if (!paymentIntentId) {
        throw new Error(
          "Falta el identificador del pago."
        );
      }

      // CONFIRMAR PAGO Y DESCONTAR STOCK
      // DENTRO DE UNA MISMA TRANSACCIÓN

      const {
        data: result,
        error: processError,
      } = await supabaseAdmin.rpc(
        "process_paid_order",
        {
          p_order_id: orderId,

          p_session_id: session.id,

          p_payment_intent_id:
            paymentIntentId,

          p_amount_total:
            session.amount_total,
        }
      );

      if (processError) {
        console.error(
          "Error procesando pedido pagado:",
          orderId,
          processError
        );

        await supabaseAdmin
          .from("orders")
          .update({
            payment_processing_error:
              processError.message,
          })
          .eq("id", orderId)
          .eq("stripe_session_id", session.id)
          .is("stock_processed_at", null);

        return NextResponse.json(
          {
            error:
              "Pago recibido, pendiente de revisión.",
          },
          { status: 500 }
        );
      }

      if (
        result !== "processed" &&
        result !== "already_processed"
      ) {
        throw new Error(
          "Resultado de procesamiento inesperado."
        );
      }

      await supabaseAdmin
        .from("orders")
        .update({
          payment_processing_error: null,
        })
        .eq("id", orderId)
        .eq("stripe_session_id", session.id)
        .not("stock_processed_at", "is", null);

      // ENVIAR EMAIL DE CONFIRMACIÓN

      // Los pagos de prueba nunca deben enviar correos reales.
      // Solo omitir el envío en la base de datos aislada de pruebas.
      if (!event.livemode) {
        console.log("PRUEBA: correo de confirmación omitido.", orderId);

        return NextResponse.json({
          received: true,
          processed: true,
          emailSkipped: true,
        });
      }

      try {
        await sendConfirmationEmail(orderId);

      } catch (emailError) {
        const message =
          emailError instanceof Error
            ? emailError.message
            : "Error enviando correo.";

        console.error(
          "Error enviando confirmación:",
          orderId,
          message
        );

        await supabaseAdmin
          .from("orders")
          .update({
            confirmation_email_error: message,
          })
          .eq("id", orderId)
          .is("confirmation_email_sent_at", null);

        return NextResponse.json(
          {
            error:
              "Pedido procesado. Correo pendiente.",
          },
          { status: 500 }
        );
      }

      return NextResponse.json({
        received: true,
        processed: true,
      });
    }

    // LIBERAR RESERVAS DE PAGOS CADUCADOS

    if (event.type === "checkout.session.expired") {
      const eventSession =
        event.data.object as Stripe.Checkout.Session;

      const session =
        await stripe.checkout.sessions.retrieve(
          eventSession.id
        );

      const orderId =
        session.metadata?.orderId;

      if (!orderId) {
        return NextResponse.json({
          received: true,
        });
      }

      // SOLO LIBERAR SI STRIPE CONFIRMA
      // QUE LA SESIÓN HA CADUCADO SIN PAGAR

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
            p_order_id: orderId,

            p_session_id: session.id,
          }
        );

        if (releaseError) {
          console.error(
            "Error liberando reservas:",
            orderId,
            releaseError
          );

          await supabaseAdmin
            .from("orders")
            .update({
              payment_processing_error:
                releaseError.message,
            })
            .eq("id", orderId)
            .eq("stripe_session_id", session.id)
            .eq("payment_status", "pending")
            .is("stock_processed_at", null);

          return NextResponse.json(
            {
              error:
                "No se pudieron liberar las reservas.",
            },
            { status: 500 }
          );
        }

        if (
          result !== "released" &&
          result !== "already_expired" &&
          result !== "already_paid"
        ) {
          throw new Error(
            "Resultado de liberación inesperado."
          );
        }

        console.log(
          "RESULTADO LIBERACIÓN:",
          orderId,
          result
        );

        return NextResponse.json({
          received: true,
          reservationResult: result,
        });
      }
    }

    return NextResponse.json({
      received: true,
    });

  } catch (error) {
    console.error(
      "ERROR WEBHOOK STRIPE:",
      error
    );

    return NextResponse.json(
      {
        error:
          "Error procesando el evento de Stripe.",
      },
      { status: 500 }
    );
  }
}
