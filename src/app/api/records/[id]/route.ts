import { NextResponse } from "next/server";
import { requireAdminApiSession } from "@/lib/auth";
import { getClientIpFromRequest, logAuditEvent } from "@/lib/audit";
import { prisma } from "@/lib/prisma";
import { editRecordSchema } from "@/lib/validation";

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const auth = await requireAdminApiSession();
  if (auth.errorResponse) return auth.errorResponse;

  const { id } = await context.params;
  const ip = getClientIpFromRequest(request);

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON payload." }, { status: 400 });
  }

  const parsed = editRecordSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? "Invalid record update." },
      { status: 400 }
    );
  }

  const existing = await prisma.qcLog.findUnique({ where: { id } });
  if (!existing) {
    return NextResponse.json({ error: "Record not found." }, { status: 404 });
  }

  const inTime = new Date(parsed.data.inTime);
  if (Number.isNaN(inTime.getTime())) {
    return NextResponse.json({ error: "Invalid In Time." }, { status: 400 });
  }

  let outTime: Date | null = null;
  if (parsed.data.outTime && parsed.data.outTime.length > 0) {
    outTime = new Date(parsed.data.outTime);
    if (Number.isNaN(outTime.getTime())) {
      return NextResponse.json({ error: "Invalid Out Time." }, { status: 400 });
    }
    if (outTime.getTime() < inTime.getTime()) {
      return NextResponse.json(
        { error: "Out Time cannot be earlier than In Time." },
        { status: 400 }
      );
    }
  }

  const cleanRemarks =
    parsed.data.remarks && parsed.data.remarks.length > 0
      ? parsed.data.remarks
      : null;

  const updated = await prisma.qcLog.update({
    where: { id },
    data: {
      employeeName: parsed.data.employeeName,
      date: parsed.data.date,
      inTime,
      outTime,
      remarks: cleanRemarks,
    },
  });

  await logAuditEvent({
    userId: auth.session.userId,
    action: "RECORD_EDITED",
    targetId: updated.id,
    details: `Edited ${updated.regNumber} (${updated.date}): Name "${existing.employeeName}" -> "${updated.employeeName}", In ${existing.inTime.toISOString()} -> ${updated.inTime.toISOString()}, Out ${existing.outTime?.toISOString() ?? "open"} -> ${updated.outTime?.toISOString() ?? "open"}, Remarks "${existing.remarks ?? ""}" -> "${updated.remarks ?? ""}".`,
    ipAddress: ip,
  });

  return NextResponse.json({ record: updated });
}

export async function DELETE(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const auth = await requireAdminApiSession();
  if (auth.errorResponse) return auth.errorResponse;

  const { id } = await context.params;
  const ip = getClientIpFromRequest(request);

  const existing = await prisma.qcLog.findUnique({ where: { id } });
  if (!existing) {
    return NextResponse.json({ error: "Record not found." }, { status: 404 });
  }

  await prisma.qcLog.delete({ where: { id } });

  await logAuditEvent({
    userId: auth.session.userId,
    action: "RECORD_DELETED",
    targetId: id,
    details: `Deleted QC log for ${existing.regNumber} (${existing.employeeName}) on ${existing.date} (In: ${existing.inTime.toISOString()}, Out: ${existing.outTime?.toISOString() ?? "open"}).`,
    ipAddress: ip,
  });

  return NextResponse.json({ ok: true });
}
