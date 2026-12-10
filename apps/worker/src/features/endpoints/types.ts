import type { CreateEndpointInput, Endpoint, UpdateEndpointInput } from "@hookrelay/shared";
import type { Env } from "../../env";

export interface EndpointRecord {
  id: string;
  userId: string;
  name: string;
  slug: string;
  destinationUrl: string | null;
  signingSecret: string;
  createdAt: Date;
}

export interface CreateEndpointRecordInput {
  id: string;
  userId: string;
  name: string;
  slug: string;
  destinationUrl: string | null;
  signingSecret: string;
}

export interface UpdateEndpointRecordInput {
  name?: string | undefined;
  destinationUrl?: string | null | undefined;
}

export interface EndpointRepository {
  listByUser(userId: string): Promise<EndpointRecord[]>;
  create(input: CreateEndpointRecordInput): Promise<EndpointRecord>;
  update(
    userId: string,
    id: string,
    input: UpdateEndpointRecordInput,
  ): Promise<EndpointRecord | null>;
  remove(userId: string, id: string): Promise<boolean>;
}

export interface EndpointService {
  list(userId: string): Promise<Endpoint[]>;
  create(userId: string, input: CreateEndpointInput): Promise<Endpoint>;
  update(userId: string, id: string, input: UpdateEndpointInput): Promise<Endpoint>;
  remove(userId: string, id: string): Promise<void>;
}

export type EndpointServiceFactory = (env: Env) => EndpointService;

/** Raised by the repository when the random slug collides with an existing one. */
export class SlugConflictError extends Error {
  constructor() {
    super("endpoint_slug_conflict");
    this.name = "SlugConflictError";
  }
}
