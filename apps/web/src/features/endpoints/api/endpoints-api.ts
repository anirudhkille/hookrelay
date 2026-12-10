import {
  endpointListResponseSchema,
  endpointSchema,
  type CreateEndpointInput,
  type Endpoint,
} from "@hookrelay/shared";

async function readJson(response: Response): Promise<unknown> {
  try {
    return await response.json();
  } catch {
    throw new Error("endpoint_invalid_json");
  }
}

export async function listEndpoints(signal?: AbortSignal): Promise<Endpoint[]> {
  const response = await fetch("/api/endpoints", {
    credentials: "same-origin",
    headers: { Accept: "application/json" },
    signal: signal ?? null,
  });

  if (!response.ok) {
    throw new Error(`endpoints_list_failed_${response.status}`);
  }

  const parsed = endpointListResponseSchema.safeParse(await readJson(response));

  if (!parsed.success) {
    throw new Error("endpoints_list_invalid_response");
  }

  return parsed.data.endpoints;
}

export async function createEndpoint(input: CreateEndpointInput): Promise<Endpoint> {
  const response = await fetch("/api/endpoints", {
    method: "POST",
    credentials: "same-origin",
    headers: { Accept: "application/json", "Content-Type": "application/json" },
    body: JSON.stringify(input),
  });

  if (!response.ok) {
    throw new Error(`endpoint_create_failed_${response.status}`);
  }

  const parsed = endpointSchema.safeParse(await readJson(response));

  if (!parsed.success) {
    throw new Error("endpoint_create_invalid_response");
  }

  return parsed.data;
}

export async function deleteEndpoint(id: string): Promise<void> {
  const response = await fetch(`/api/endpoints/${encodeURIComponent(id)}`, {
    method: "DELETE",
    credentials: "same-origin",
    headers: { Accept: "application/json" },
  });

  if (!response.ok) {
    throw new Error(`endpoint_delete_failed_${response.status}`);
  }
}
