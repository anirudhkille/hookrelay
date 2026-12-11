ALTER TABLE `deliveries` ADD `run_id` text NOT NULL;--> statement-breakpoint
CREATE UNIQUE INDEX `deliveries_run_attempt_unique` ON `deliveries` (`request_id`,`run_id`,`attempt`);--> statement-breakpoint
ALTER TABLE `requests` ADD `queued_at` integer;--> statement-breakpoint
CREATE INDEX `requests_queued_idx` ON `requests` (`queued_at`,`received_at`);