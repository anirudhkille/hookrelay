import type { Endpoint } from "@hookrelay/shared";
import { randomToken } from "../../shared/lib/crypto";
import { ApiError } from "../../shared/lib/errors";
import { generateSlug } from "./slug";
import {
  SlugConflictError,
  type CreateEndpointRecordInput,
  type EndpointRecord,
  type EndpointRepository,
  type EndpointService,
} from "./types";

const MAX_SLUG_ATTEMPTS = 5;

export interface EndpointServiceDeps {
  repository: EndpointRepository;
}

function toEndpoint(record: EndpointRecord): Endpoint {
  return {
    id: record.id,
    name: record.name,
    slug: record.slug,
    destinationUrl: record.destinationUrl,
    createdAt: record.createdAt.toISOString(),
  };
}

async function createRecordWithRetry(
  repository: EndpointRepository,
  input: CreateEndpointRecordInput,
  attemptsLeft: number,
): Promise<EndpointRecord> {
  if (attemptsLeft <= 0) {
    console.error("endpoint slug generation exhausted");
    throw new ApiError(500, "slug_generation_failed");
  }

  try {
    return await repository.create(input);
  } catch (error) {
    if (error instanceof SlugConflictError) {
      return createRecordWithRetry(
        repository,
        { ...input, slug: generateSlug() },
        attemptsLeft - 1,
      );
    }

    throw error;
  }
}

export function createEndpointServiceWithDeps(deps: EndpointServiceDeps): EndpointService {
  return {
    async list(userId) {
      const records = await deps.repository.listByUser(userId);
      return records.map(toEndpoint);
    },

    async create(userId, input) {
      const record = await createRecordWithRetry(
        deps.repository,
        {
          id: crypto.randomUUID(),
          userId,
          name: input.name,
          slug: generateSlug(),
          destinationUrl: input.destinationUrl ?? null,
          signingSecret: randomToken(),
        },
        MAX_SLUG_ATTEMPTS,
      );

      return toEndpoint(record);
    },

    async update(userId, id, input) {
      const record = await deps.repository.update(userId, id, input);

      if (!record) {
        throw new ApiError(404, "endpoint_not_found");
      }

      return toEndpoint(record);
    },

    async remove(userId, id) {
      const removed = await deps.repository.remove(userId, id);

      if (!removed) {
        throw new ApiError(404, "endpoint_not_found");
      }
    },
  };
}
