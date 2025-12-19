import { NextResponse } from "next/server";

import { getServerSession } from "next-auth";

import { authOptions } from "@/lib/auth";
import { prisma } from "@/lib/prisma";

export async function GET() {
  try {
    const session = await getServerSession(authOptions);
    const sessionEmail = session?.user?.email?.toLowerCase().trim();

    const user = await prisma.user.upsert({
      where: { email: sessionEmail || "demo@local" },
      update: {},
      create: { email: sessionEmail || "demo@local" },
      select: { id: true },
    });

    const runs = await prisma.scoreRun.findMany({
      where: { userId: user.id },
      orderBy: { createdAt: "desc" },
      take: 20,
      select: {
        id: true,
        createdAt: true,
        myCompanyName: true,
        targetCompanyName: true,
        refinementNotes: true,
        score: true,
        explanationJson: true,
      },
    });

    return NextResponse.json({ runs });
  } catch {
    return NextResponse.json({ runs: [] });
  }
}
