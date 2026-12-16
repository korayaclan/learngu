import { connection } from "next/server";
import { errorResponse } from "@/lib/api-error";
import { deleteReading, getReading } from "@/lib/reading";

// Tamamlanmış ya da aktif bir okumayı kimliğiyle getir
export async function GET(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  await connection();
  try {
    const { id } = await params;
    return Response.json(await getReading(Number(id)));
  } catch (err) {
    return errorResponse(err);
  }
}

// Okuma oturumunu sil
export async function DELETE(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const { id } = await params;
    await deleteReading(Number(id));
    return Response.json({ ok: true });
  } catch (err) {
    return errorResponse(err);
  }
}
