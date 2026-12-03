
import { NextResponse } from "next/server";

export async function GET() {
  return NextResponse.json(
    {
      error: "Estamos mejorando nuestro sistema de pagos. Inténtalo más tarde.",
    },
    { status: 503 }
  );
}
