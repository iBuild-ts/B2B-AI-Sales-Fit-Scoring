import { NextResponse } from "next/server";

import { getOrCreateCurrentUser } from "@/lib/current-user";
import { computeEntitlements } from "@/lib/entitlements";
import { prisma } from "@/lib/prisma";

export const runtime = "nodejs";

export async function GET() {
  try {
    const user = await getOrCreateCurrentUser();
    const dbUser = await prisma.user.findUnique({
      where: { id: user.id },
      select: {
        id: true,
        email: true,
        stripeStatus: true,
        stripeCurrentPeriodEnd: true,
      },
    });

    const entitlements = computeEntitlements(dbUser?.stripeStatus ?? null);

    return NextResponse.json({
      id: dbUser?.id ?? user.id,
      email: dbUser?.email ?? user.email,
      stripeStatus: dbUser?.stripeStatus ?? null,
      stripeCurrentPeriodEnd: dbUser?.stripeCurrentPeriodEnd ?? null,
      isPremium: entitlements.isPremium,
      limits: {
        maxScoreRunsPerDay: entitlements.maxScoreRunsPerDay,
        maxDocuments: entitlements.maxDocuments,
        maxUploadBytes: entitlements.maxUploadBytes,
      },
      config: {
        stripe: {
          secretKey: Boolean(process.env.STRIPE_SECRET_KEY),
          priceId: Boolean(process.env.STRIPE_PRICE_ID),
          webhookSecret: Boolean(process.env.STRIPE_WEBHOOK_SECRET),
        },
        openai: {
          apiKey: Boolean(process.env.OPENAI_API_KEY),
        },
      },
    });
  } catch {
    return NextResponse.json(
      {
        id: null,
        email: null,
        stripeStatus: null,
        stripeCurrentPeriodEnd: null,
        isPremium: false,
        limits: {
          maxScoreRunsPerDay: 10,
          maxDocuments: 5,
          maxUploadBytes: 2 * 1024 * 1024,
        },
        config: {
          stripe: { secretKey: false, priceId: false, webhookSecret: false },
          openai: { apiKey: false },
        },
      },
      { status: 200 },
    );
  }
}
