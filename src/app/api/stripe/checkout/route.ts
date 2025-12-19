import { NextResponse } from "next/server";

import { prisma } from "@/lib/prisma";
import { getOrCreateCurrentUser } from "@/lib/current-user";
import { stripe } from "@/lib/stripe";

export const runtime = "nodejs";

export async function POST(req: Request) {
  if (!process.env.STRIPE_SECRET_KEY) {
    return NextResponse.json(
      { error: "Missing STRIPE_SECRET_KEY" },
      { status: 500 },
    );
  }
  if (!process.env.STRIPE_PRICE_ID) {
    return NextResponse.json(
      { error: "Missing STRIPE_PRICE_ID" },
      { status: 500 },
    );
  }

  const user = await getOrCreateCurrentUser();
  const appUrl = process.env.NEXTAUTH_URL || "http://localhost:3000";

  const body = await req.json().catch(() => ({}));
  const returnPath =
    typeof body === "object" && body && "returnPath" in body
      ? String((body as { returnPath: unknown }).returnPath)
      : "/";

  const dbUser = await prisma.user.findUnique({
    where: { id: user.id },
    select: { stripeCustomerId: true, email: true },
  });

  let customerId = dbUser?.stripeCustomerId || null;
  if (!customerId) {
    const customer = await stripe.customers.create({
      email: dbUser?.email || user.email,
      metadata: { userId: user.id },
    });
    customerId = customer.id;

    await prisma.user.update({
      where: { id: user.id },
      data: { stripeCustomerId: customerId },
    });
  }

  const session = await stripe.checkout.sessions.create({
    mode: "subscription",
    customer: customerId,
    line_items: [{ price: process.env.STRIPE_PRICE_ID, quantity: 1 }],
    allow_promotion_codes: true,
    success_url: `${appUrl}${returnPath}?checkout=success`,
    cancel_url: `${appUrl}${returnPath}?checkout=cancel`,
  });

  return NextResponse.json({ url: session.url });
}
