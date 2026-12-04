import { supabaseAdmin } from "@/lib/supabaseAdmin";
import { claimEmailAttempt } from "@/lib/claimEmailAttempt";

function escapeHtml(value: unknown) {
  return String(value ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#039;");
}

// ENVIAR CORREO DE CONFIRMACIÓN

export async function sendConfirmationEmail(orderId: string) {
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

  if (
    process.env.NEXT_PUBLIC_SUPABASE_URL?.replace(/\/+$/, "") !==
      "https://toztyoykztpofzlfnulb.supabase.co" ||
    !process.env.STRIPE_SECRET_KEY?.startsWith("sk_live_") ||
    !order.stripe_session_id?.startsWith("cs_live_") ||
    !order.checkout_request_id
  ) {
    throw new Error("Correo no autorizado para este entorno o pedido.");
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

  if (!(await claimEmailAttempt(orderId, "confirmation"))) return;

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
