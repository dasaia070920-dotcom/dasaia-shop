
import { NextResponse } from "next/server";

export async function POST() {
  return NextResponse.json(
    {
      error: "Estamos mejorando nuestro sistema de pagos. Disculpa las molestias.",
    },
    { status: 503 }
  );
}
