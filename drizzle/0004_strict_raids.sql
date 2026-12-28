ALTER TABLE "button_labels" DROP CONSTRAINT "button_labels_raid_id_raids_id_fk";
--> statement-breakpoint
ALTER TABLE "button_labels" DROP CONSTRAINT "button_labels_raid_id_looted_by_type_code_response_id_pk";--> statement-breakpoint
ALTER TABLE "button_labels" ALTER COLUMN "raid_date" SET NOT NULL;--> statement-breakpoint
ALTER TABLE "raids" ALTER COLUMN "instance_id" SET NOT NULL;--> statement-breakpoint
ALTER TABLE "button_labels" ADD CONSTRAINT "button_labels_raid_date_looted_by_type_code_response_id_pk" PRIMARY KEY("raid_date","looted_by","type_code","response_id");--> statement-breakpoint
ALTER TABLE "button_labels" DROP COLUMN "raid_id";