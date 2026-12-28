ALTER TABLE "raids" DROP CONSTRAINT "raids_raid_date_unique";--> statement-breakpoint
ALTER TABLE "button_labels" ADD COLUMN "raid_date" date;--> statement-breakpoint
ALTER TABLE "raids" ADD COLUMN "instance_id" integer;--> statement-breakpoint
ALTER TABLE "raids" ADD COLUMN "looted_by" text DEFAULT '' NOT NULL;--> statement-breakpoint
ALTER TABLE "raids" ADD COLUMN "merged_into_id" integer;--> statement-breakpoint
ALTER TABLE "raids" ADD CONSTRAINT "raids_instance_id_instances_id_fk" FOREIGN KEY ("instance_id") REFERENCES "public"."instances"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "raids" ADD CONSTRAINT "raids_merged_into_id_raids_id_fk" FOREIGN KEY ("merged_into_id") REFERENCES "public"."raids"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "raids" ADD CONSTRAINT "raids_date_instance_looter_unique" UNIQUE("raid_date","instance_id","looted_by");--> statement-breakpoint
UPDATE "button_labels" SET "raid_date" = "raids"."raid_date" FROM "raids" WHERE "raids"."id" = "button_labels"."raid_id";--> statement-breakpoint
-- A date used to be one raid. Its first group keeps the row, the others get their own.
DELETE FROM "raids" WHERE NOT EXISTS (SELECT 1 FROM "awards" WHERE "awards"."raid_id" = "raids"."id");--> statement-breakpoint
UPDATE "raids" SET "instance_id" = "first"."instance_id", "looted_by" = "first"."looted_by"
FROM (
	SELECT DISTINCT ON ("raid_id") "raid_id", "instance_id", coalesce("looted_by", '') AS "looted_by"
	FROM "awards"
	ORDER BY "raid_id", "deleted_at" IS NOT NULL, "awarded_at", "id"
) AS "first"
WHERE "first"."raid_id" = "raids"."id";--> statement-breakpoint
INSERT INTO "raids" ("raid_date", "instance_id", "looted_by")
SELECT "raids"."raid_date", "awards"."instance_id", coalesce("awards"."looted_by", '')
FROM "awards" INNER JOIN "raids" ON "raids"."id" = "awards"."raid_id"
GROUP BY 1, 2, 3
ORDER BY min("awards"."awarded_at")
ON CONFLICT DO NOTHING;--> statement-breakpoint
UPDATE "awards" SET "raid_id" = "own"."id"
FROM "raids" AS "night", "raids" AS "own"
WHERE "night"."id" = "awards"."raid_id"
	AND "own"."raid_date" = "night"."raid_date"
	AND "own"."instance_id" = "awards"."instance_id"
	AND "own"."looted_by" = coalesce("awards"."looted_by", '');--> statement-breakpoint
-- Whoever was awarded or wanted something in a raid was there, even if the award was removed later.
CREATE TEMPORARY TABLE "seen" ON COMMIT DROP AS
SELECT "raid_id", "character_id" FROM "awards"
UNION
SELECT "awards"."raid_id", "award_contenders"."character_id"
FROM "award_contenders" INNER JOIN "awards" ON "awards"."id" = "award_contenders"."award_id";--> statement-breakpoint
INSERT INTO "attendance" ("raid_id", "character_id", "status")
SELECT "other"."id", "attendance"."character_id", "attendance"."status"
FROM "attendance"
INNER JOIN "raids" AS "first" ON "first"."id" = "attendance"."raid_id"
INNER JOIN "raids" AS "other" ON "other"."raid_date" = "first"."raid_date" AND "other"."id" <> "first"."id"
INNER JOIN "seen" ON "seen"."raid_id" = "other"."id" AND "seen"."character_id" = "attendance"."character_id"
ON CONFLICT DO NOTHING;--> statement-breakpoint
-- Nobody can be in two groups of the same instance on one night.
DELETE FROM "attendance"
USING "raids" AS "own", "raids" AS "other", "seen"
WHERE "own"."id" = "attendance"."raid_id"
	AND "other"."raid_date" = "own"."raid_date"
	AND "other"."instance_id" = "own"."instance_id"
	AND "other"."id" <> "own"."id"
	AND "seen"."raid_id" = "other"."id"
	AND "seen"."character_id" = "attendance"."character_id"
	AND NOT EXISTS (
		SELECT 1 FROM "seen" AS "here"
		WHERE "here"."raid_id" = "own"."id" AND "here"."character_id" = "attendance"."character_id"
	);
