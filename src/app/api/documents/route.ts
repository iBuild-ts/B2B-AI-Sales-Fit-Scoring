import { NextResponse } from "next/server";
import { z } from "zod";

import { computeEntitlements } from "@/lib/entitlements";
import { objectStorageEnabled, putObject } from "@/lib/object-storage";
import { prisma } from "@/lib/prisma";
import { getOrCreateCurrentUser } from "@/lib/current-user";

export const runtime = "nodejs";

export async function GET() {
  try {
    const user = await getOrCreateCurrentUser();
    const docs = await prisma.document.findMany({
      where: { userId: user.id },
      orderBy: { createdAt: "desc" },
      take: 50,
      select: {
        id: true,
        createdAt: true,
        filename: true,
        mimeType: true,
        byteSize: true,
      },
    });
    return NextResponse.json({ documents: docs });
  } catch {
    return NextResponse.json({ documents: [] });
  }
}

export async function POST(req: Request) {
  const user = await getOrCreateCurrentUser();

  const dbUser = await prisma.user.findUnique({
    where: { id: user.id },
    select: { stripeStatus: true },
  });
  const entitlements = computeEntitlements(dbUser?.stripeStatus ?? null);

  const docCount = await prisma.document.count({ where: { userId: user.id } });
  if (docCount >= entitlements.maxDocuments) {
    return NextResponse.json(
      {
        error: "Free tier document limit reached. Upgrade to upload more documents.",
        code: "LIMIT_DOCUMENTS",
        limits: { maxDocuments: entitlements.maxDocuments },
      },
      { status: 402 },
    );
  }

  const form = await req.formData();
  const file = form.get("file");
  if (!(file instanceof File)) {
    return NextResponse.json({ error: "Missing file" }, { status: 400 });
  }

  const meta = z
    .object({
      name: z.string().min(1),
      type: z.string().min(1),
      size: z.number().int().positive(),
    })
    .safeParse({ name: file.name, type: file.type, size: file.size });

  if (!meta.success) {
    return NextResponse.json({ error: "Invalid file" }, { status: 400 });
  }

  if (file.size > entitlements.maxUploadBytes) {
    return NextResponse.json(
      { error: `File too large (max ${entitlements.maxUploadBytes} bytes)` },
      { status: 413 },
    );
  }

  const mimeType = file.type;
  const isPdf = mimeType === "application/pdf";
  const isDocx =
    mimeType ===
      "application/vnd.openxmlformats-officedocument.wordprocessingml.document" ||
    file.name.toLowerCase().endsWith(".docx");

  if (!isPdf && !isDocx) {
    return NextResponse.json(
      { error: "Only PDF and DOCX are supported in MVP" },
      { status: 415 },
    );
  }

  const safeName = file.name.replace(/[^a-zA-Z0-9._-]/g, "_");
  const docId = crypto.randomUUID();
  const storageKey = `${user.id}/${docId}-${safeName}`;

  const arrayBuffer = await file.arrayBuffer();
  const buffer = Buffer.from(arrayBuffer);

  if (objectStorageEnabled()) {
    await putObject({
      key: storageKey,
      body: buffer,
      contentType: mimeType,
    });
  } else {
    const { mkdir, writeFile } = await import("node:fs/promises");
    const path = await import("node:path");

    const uploadRoot = path.join(process.cwd(), "storage", "uploads", user.id);
    await mkdir(uploadRoot, { recursive: true });

    const absolutePath = path.join(process.cwd(), "storage", "uploads", storageKey);
    await writeFile(absolutePath, buffer);
  }

  let extractedText: string | null = null;
  try {
    if (isPdf) {
      const pdfParseMod = await import("pdf-parse");
      const pdfParse = (
        (pdfParseMod as unknown as { default?: unknown }).default ?? pdfParseMod
      ) as (input: Buffer) => Promise<{ text?: string }>;
      const data = await pdfParse(buffer);
      extractedText = data.text?.slice(0, 200_000) ?? null;
    } else if (isDocx) {
      const mammoth = await import("mammoth");
      const res = await mammoth.extractRawText({ buffer });
      extractedText = res.value?.slice(0, 200_000) ?? null;
    }
  } catch {
    extractedText = null;
  }

  const created = await prisma.document.create({
    data: {
      id: docId,
      userId: user.id,
      filename: file.name,
      mimeType,
      byteSize: file.size,
      storageKey,
      extractedText: extractedText ?? undefined,
    },
    select: {
      id: true,
      createdAt: true,
      filename: true,
      mimeType: true,
      byteSize: true,
    },
  });

  return NextResponse.json({ document: created });
}
