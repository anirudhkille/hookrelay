import {
  replayResponseSchema,
  requestDetailSchema,
  requestListResponseSchema,
  type ReplayResponse,
  type RequestCursor,
  type RequestDetail,
  type RequestListResponse,
} from "@hookrelay/shared";

async function readJson(response: Response): Promise<unknown> {
  try {
    return await response.json();
  } catch {
    throw new Error("requests_invalid_json");
  }
}

export async function listRequests(
  endpointId: string,
  cursor?: RequestCursor | null,
  signal?: AbortSignal,
): Promise<RequestListResponse> {
  const parameters = new URLSearchParams();

  if (cursor) {
    parameters.set("before", cursor.before);
    parameters.set("beforeId", cursor.beforeId);
  }

  const query = parameters.toString();
  const response = await fetch(
    `/api/endpoints/${encodeURIComponent(endpointId)}/requests${query ? `?${query}` : ""}`,
    {
      credentials: "same-origin",
      headers: { Accept: "application/json" },
      signal: signal ?? null,
    },
  );

  if (!response.ok) {
    throw new Error(`requests_list_failed_${response.status}`);
  }

  const parsed = requestListResponseSchema.safeParse(await readJson(response));

  if (!parsed.success) {
    throw new Error("requests_list_invalid_response");
  }

  return parsed.data;
}

export async function replayRequest(id: string): Promise<ReplayResponse> {
  const response = await fetch(`/api/requests/${encodeURIComponent(id)}/replay`, {
    method: "POST",
    credentials: "same-origin",
    headers: { Accept: "application/json" },
  });

  if (!response.ok) {
    throw new Error(`request_replay_failed_${response.status}`);
  }

  const parsed = replayResponseSchema.safeParse(await readJson(response));

  if (!parsed.success) {
    throw new Error("request_replay_invalid_response");
  }

  return parsed.data;
}

export async function getRequest(id: string, signal?: AbortSignal): Promise<RequestDetail> {
  const response = await fetch(`/api/requests/${encodeURIComponent(id)}`, {
    credentials: "same-origin",
    headers: { Accept: "application/json" },
    signal: signal ?? null,
  });

  if (!response.ok) {
    throw new Error(`request_detail_failed_${response.status}`);
  }

  const parsed = requestDetailSchema.safeParse(await readJson(response));

  if (!parsed.success) {
    throw new Error("request_detail_invalid_response");
  }

  return parsed.data;
}
