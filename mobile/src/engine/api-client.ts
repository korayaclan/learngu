import { handleLocalApi } from "./api-router";

/**
 * Mobil API istemcisi: window.fetch'e hiç bağımlı olmadan doğrudan cihaz içi
 * Learngu motorunu (handleLocalApi) çağırır.
 */
export async function api<T>(url: string, init?: RequestInit): Promise<T> {
  const res = await handleLocalApi(url, {
    ...init,
    headers: { "Content-Type": "application/json", ...init?.headers },
  });
  const data = (await res.json().catch(() => ({}))) as { error?: string };
  if (!res.ok) throw new Error(data.error ?? `İstek başarısız (${res.status})`);
  return data as T;
}
