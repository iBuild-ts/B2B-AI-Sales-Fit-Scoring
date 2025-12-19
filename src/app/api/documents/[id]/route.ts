import { NextResponse } from "next/server";

import { deleteObject, getSignedDownloadUrl, objectStorageEnabled } from "@/lib/object-storage";
import { prisma } from "@/lib/prisma";
import { getOrCreateCurrentUser } from "@/lib/current-user";

export const runtime = "nodejs";

export async function GET(
  _req: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const { id } = await params;
  const user = await getOrCreateCurrentUser();

  const doc = await prisma.document.findFirst({
    where: { id, userId: user.id },
    select: { filename: true, mimeType: true, storageKey: true },
  });

  if (!doc) return NextResponse.json({ error: "Not found" }, { status: 404 });

  try {
    if (objectStorageEnabled()) {
      const url = await getSignedDownloadUrl({ key: doc.storageKey });
      return NextResponse.redirect(url);
    }

    const { readFile } = await import("node:fs/promises");
    const path = await import("node:path");

    const absolutePath = path.join(
      process.cwd(),
      "storage",
      "uploads",
      doc.storageKey,
    );
    const buffer = await readFile(absolutePath);

    return new NextResponse(buffer, {
      headers: {
        "Content-Type": doc.mimeType,
        "Content-Disposition": `attachment; filename="${encodeURIComponent(doc.filename)}"`,
      },
    });
  } catch {
    return NextResponse.json({ error: "File missing" }, { status: 404 });
  }
}

export async function DELETE(
  _req: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const { id } = await params;
  const user = await getOrCreateCurrentUser();

  const doc = await prisma.document.findFirst({
    where: { id, userId: user.id },
    select: { storageKey: true },
  });

  if (!doc) return NextResponse.json({ ok: true });

  try {
    if (objectStorageEnabled()) {
      await deleteObject({ key: doc.storageKey });
    } else {
      const { unlink } = await import("node:fs/promises");
      const path = await import("node:path");
      const absolutePath = path.join(
        process.cwd(),
        "storage",
        "uploads",
        doc.storageKey,
      );
      await unlink(absolutePath);
    }
  } catch {
    // ignore
  }

  await prisma.document.delete({ where: { id } });

  return NextResponse.json({ ok: true });
}
