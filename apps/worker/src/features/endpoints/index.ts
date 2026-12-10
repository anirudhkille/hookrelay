import { createDb } from "@hookrelay/db";
import type { Env } from "../../env";
import { createEndpointRepository } from "./repository";
import { createEndpointServiceWithDeps } from "./service";
import type { EndpointService } from "./types";

/** The single composition point for the endpoints feature. */
export function createEndpointService(env: Env): EndpointService {
  return createEndpointServiceWithDeps({
    repository: createEndpointRepository(createDb(env.DB)),
  });
}

export { createEndpointRepository } from "./repository";
export { createEndpointRoutes } from "./routes";
export { createEndpointServiceWithDeps } from "./service";
export { generateSlug } from "./slug";
export {
  SlugConflictError,
  type CreateEndpointRecordInput,
  type EndpointRecord,
  type EndpointRepository,
  type EndpointService,
  type EndpointServiceFactory,
  type UpdateEndpointRecordInput,
} from "./types";
