import { NextResponse } from "next/server";
import Stripe from "stripe";
import { supabaseAdmin } from "@/lib/supabaseAdmin";

export const runtime = "nodejs";

function escapeHtml(value: unknown) {
  return String(value ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#039;");
}

// ENVIAR CORREO DE CONFIRMACIÓN

async function sendConfirmationEmail(orderId: string) {
  const { data: order, error: orderError } =
    await supabaseAdmin
      .from("orders")
      .select("*")
      .eq("id", orderId)
      .single();

  if (orderError || !order) {
    throw new Error("No se pudo consultar el pedido.");
  }

  if (
    order.payment_status !== "paid" ||
    !order.stock_processed_at
  ) {
    return;
  }

  if (order.confirmation_email_sent_at) {
    return;
  }

  const resendApiKey = process.env.RESEND_API_KEY;

  if (!resendApiKey) {
    throw new Error("Falta RESEND_API_KEY.");
  }

  if (!order.email) {
    throw new Error("El pedido no tiene correo electrónico.");
  }

  const { data: items, error: itemsError } =
    await supabaseAdmin
      .from("order_items")
      .select("product_name, quantity, price")
      .eq("order_id", orderId)
      .order("id");

  if (itemsError || !items) {
    throw new Error("No se pudieron consultar los productos.");
  }

  const customerFullName = escapeHtml(
    `${order.customer_name || ""} ${order.customer_lastname || ""}`.trim()
  );

  const itemsHtml = items
    .map(
      (item) => `
        <tr>
          <td style="padding:12px 0;border-bottom:1px solid #eee;">
            ${escapeHtml(item.product_name)}
          </td>

          <td style="padding:12px;text-align:center;border-bottom:1px solid #eee;">
            ${Number(item.quantity)}
          </td>

          <td style="padding:12px 0;text-align:right;border-bottom:1px solid #eee;">
            ${(Number(item.price) * Number(item.quantity)).toFixed(2)} €
          </td>
        </tr>
      `
    )
    .join("");

  const emailHtml = `
    <div style="font-family:Arial,Helvetica,sans-serif;background:#faf9f7;padding:30px 15px;">

      <div style="max-width:650px;margin:auto;background:#fff;padding:35px;border:1px solid #e8e8e8;">

        <div style="text-align:center;margin-bottom:30px;">

          <h1 style="font-size:30px;letter-spacing:4px;color:#111;">
            DASAIA
          </h1>

          <p style="color:#aa9065;">
            Elegancia para cada día
          </p>

        </div>

        <h2 style="font-size:24px;color:#111;">
          ¡Gracias por tu compra!
        </h2>

        <p style="font-size:16px;color:#444;">
          Hola ${customerFullName},
        </p>

        <p style="font-size:16px;color:#444;line-height:1.6;">
          Hemos recibido correctamente tu pedido y tu pago
          ha sido confirmado. Ya estamos preparando tu compra.
        </p>

        <div style="background:#faf9f7;padding:20px;margin:25px 0;">

          <p>
            <strong>Número de pedido:</strong>
            ${escapeHtml(order.id)}
          </p>

          <p>
            <strong>Total pagado:</strong>
            ${Number(order.total).toFixed(2)} €
          </p>

        </div>

        <h3>Productos</h3>

        <table style="width:100%;border-collapse:collapse;color:#444;">

          <thead>
            <tr>
              <th style="text-align:left;">
                Producto
              </th>

              <th style="text-align:center;">
                Cantidad
              </th>

              <th style="text-align:right;">
                Precio
              </th>
            </tr>
          </thead>

          <tbody>
            ${itemsHtml}
          </tbody>

        </table>

        <h3 style="margin-top:30px;">
          Dirección de entrega
        </h3>

        <p style="color:#555;line-height:1.6;">
          ${escapeHtml(order.address)}<br />
          ${escapeHtml(order.postal_code)}
          ${escapeHtml(order.city)}
        </p>

        <p style="color:#555;line-height:1.6;">
          Te avisaremos cuando tu pedido avance en el proceso
          de preparación y envío.
        </p>

        <div style="text-align:center;margin-top:30px;">

          <a href="https://dasaia.es"
             style="display:inline-block;background:#111;color:#fff;padding:15px 25px;text-decoration:none;">
            Visitar DASAIA
          </a>

        </div>

        <div style="border-top:1px solid #ddd;margin-top:35px;padding-top:20px;text-align:center;">

          <p style="font-size:13px;color:#999;">
            DASAIA · Moda, belleza y elegancia
          </p>

        </div>

      </div>

    </div>
  `;

  const response = await fetch(
    "https://api.resend.com/emails",
    {
      method: "POST",
      headers: {
        "Content-Type": "application/json",

        Authorization: `Bearer ${resendApiKey}`,

        "Idempotency-Key":
          `dasaia-confirmation-${orderId}`,
      },

      body: JSON.stringify({
        from: "DASAIA <pedidos@dasaia.es>",
        to: [order.email],

        subject:
          `Confirmación de tu pedido DASAIA #${orderId}`,

        html: emailHtml,
      }),
    }
  );

  if (!response.ok) {
    throw new Error(
      `Resend devolvió el error ${response.status}.`
    );
  }

  const { error: updateError } =
    await supabaseAdmin
      .from("orders")
      .update({
        confirmation_email_sent_at:
          new Date().toISOString(),

        confirmation_email_error: null,
      })
      .eq("id", orderId);

  if (updateError) {
    throw new Error(
      "Correo enviado, pero no se pudo registrar el envío."
    );
  }
}

// RECIBIR EVENTOS DE STRIPE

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
