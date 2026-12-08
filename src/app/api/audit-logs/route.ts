import { Prisma } from "@prisma/client";
import { NextResponse } from "next/server";
import { requireAdminApiSession } from "@/lib/auth";
import { prisma } from "@/lib/prisma";

export async function GET(request: Request) {
  const auth = await requireAdminApiSession();
  if (auth.errorResponse) return auth.errorResponse;

  const { searchParams } = new URL(request.url);
  const action = searchParams.get("action")?.trim() ?? "";
  const q = searchParams.get("q")?.trim() ?? "";

  const where: Prisma.AuditLogWhereInput = {};

  if (action && action !== "ALL") {
    where.action = action;
  }

  if (q) {
    where.OR = [
      { details: { contains: q } },
      { targetId: { contains: q } },
      { ipAddress: { contains: q } },
      { action: { contains: q } },
    ];
  }

  const logs = await prisma.auditLog.findMany({
    where,
    include: {
      user: {
        select: { username: true },
      },
    },
    orderBy: { createdAt: "desc" },
    take: 200,
  });

  return NextResponse.json({ logs });
}
