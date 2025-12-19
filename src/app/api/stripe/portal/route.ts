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

  if (!dbUser?.stripeCustomerId) {
    return NextResponse.json(
      { error: "No Stripe customer yet. Create a subscription first." },
      { status: 400 },
    );
  }

  const portal = await stripe.billingPortal.sessions.create({
    customer: dbUser.stripeCustomerId,
    return_url: `${appUrl}${returnPath}`,
  });

  return NextResponse.json({ url: portal.url });
}
