import { connection } from "next/server";
import { errorResponse } from "@/lib/api-error";
import { deleteLesson, getLesson } from "@/lib/lesson";

// Tamamlanmış ya da aktif bir dersi kimliğiyle getir
export async function GET(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  await connection();
  try {
    const { id } = await params;
    return Response.json(await getLesson(Number(id)));
  } catch (err) {
    return errorResponse(err);
  }
}

// Dersi listeden sil
export async function DELETE(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const { id } = await params;
    await deleteLesson(Number(id));
    return Response.json({ ok: true });
  } catch (err) {
    return errorResponse(err);
  }
}
