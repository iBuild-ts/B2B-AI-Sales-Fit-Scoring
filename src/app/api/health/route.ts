import { NextResponse } from "next/server";

import { prisma } from "@/lib/prisma";
import { objectStorageEnabled } from "@/lib/object-storage";

export const runtime = "nodejs";

export async function GET() {
  const checks: Record<string, unknown> = {
    config: {
      databaseUrl: Boolean(process.env.DATABASE_URL),
      nextAuth: {
        url: Boolean(process.env.NEXTAUTH_URL),
        secret: Boolean(process.env.NEXTAUTH_SECRET),
      },
      googleOAuth: {
        clientId: Boolean(process.env.GOOGLE_CLIENT_ID),
        clientSecret: Boolean(process.env.GOOGLE_CLIENT_SECRET),
      },
      stripe: {
        secretKey: Boolean(process.env.STRIPE_SECRET_KEY),
        priceId: Boolean(process.env.STRIPE_PRICE_ID),
        webhookSecret: Boolean(process.env.STRIPE_WEBHOOK_SECRET),
      },
      openai: {
        apiKey: Boolean(process.env.OPENAI_API_KEY),
      },
      uploads: {
        enabled: objectStorageEnabled(),
        bucket: Boolean(process.env.UPLOADS_BUCKET),
        endpoint: Boolean(process.env.UPLOADS_ENDPOINT),
        accessKeyId: Boolean(process.env.UPLOADS_ACCESS_KEY_ID),
        secretAccessKey: Boolean(process.env.UPLOADS_SECRET_ACCESS_KEY),
      },
    },
  };

  let dbOk = false;
  let dbError: string | null = null;
  try {
    await prisma.$queryRaw`SELECT 1`;
    dbOk = true;
  } catch (e) {
    dbOk = false;
    if (process.env.NODE_ENV !== "production") {
      dbError = e instanceof Error ? e.message : String(e);
    }
  }

  return NextResponse.json({
    ok: dbOk,
    db: { ok: dbOk, error: dbError },
    ...checks,
  });
}
