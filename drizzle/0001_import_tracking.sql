ALTER TABLE "awards" ADD COLUMN "import_id" integer;--> statement-breakpoint
ALTER TABLE "awards" ADD COLUMN "removed_by_import_id" integer;--> statement-breakpoint
ALTER TABLE "awards" ADD CONSTRAINT "awards_import_id_imports_id_fk" FOREIGN KEY ("import_id") REFERENCES "public"."imports"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "awards" ADD CONSTRAINT "awards_removed_by_import_id_imports_id_fk" FOREIGN KEY ("removed_by_import_id") REFERENCES "public"."imports"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "awards_import_id_idx" ON "awards" USING btree ("import_id");