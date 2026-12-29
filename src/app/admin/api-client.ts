/** Calls /admin/api and returns its JSON, or throws the server's message. */
export async function callAdmin<T>(body: Record<string, unknown>): Promise<T> {
  return (await post(body)).json();
}

/** Same, for the one request that answers with raw bytes. */
export async function readAdmin(body: Record<string, unknown>) {
  return new Uint8Array(await (await post(body)).arrayBuffer());
}

async function post(body: Record<string, unknown>) {
  const response = await fetch('/admin/api', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });

  if (!response.ok) {
    const result = await response.json().catch(() => null);
    throw new Error(result?.error ?? 'The server had a problem. Try again.');
  }

  return response;
}
