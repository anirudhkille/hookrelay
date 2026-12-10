"use client";

import type { FormEvent } from "react";
import type { Endpoint } from "@hookrelay/shared";
import { useState } from "react";
import { Button } from "@/shared/ui/button";
import { Input } from "@/shared/ui/input";
import { createEndpoint } from "../api/endpoints-api";

interface CreateEndpointFormProps {
  onCreated: (endpoint: Endpoint) => void;
}

export function CreateEndpointForm({ onCreated }: CreateEndpointFormProps) {
  const [name, setName] = useState("");
  const [destinationUrl, setDestinationUrl] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();

    const trimmedName = name.trim();
    if (!trimmedName) {
      setError("Name is required.");
      return;
    }

    const trimmedDestination = destinationUrl.trim();
    setSubmitting(true);
    setError(null);

    try {
      const endpoint = await createEndpoint({
        name: trimmedName,
        ...(trimmedDestination ? { destinationUrl: trimmedDestination } : {}),
      });

      setName("");
      setDestinationUrl("");
      onCreated(endpoint);
    } catch {
      setError("Could not create the endpoint. Check the URL and try again.");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <form
      className="rounded-card border border-border bg-surface p-4"
      onSubmit={(event) => {
        void handleSubmit(event);
      }}
    >
      <h2 className="text-sm font-medium">New endpoint</h2>
      <p className="mt-1 text-xs text-muted">
        The webhook URL is generated for you. Destinations must be public HTTPS URLs.
      </p>

      <div className="mt-4 grid gap-4 sm:grid-cols-2">
        <label className="flex flex-col gap-2">
          <span className="text-sm font-medium">Name</span>
          <Input
            name="name"
            value={name}
            onChange={(event) => setName(event.target.value)}
            placeholder="GitHub deploys"
            maxLength={80}
            required
            autoComplete="off"
          />
        </label>

        <label className="flex flex-col gap-2">
          <span className="text-sm font-medium">
            Destination URL <span className="font-normal text-muted">(optional)</span>
          </span>
          <Input
            name="destinationUrl"
            type="url"
            value={destinationUrl}
            onChange={(event) => setDestinationUrl(event.target.value)}
            placeholder="https://example.com/webhooks"
            autoComplete="off"
            spellCheck={false}
          />
        </label>
      </div>

      {error ? (
        <p role="alert" className="mt-4 text-xs text-danger">
          {error}
        </p>
      ) : null}

      <div className="mt-4 flex flex-wrap items-center gap-3">
        <Button type="submit" variant="primary" disabled={submitting}>
          {submitting ? "Creating…" : "Create endpoint"}
        </Button>
        <p className="text-xs text-muted">You can connect a destination later.</p>
      </div>
    </form>
  );
}
