import { NextResponse } from "next/server";
import Stripe from "stripe";
import { calculateShipping } from "@/lib/shipping";
import { supabaseAdmin } from "@/lib/supabaseAdmin";
import { createClient } from "@supabase/supabase-js";

export const runtime = "nodejs";

function cleanText(value: unknown) {
  return typeof value === "string" ? value.trim() : "";
}

export async function POST(request: Request) {
  try {
    // MANTENER LAS COMPRAS BLOQUEADAS DURANTE LAS PRUEBAS

    if (process.env.DASAIA_CHECKOUT_ENABLED !== "true") {
      return NextResponse.json(
        {
          error:
            "Estamos mejorando nuestro sistema de pagos.",
        },
        { status: 503 }
      );
    }

    const stripe = new Stripe(
      process.env.STRIPE_SECRET_KEY!
    );

    const body = await request.json();

    const country = cleanText(body.country).toUpperCase();

    if (country !== "ES") {
      return NextResponse.json(
        { error: "Destino no disponible actualmente." },
        { status: 400 }
      );
    }

    // IDENTIFICADOR ÚNICO DEL INTENTO DE COMPRA

    const checkoutRequestId = cleanText(
      body.checkoutRequestId
    ).toLowerCase();

    if (
      !/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/.test(
        checkoutRequestId
      )
    ) {
      return NextResponse.json(
        { error: "Identificador de compra no válido. Actualiza la página." },
        { status: 400 }
      );
    }

    const customerName = cleanText(body.customerName);
    const customerLastname = cleanText(body.customerLastname);
    const email = cleanText(body.email);
    const phone = cleanText(body.phone);
    const address = cleanText(body.address);
    const city = cleanText(body.city);
    const postalCode = cleanText(body.postalCode);
    const customerComments = cleanText(body.customerComments);
    const cart = body.cart;

    // VALIDAR DATOS DEL CLIENTE

    if (
      !customerName ||
      !email ||
      !address ||
      !city ||
      !postalCode
    ) {
      return NextResponse.json(
        { error: "Faltan datos obligatorios del pedido." },
        { status: 400 }
      );
    }

    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      return NextResponse.json(
        { error: "Introduce un correo electrónico válido." },
        { status: 400 }
      );
    }

    if (
      !Array.isArray(cart) ||
      cart.length === 0 ||
      cart.length > 99
    ) {
      return NextResponse.json(
        { error: "El carrito no es válido." },
        { status: 400 }
      );
    }

    // IDENTIFICAR AL CLIENTE

    let userId: string | null = null;

    const authHeader =
      request.headers.get("authorization");

    if (authHeader?.startsWith("Bearer ")) {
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

      userId = user.id;
    }

    // VALIDAR PRODUCTOS Y CANTIDADES

    const quantities = new Map<string, number>();

    for (const item of cart) {
      const productId = cleanText(item?.id).toLowerCase();
      const quantity = Number(item?.quantity);

      if (
        !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/.test(
          productId
        ) ||
        !Number.isSafeInteger(quantity) ||
        quantity <= 0 ||
        quantity > 999
      ) {
        return NextResponse.json(
          {
            error:
              "Hay productos o cantidades incorrectas.",
          },
          { status: 400 }
        );
      }

      const accumulated =
        (quantities.get(productId) || 0) + quantity;

      if (accumulated > 999) {
        return NextResponse.json(
          {
            error:
              "Cantidad de producto demasiado elevada.",
          },
          { status: 400 }
        );
      }

      quantities.set(productId, accumulated);
    }

    const productIds = Array.from(quantities.keys());

    // OBTENER PRECIOS REALES DE SUPABASE

    const { data: products, error: productsError } =
      await supabaseAdmin
        .from("products")
        .select("id, name, price, image, stock")
        .in("id", productIds);

    if (productsError || !products) {
      return NextResponse.json(
        {
          error: "No se pudieron comprobar los productos.",
        },
        { status: 500 }
      );
    }

    if (products.length !== productIds.length) {
      return NextResponse.json(
        {
          error: "Algún producto ya no está disponible.",
        },
        { status: 400 }
      );
    }

    const validatedItems = [];

    let subtotalCents = 0;

    for (const product of products) {
      const quantity =
        quantities.get(product.id) || 0;

      const stock = Number(product.stock);
      const price = Number(product.price);
      const priceCents = Math.round(price * 100);

      if (
        !Number.isSafeInteger(priceCents) ||
        priceCents <= 0 ||
        !Number.isSafeInteger(stock) ||
        !product.name ||
        quantity <= 0
      ) {
        return NextResponse.json(
          {
            error: "Hay un producto con datos incorrectos.",
          },
          { status: 400 }
        );
      }

      if (stock < quantity) {
        return NextResponse.json(
          {
            error:
              `No hay suficientes unidades de ${product.name}.`,
          },
          { status: 409 }
        );
      }

      subtotalCents += priceCents * quantity;

      validatedItems.push({
        product_id: product.id,
        product_name: product.name,
        image: product.image,
        quantity,
        price: priceCents / 100,
        priceCents,
      });
    }

    // CALCULAR GASTOS DE ENVÍO

    const { data: shippingCountry, error: shippingError } =
      await supabaseAdmin
        .from("shipping_countries")
        .select("*")
        .eq("code", country)
        .eq("enabled", true)
        .maybeSingle();

    if (shippingError || !shippingCountry) {
      return NextResponse.json(
        { error: "No hay una tarifa de envio disponible." },
        { status: 503 }
      );
    }

    const shippingCents = calculateShipping(
      subtotalCents,
      shippingCountry
    );

    const totalCents =
      subtotalCents + shippingCents;

    if (
      !Number.isSafeInteger(totalCents) ||
      totalCents <= 0
    ) {
      return NextResponse.json(
        { error: "El importe del pedido no es válido." },
        { status: 400 }
      );
    }

    if (
      !Number.isSafeInteger(body.expectedTotalCents) ||
      body.expectedTotalCents !== totalCents
    ) {
      return NextResponse.json(
        { error: "El importe ha cambiado. Recarga el carrito antes de pagar." },
        { status: 409 }
      );
    }

    const baseUrl = new URL(
      process.env.NEXT_PUBLIC_SITE_URL ||
        "https://dasaia.es"
    ).origin;

    const stripeExpiresAt =
      Math.floor(Date.now() / 1000) + 3600;

    const paymentExpiresAt = new Date(
      stripeExpiresAt * 1000
    ).toISOString();

    // CREAR PEDIDO

    const { data: order, error: orderError } =
      await supabaseAdmin
        .from("orders")
        .insert({
          checkout_request_id: checkoutRequestId,
          user_id: userId,
          customer_name: customerName,
          customer_lastname: customerLastname,
          email,
          phone,
          address,
          city,
          postal_code: postalCode,
          shipping_country: country,
          shipping_cents: shippingCents,
          customer_comments:
            customerComments || null,
          total: totalCents / 100,
          status: "Pago pendiente",
          payment_status: "pending",
          payment_expires_at: paymentExpiresAt,
        })
        .select("id")
        .single();

    if (orderError || !order) {
      // El índice único de Supabase impide que dos solicitudes
      // simultáneas creen pedidos con el mismo identificador.
      // No devolvemos datos ni enlaces de un pedido existente.
      if (orderError?.code === "23505") {
        return NextResponse.json(
          {
            code: "CHECKOUT_ALREADY_REQUESTED",
            error:
              "Este intento de compra ya se ha registrado. No vuelvas a pagar. Revisa tus pedidos o contacta con DASAIA si necesitas ayuda.",
          },
          { status: 409 }
        );
      }

      console.error(
        "Error creando pedido:",
        orderError
      );

      return NextResponse.json(
        { error: "No se pudo crear el pedido." },
        { status: 500 }
      );
    }

    // GUARDAR LOS ARTÍCULOS

    const orderItems = validatedItems.map(
      (item) => ({
        order_id: order.id,
        product_id: item.product_id,
        product_name: item.product_name,
        image: item.image,
        quantity: item.quantity,
        price: item.price,
      })
    );

    const { error: itemsError } =
      await supabaseAdmin
        .from("order_items")
        .insert(orderItems);

    if (itemsError) {
      console.error(
        "Error guardando productos:",
        itemsError
      );

      await supabaseAdmin
        .from("orders")
        .delete()
        .eq("id", order.id);

      return NextResponse.json(
        {
          error:
            "No se pudieron guardar los productos.",
        },
        { status: 500 }
      );
    }

    // RESERVAR STOCK DE FORMA SEGURA

    const {
      data: reservationResult,
      error: reservationError,
    } = await supabaseAdmin.rpc(
      "reserve_order_stock",
      {
        p_order_id: order.id,
      }
    );

    if (
      reservationError ||
      reservationResult !== "reserved"
    ) {
      console.error(
        "Error reservando stock:",
        reservationError
      );

      // Todavía no se ha creado ninguna sesión de Stripe.
      // Eliminar únicamente el pedido recién creado.

      const { error: cleanupError } =
        await supabaseAdmin
          .from("orders")
          .delete()
          .eq("id", order.id)
          .is("stripe_session_id", null);

      if (cleanupError) {
        console.error(
          "Error limpiando pedido:",
          cleanupError
        );
      }

      return NextResponse.json(
        {
          error:
            "No se pudo reservar el stock. Revisa las existencias de tu carrito.",
        },
        { status: 409 }
      );
    }

    // PREPARAR LOS PRODUCTOS PARA STRIPE

    const lineItems:
      Stripe.Checkout.SessionCreateParams.LineItem[] =
      validatedItems.map((item) => ({
        price_data: {
          currency: "eur",
          product_data: {
            name: item.product_name,
          },
          unit_amount: item.priceCents,
        },
        quantity: item.quantity,
      }));

    if (shippingCents > 0) {
      lineItems.push({
        price_data: {
          currency: "eur",
          product_data: {
            name: "Envío",
          },
          unit_amount: shippingCents,
        },
        quantity: 1,
      });
    }

    let session: Stripe.Checkout.Session | null = null;

    try {
      // CREAR SESIÓN DE PAGO

      session = await stripe.checkout.sessions.create(
        {
          mode: "payment",
          payment_method_types: ["card"],
          line_items: lineItems,
          customer_email: email,
          expires_at: stripeExpiresAt,

          success_url:
            `${baseUrl}/checkout/success?session_id={CHECKOUT_SESSION_ID}`,

          cancel_url:
            `${baseUrl}/checkout`,

          client_reference_id: order.id,

          metadata: {
            orderId: order.id,
          },

          payment_intent_data: {
            metadata: {
              orderId: order.id,
            },
          },
        },
        {
          idempotencyKey:
            `dasaia-checkout-${order.id}`,
        }
      );

      // ASOCIAR LA SESIÓN AL PEDIDO

      const {
        data: updatedOrder,
        error: updateError,
      } = await supabaseAdmin
        .from("orders")
        .update({
          stripe_session_id: session.id,
          payment_processing_error: null,
        })
        .eq("id", order.id)
        .select("id")
        .single();

      if (updateError || !updatedOrder) {
        throw new Error(
          "No se pudo guardar la sesión de Stripe."
        );
      }

      if (!session.url) {
        throw new Error(
          "Stripe no devolvió una URL de pago."
        );
      }

      return NextResponse.json({
        url: session.url,
        sessionId: session.id,
        orderId: order.id,
        paymentExpiresAt,
      });

    } catch (stripeError) {
      console.error(
        "Error preparando el pago:",
        stripeError
      );

      // REGISTRAR LA INCIDENCIA

      const { error: incidentError } =
        await supabaseAdmin
          .from("orders")
          .update({
            payment_processing_error:
              "Error preparando la sesión de pago.",

            ...(session?.id
              ? { stripe_session_id: session.id }
              : {}),
          })
          .eq("id", order.id)
          .eq("payment_status", "pending");

      if (incidentError) {
        console.error(
          "Error registrando incidencia:",
          incidentError
        );
      }

      // LIBERAR STOCK SOLO SI STRIPE CONFIRMA
      // QUE LA SESIÓN ESTÁ CADUCADA Y SIN PAGAR

      if (session?.id) {
        try {
          let currentSession =
            await stripe.checkout.sessions.retrieve(
              session.id
            );

          if (currentSession.status === "open") {
            currentSession =
              await stripe.checkout.sessions.expire(
                session.id
              );
          }

          if (
            currentSession.status === "expired" &&
            currentSession.payment_status === "unpaid"
          ) {
            const { error: releaseError } =
              await supabaseAdmin.rpc(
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
            }
          }
        } catch (cleanupError) {
          console.error(
            "Error comprobando la sesión:",
            cleanupError
          );
        }
      }

      // Si no conocemos el estado real de Stripe,
      // conservamos la reserva para su revisión.

      return NextResponse.json(
        {
          error:
            "No se pudo preparar el pago. Contacta con DASAIA si necesitas ayuda.",
        },
        { status: 500 }
      );
    }

  } catch (error) {
    console.error("Error en checkout:", error);

    return NextResponse.json(
      {
        error:
          "Error interno al procesar el pedido.",
      },
      { status: 500 }
    );
  }
}
