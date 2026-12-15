import { AIError } from "./ai";
import { getT } from "./i18n-server";
import { Prisma } from "./prisma-types";
import { UserError } from "@/lib/user-error";

export async function errorResponse(err: unknown) {
  console.error(err);
  const e = (await getT()).errors;
  let message = e.unexpected;
  let status = 500;

  if (err instanceof UserError) {
    message = e[err.key];
    status = err.status;
  } else if (err instanceof Prisma.PrismaClientKnownRequestError && err.code === "P2025") {
    message = e.notFound;
    status = 404;
  } else if (err instanceof AIError) {
    if (err.message && err.kind !== "config") {
      message = err.message;
    } else {
      message = { config: e.noApiKey, refusal: e.refusal, max_tokens: e.maxTokens, parse: e.parse }[err.kind];
    }
    status = err.kind === "config" ? 503 : 502;
  } else if (err instanceof Error) {
    message = err.message;
  }
  return Response.json({ error: message }, { status });
}

export async function userError(key: UserError["key"], status = 400) {
  return Response.json({ error: (await getT()).errors[key] }, { status });
}
