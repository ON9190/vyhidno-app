"use client";

export class ApiError extends Error {
  constructor(
    public status: number,
    public code: string,
    message: string,
    public field?: string
  ) {
    super(message);
  }
}

/** Мутації: JSON + same-origin (браузер сам додає Origin, сервер його перевіряє). */
export async function api<T = unknown>(path: string, body?: unknown, method = "POST"): Promise<T> {
  let res: Response;
  try {
    res = await fetch(path, {
      method,
      credentials: "same-origin",
      headers: body !== undefined ? { "Content-Type": "application/json" } : undefined,
      body: body !== undefined ? JSON.stringify(body) : undefined,
    });
  } catch {
    throw new ApiError(0, "network", "Немає з'єднання. Перевірте інтернет і спробуйте ще раз.");
  }
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    const e = (data as { error?: { code: string; message: string; field?: string } }).error;
    throw new ApiError(res.status, e?.code ?? "error", e?.message ?? "Щось пішло не так. Спробуйте ще раз.", e?.field);
  }
  return data as T;
}
