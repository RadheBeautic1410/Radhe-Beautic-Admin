/** Calls one of our API routes; throws an Error whose message can be shown to the user. */
export async function api<T>(url: string, method = "GET", body?: unknown): Promise<T> {
  const res = await fetch(url, {
    method,
    cache: "no-store",
    headers: body === undefined ? undefined : { "Content-Type": "application/json" },
    body: body === undefined ? undefined : JSON.stringify(body),
  }).catch(() => {
    throw new Error("Connection problem. Check the internet and try again.")
  })
  const json = await res.json().catch(() => null)
  if (!res.ok || !json) throw new Error(json?.error || "Something went wrong. Please try again.")
  return json
}
