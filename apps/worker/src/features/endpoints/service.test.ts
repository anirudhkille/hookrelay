import { describe, expect, it } from "bun:test";
import { ApiError } from "../../shared/lib/errors";
import { createEndpointServiceWithDeps } from "./service";
import {
  SlugConflictError,
  type CreateEndpointRecordInput,
  type EndpointRecord,
  type EndpointRepository,
} from "./types";

const CREATED_AT = new Date("2026-12-10T10:00:00.000Z");

function record(overrides: Partial<EndpointRecord> = {}): EndpointRecord {
  return {
    id: "endpoint-1",
    userId: "user-1",
    name: "Deploys",
    slug: "abcdefghij",
    destinationUrl: null,
    signingSecret: "a".repeat(43),
    createdAt: CREATED_AT,
    ...overrides,
  };
}

function createRepository(overrides: Partial<EndpointRepository> = {}): EndpointRepository {
  return {
    async listByUser() {
      return [];
    },
    async create(input: CreateEndpointRecordInput) {
      return record({
        id: input.id,
        userId: input.userId,
        name: input.name,
        slug: input.slug,
        destinationUrl: input.destinationUrl,
        signingSecret: input.signingSecret,
      });
    },
    async update() {
      return null;
    },
    async remove() {
      return false;
    },
    ...overrides,
  };
}

function createService(repository: EndpointRepository) {
  return createEndpointServiceWithDeps({ repository });
}

describe("list", () => {
  it("maps records to API endpoints without exposing the signing secret", async () => {
    const service = createService(
      createRepository({
        async listByUser() {
          return [record()];
        },
      }),
    );

    const endpoints = await service.list("user-1");

    expect(endpoints).toEqual([
      {
        id: "endpoint-1",
        name: "Deploys",
        slug: "abcdefghij",
        destinationUrl: null,
        createdAt: "2026-12-10T10:00:00.000Z",
      },
    ]);
    expect(endpoints[0]).not.toHaveProperty("signingSecret");
  });
});

describe("create", () => {
  it("generates an id, slug and signing secret", async () => {
    const created: CreateEndpointRecordInput[] = [];
    const service = createService(
      createRepository({
        async create(input) {
          created.push(input);
          return record({
            id: input.id,
            name: input.name,
            slug: input.slug,
            signingSecret: input.signingSecret,
          });
        },
      }),
    );

    const endpoint = await service.create("user-1", { name: "Deploys" });
    const input = created[0];

    expect(input).toBeDefined();
    expect(input?.userId).toBe("user-1");
    expect(input?.name).toBe("Deploys");
    expect(input?.destinationUrl).toBeNull();
    expect(input?.slug).toMatch(/^[a-z2-7]{10}$/);
    expect(input?.signingSecret).toHaveLength(43);
    expect(input?.id).toMatch(/^[0-9a-f-]{36}$/);
    expect(endpoint).not.toHaveProperty("signingSecret");
  });

  it("stores an HTTPS destination", async () => {
    const service = createService(createRepository());

    const endpoint = await service.create("user-1", {
      name: "Deploys",
      destinationUrl: "https://example.com/hooks",
    });

    expect(endpoint.destinationUrl).toBe("https://example.com/hooks");
  });

  it("retries when the generated slug collides", async () => {
    let calls = 0;
    const service = createService(
      createRepository({
        async create(input) {
          calls += 1;

          if (calls === 1) {
            throw new SlugConflictError();
          }

          return record({ id: input.id, slug: input.slug });
        },
      }),
    );

    const endpoint = await service.create("user-1", { name: "Deploys" });

    expect(calls).toBe(2);
    expect(endpoint.slug).toMatch(/^[a-z2-7]{10}$/);
  });

  it("fails after repeated slug collisions", async () => {
    const service = createService(
      createRepository({
        async create() {
          throw new SlugConflictError();
        },
      }),
    );

    const error = await service.create("user-1", { name: "Deploys" }).catch((caught) => caught);

    expect(error).toBeInstanceOf(ApiError);
    expect((error as ApiError).status).toBe(500);
    expect((error as ApiError).code).toBe("slug_generation_failed");
  });
});

describe("update", () => {
  it("returns the updated endpoint", async () => {
    const service = createService(
      createRepository({
        async update(userId, id, input) {
          return record({ userId, id, name: input.name ?? "Deploys" });
        },
      }),
    );

    const endpoint = await service.update("user-1", "endpoint-1", { name: "Renamed" });

    expect(endpoint.name).toBe("Renamed");
  });

  it("throws 404 when the endpoint is not owned by the user", async () => {
    const service = createService(createRepository());
    const error = await service
      .update("user-1", "endpoint-1", { name: "Renamed" })
      .catch((caught) => caught);

    expect(error).toBeInstanceOf(ApiError);
    expect((error as ApiError).status).toBe(404);
    expect((error as ApiError).code).toBe("endpoint_not_found");
  });
});

describe("remove", () => {
  it("removes an owned endpoint", async () => {
    let removed = "";
    const service = createService(
      createRepository({
        async remove(_userId, id) {
          removed = id;
          return true;
        },
      }),
    );

    await service.remove("user-1", "endpoint-1");

    expect(removed).toBe("endpoint-1");
  });

  it("throws 404 when nothing was removed", async () => {
    const service = createService(createRepository());
    const error = await service.remove("user-1", "endpoint-1").catch((caught) => caught);

    expect(error).toBeInstanceOf(ApiError);
    expect((error as ApiError).status).toBe(404);
  });
});
