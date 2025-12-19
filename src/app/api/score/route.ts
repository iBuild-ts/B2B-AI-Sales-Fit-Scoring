import { NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { z } from "zod";

import { authOptions } from "@/lib/auth";
import { computeEntitlements } from "@/lib/entitlements";
import { prisma } from "@/lib/prisma";

export const runtime = "nodejs";

const scoreRequestSchema = z.object({
  myCompany: z.object({
    name: z.string().min(1),
    notes: z.string().optional(),
  }),
  targetCompany: z.object({
    name: z.string().min(1),
    notes: z.string().optional(),
  }),
  refinementNotes: z.string().optional(),
  documentIds: z.array(z.string().min(1)).max(10).optional(),
});

const scoreResponseSchema = z.object({
  score: z.number().int().min(0).max(100),
  summary: z.string().min(1),
  factors: z
    .array(
      z.object({
        name: z.string().min(1),
        weight: z.number().min(0).max(1),
        value: z.number().min(0).max(1),
        explanation: z.string().min(1),
      }),
    )
    .min(1)
    .max(10),
});

function buildMockScore(input: z.infer<typeof scoreRequestSchema>) {
  const base = 50;
  const bonus = Math.min(30, input.targetCompany.name.length);
  const penalty = input.refinementNotes ? 0 : 5;
  const score = Math.max(0, Math.min(100, base + bonus - penalty));

  return {
    score,
    summary: `Mock score for ${input.targetCompany.name} vs ${input.myCompany.name}.`,
    factors: [
      {
        name: "Target clarity",
        weight: 0.35,
        value: Math.min(1, input.targetCompany.name.length / 20),
        explanation: "Longer target name treated as higher confidence in this mock.",
      },
      {
        name: "Notes provided",
        weight: 0.25,
        value: input.targetCompany.notes || input.myCompany.notes ? 0.8 : 0.2,
        explanation: "Providing notes improves context.",
      },
      {
        name: "Refinement",
        weight: 0.4,
        value: input.refinementNotes ? 0.9 : 0.5,
        explanation: "Refinement notes improve specificity.",
      },
    ],
  };
}

async function buildAiScore(input: z.infer<typeof scoreRequestSchema>) {
  const apiKey = process.env.OPENAI_API_KEY;
  if (!apiKey) return null;

  const model = process.env.OPENAI_MODEL || "gpt-4o-mini";
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 15000);

  try {
    let docsBlock = "";
    if (input.documentIds?.length) {
      try {
        const session = await getServerSession(authOptions);
        const sessionEmail = session?.user?.email?.toLowerCase().trim();
        const user = await prisma.user.upsert({
          where: { email: sessionEmail || "demo@local" },
          update: {},
          create: { email: sessionEmail || "demo@local" },
          select: { id: true },
        });

        const docs = await prisma.document.findMany({
          where: { userId: user.id, id: { in: input.documentIds } },
          select: { filename: true, extractedText: true },
          take: 10,
        });

        const joined = docs
          .map((d: { filename: string; extractedText: string | null }) => {
            const text = (d.extractedText || "").trim();
            if (!text) return null;
            return `--- ${d.filename} ---\n${text.slice(0, 20_000)}`;
          })
          .filter(Boolean)
          .join("\n\n");

        docsBlock = joined ? `\n\nDocument context (private uploads):\n${joined}` : "";
      } catch {
        docsBlock = "";
      }
    }

    const prompt = {
      myCompany: input.myCompany,
      targetCompany: input.targetCompany,
      refinementNotes: input.refinementNotes || null,
      documentContext: input.documentIds?.length
        ? "Provided separately"
        : "None",
    };

    const res = await fetch("https://api.openai.com/v1/chat/completions", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${apiKey}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        model,
        temperature: 0.2,
        response_format: { type: "json_object" },
        messages: [
          {
            role: "system",
            content:
              "You are a B2B sales research assistant. Produce an explainable fit score for a target company relative to the user's company. Output must be valid JSON only.",
          },
          {
            role: "user",
            content:
              "Return JSON with keys: score (0-100 integer), summary (string), factors (array of 3-7 objects: name, weight 0-1, value 0-1, explanation). Weights should roughly sum to 1. Keep explanations concise and actionable. Input:\n" +
              JSON.stringify(prompt) + docsBlock,
          },
        ],
      }),
      signal: controller.signal,
    });

    if (!res.ok) return null;

    const payload = (await res.json()) as unknown;
    const content =
      payload &&
      typeof payload === "object" &&
      "choices" in payload &&
      Array.isArray((payload as { choices: unknown }).choices) &&
      (payload as { choices: Array<{ message?: { content?: unknown } }> }).choices[0]
        ?.message?.content
        ? String(
            (payload as { choices: Array<{ message?: { content?: unknown } }> })
              .choices[0].message?.content,
          )
        : null;

    if (!content) return null;

    const parsedJson = JSON.parse(content) as unknown;
    const validated = scoreResponseSchema.safeParse(parsedJson);
    if (!validated.success) return null;

    return validated.data;
  } catch {
    return null;
  } finally {
    clearTimeout(timeout);
  }
}

export async function POST(req: Request) {
  const body = await req.json().catch(() => null);
  const parsed = scoreRequestSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Invalid request", issues: parsed.error.issues },
      { status: 400 },
    );
  }

  const ai = await buildAiScore(parsed.data);
  const result = ai ?? buildMockScore(parsed.data);

  try {
    const session = await getServerSession(authOptions);
    const sessionEmail = session?.user?.email?.toLowerCase().trim();

    const user = await prisma.user.upsert({
      where: { email: sessionEmail || "demo@local" },
      update: {},
      create: { email: sessionEmail || "demo@local" },
      select: { id: true, stripeStatus: true },
    });

    const entitlements = computeEntitlements(user.stripeStatus ?? null);
    const startOfDay = new Date();
    startOfDay.setHours(0, 0, 0, 0);

    const runsToday = await prisma.scoreRun.count({
      where: { userId: user.id, createdAt: { gte: startOfDay } },
    });

    if (runsToday >= entitlements.maxScoreRunsPerDay) {
      return NextResponse.json(
        {
          error: "Free tier limit reached. Upgrade to continue scoring.",
          code: "LIMIT_SCORE_RUNS",
          limits: {
            maxScoreRunsPerDay: entitlements.maxScoreRunsPerDay,
          },
        },
        { status: 402 },
      );
    }

    await prisma.scoreRun.create({
      data: {
        userId: user.id,
        myCompanyName: parsed.data.myCompany.name,
        myCompanyNotes: parsed.data.myCompany.notes,
        targetCompanyName: parsed.data.targetCompany.name,
        targetCompanyNotes: parsed.data.targetCompany.notes,
        refinementNotes: parsed.data.refinementNotes,
        score: result.score,
        explanationJson: {
          summary: result.summary,
          factors: result.factors,
        },
      },
      select: { id: true },
    });
  } catch {
    // Ignore DB persistence errors for now (DB may not be configured yet).
  }

  return NextResponse.json({
    score: result.score,
    explanation: {
      summary: result.summary,
      factors: result.factors,
    },
  });
}
