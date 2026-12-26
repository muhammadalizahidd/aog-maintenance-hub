-- Removes demo wording from existing records. Nothing is deleted.
UPDATE "due_items" SET "ref" = replace(replace("ref", 'AD-DEMO-', 'AD-'), 'SB-DEMO-', 'SB-') WHERE "ref" LIKE '%-DEMO-%';--> statement-breakpoint
UPDATE "users" SET "auth_no" = replace("auth_no", 'DEMO-', '') WHERE "auth_no" LIKE 'DEMO-%';--> statement-breakpoint
UPDATE "defects" SET "defer_ref" = replace("defer_ref", 'DEMO-', '') WHERE "defer_ref" LIKE 'DEMO-%';--> statement-breakpoint
UPDATE "defects" SET "description" = replace("description", 'the demo limit', 'the limit'), "defer_reason" = replace(replace("defer_reason", ' in this demo', ''), 'this demo flight', 'this flight') WHERE "description" LIKE '%demo%' OR "defer_reason" LIKE '%demo%';--> statement-breakpoint
UPDATE "document_sections" SET "text" = replace("text", 'the demo limit', 'the limit') WHERE "text" LIKE '%the demo limit%';--> statement-breakpoint
UPDATE "tasks" SET "steps" = replace("steps"::text, 'the demo limit', 'the limit')::jsonb WHERE "steps"::text LIKE '%the demo limit%';--> statement-breakpoint
UPDATE "task_templates" SET "steps" = replace("steps"::text, 'the demo limit', 'the limit')::jsonb WHERE "steps"::text LIKE '%the demo limit%';--> statement-breakpoint
UPDATE "signatures" SET "attestation" = replace("attestation", 'This is a demo record and not a release to service.', 'My signature is not a release to service.') WHERE "attestation" LIKE '%demo record%';--> statement-breakpoint
UPDATE "assistant_drafts" SET "provider" = 'Built-in rules', "content" = replace("content", 'Approved demo reference', 'Approved reference') WHERE "provider" = 'Simulated AI';--> statement-breakpoint
UPDATE "audit_events" SET "record_label" = replace(replace("record_label", 'AD-DEMO-', 'AD-'), 'SB-DEMO-', 'SB-') WHERE "record_label" LIKE '%-DEMO-%';--> statement-breakpoint
UPDATE "audit_events" SET "action" = 'Created', "record_type" = 'System', "record_id" = 'start', "record_label" = 'Starting records' WHERE "record_type" = 'Demo';
