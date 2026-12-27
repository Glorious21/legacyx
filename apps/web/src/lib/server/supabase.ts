import "server-only";

type Method = "GET" | "POST" | "PATCH" | "DELETE";
export type Table<Row> = (method: Method, query: string, body?: Partial<Row>) => Promise<Row[]>;

/** Calls one table with the server's key, and returns the rows it read or changed. */
export function supabaseTable<Row>(url: string, serviceKey: string, name: string): Table<Row> {
  return async (method, query, body) => {
    const response = await fetch(`${url}/rest/v1/${name}${query}`, {
      method,
      headers: {
        apikey: serviceKey,
        authorization: `Bearer ${serviceKey}`,
        "content-type": "application/json",
        prefer: "return=representation,resolution=merge-duplicates",
      },
      body: body ? JSON.stringify(body) : undefined,
      cache: "no-store",
    });
    if (!response.ok) throw new Error(`Supabase ${method} ${name} failed with ${response.status}`);
    return (await response.json()) as Row[];
  };
}
