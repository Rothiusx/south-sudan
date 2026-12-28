CREATE TYPE "public"."attendance_status" AS ENUM('present', 'bench');--> statement-breakpoint
CREATE TYPE "public"."import_format" AS ENUM('player_export', 'json');--> statement-breakpoint
CREATE TYPE "public"."import_status" AS ENUM('pending', 'completed', 'undone');--> statement-breakpoint
CREATE TYPE "public"."label_source" AS ENUM('detected', 'manual');--> statement-breakpoint
CREATE TYPE "public"."visibility" AS ENUM('members', 'officers');--> statement-breakpoint
CREATE TABLE "account" (
	"id" text PRIMARY KEY NOT NULL,
	"account_id" text NOT NULL,
	"provider_id" text NOT NULL,
	"user_id" text NOT NULL,
	"access_token" text,
	"refresh_token" text,
	"id_token" text,
	"access_token_expires_at" timestamp,
	"refresh_token_expires_at" timestamp,
	"scope" text,
	"password" text,
	"created_at" timestamp DEFAULT now() NOT NULL,
	"updated_at" timestamp NOT NULL
);
--> statement-breakpoint
CREATE TABLE "session" (
	"id" text PRIMARY KEY NOT NULL,
	"expires_at" timestamp NOT NULL,
	"token" text NOT NULL,
	"created_at" timestamp DEFAULT now() NOT NULL,
	"updated_at" timestamp NOT NULL,
	"ip_address" text,
	"user_agent" text,
	"user_id" text NOT NULL,
	CONSTRAINT "session_token_unique" UNIQUE("token")
);
--> statement-breakpoint
CREATE TABLE "user" (
	"id" text PRIMARY KEY NOT NULL,
	"name" text NOT NULL,
	"email" text NOT NULL,
	"email_verified" boolean DEFAULT false NOT NULL,
	"image" text,
	"created_at" timestamp DEFAULT now() NOT NULL,
	"updated_at" timestamp DEFAULT now() NOT NULL,
	CONSTRAINT "user_email_unique" UNIQUE("email")
);
--> statement-breakpoint
CREATE TABLE "verification" (
	"id" text PRIMARY KEY NOT NULL,
	"identifier" text NOT NULL,
	"value" text NOT NULL,
	"expires_at" timestamp NOT NULL,
	"created_at" timestamp DEFAULT now() NOT NULL,
	"updated_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "attendance" (
	"character_id" integer NOT NULL,
	"raid_id" integer NOT NULL,
	"status" "attendance_status" NOT NULL,
	CONSTRAINT "attendance_raid_id_character_id_pk" PRIMARY KEY("raid_id","character_id")
);
--> statement-breakpoint
CREATE TABLE "audit_log" (
	"action" text NOT NULL,
	"actor" text,
	"after" jsonb,
	"at" timestamp with time zone DEFAULT now() NOT NULL,
	"before" jsonb,
	"entity" text NOT NULL,
	"id" integer PRIMARY KEY GENERATED ALWAYS AS IDENTITY (sequence name "audit_log_id_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 2147483647 START WITH 1 CACHE 1)
);
--> statement-breakpoint
CREATE TABLE "award_contenders" (
	"award_id" integer NOT NULL,
	"character_id" integer NOT NULL,
	"ilvl" double precision,
	"note" text,
	"raw_response_id" text NOT NULL,
	"roll" integer,
	"votes" integer,
	CONSTRAINT "award_contenders_award_id_character_id_pk" PRIMARY KEY("award_id","character_id")
);
--> statement-breakpoint
CREATE TABLE "award_overrides" (
	"award_id" integer PRIMARY KEY NOT NULL,
	"category_id" integer,
	"excluded" boolean DEFAULT false NOT NULL,
	"reason" text,
	"updated_by" text
);
--> statement-breakpoint
CREATE TABLE "awards" (
	"awarded_at" timestamp with time zone NOT NULL,
	"character_id" integer NOT NULL,
	"contenders_recorded" boolean DEFAULT false NOT NULL,
	"deleted_at" timestamp with time zone,
	"id" integer PRIMARY KEY GENERATED ALWAYS AS IDENTITY (sequence name "awards_id_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 2147483647 START WITH 1 CACHE 1),
	"instance_id" integer NOT NULL,
	"is_award_reason" boolean NOT NULL,
	"item_id" integer NOT NULL,
	"looted_by" text,
	"note" text,
	"raid_id" integer NOT NULL,
	"raw_response" text NOT NULL,
	"recorded_boss" text,
	"replaced_1" text,
	"replaced_2" text,
	"response_id" text NOT NULL,
	"source_id" text NOT NULL,
	"type_code" text,
	"votes" integer,
	CONSTRAINT "awards_source_id_unique" UNIQUE("source_id")
);
--> statement-breakpoint
CREATE TABLE "button_labels" (
	"label" text NOT NULL,
	"looted_by" text NOT NULL,
	"raid_id" integer NOT NULL,
	"response_id" text NOT NULL,
	"source" "label_source" NOT NULL,
	"type_code" text DEFAULT 'default' NOT NULL,
	CONSTRAINT "button_labels_raid_id_looted_by_type_code_response_id_pk" PRIMARY KEY("raid_id","looted_by","type_code","response_id")
);
--> statement-breakpoint
CREATE TABLE "characters" (
	"class" text,
	"id" integer PRIMARY KEY GENERATED ALWAYS AS IDENTITY (sequence name "characters_id_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 2147483647 START WITH 1 CACHE 1),
	"name" text NOT NULL,
	"name_key" text NOT NULL,
	"player_id" integer NOT NULL,
	CONSTRAINT "characters_name_key_unique" UNIQUE("name_key")
);
--> statement-breakpoint
CREATE TABLE "discord_roles" (
	"checked_at" timestamp with time zone NOT NULL,
	"role_ids" text[] NOT NULL,
	"user_id" text PRIMARY KEY NOT NULL
);
--> statement-breakpoint
CREATE TABLE "ignored_awards" (
	"source_id" text PRIMARY KEY NOT NULL
);
--> statement-breakpoint
CREATE TABLE "imports" (
	"counts" jsonb NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"created_by" text,
	"format" "import_format" NOT NULL,
	"id" integer PRIMARY KEY GENERATED ALWAYS AS IDENTITY (sequence name "imports_id_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 2147483647 START WITH 1 CACHE 1),
	"status" "import_status" NOT NULL
);
--> statement-breakpoint
CREATE TABLE "instances" (
	"difficulty_id" integer,
	"id" integer PRIMARY KEY GENERATED ALWAYS AS IDENTITY (sequence name "instances_id_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 2147483647 START WITH 1 CACHE 1),
	"map_id" integer,
	"name" text NOT NULL,
	"size" integer NOT NULL,
	CONSTRAINT "instances_name_size_unique" UNIQUE("name","size")
);
--> statement-breakpoint
CREATE TABLE "items" (
	"equip_loc" text,
	"item_id" integer PRIMARY KEY NOT NULL,
	"name" text NOT NULL,
	"sub_type" text
);
--> statement-breakpoint
CREATE TABLE "players" (
	"display_name" text NOT NULL,
	"id" integer PRIMARY KEY GENERATED ALWAYS AS IDENTITY (sequence name "players_id_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 2147483647 START WITH 1 CACHE 1),
	"main_character_id" integer
);
--> statement-breakpoint
CREATE TABLE "raids" (
	"id" integer PRIMARY KEY GENERATED ALWAYS AS IDENTITY (sequence name "raids_id_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 2147483647 START WITH 1 CACHE 1),
	"raid_date" date NOT NULL,
	CONSTRAINT "raids_raid_date_unique" UNIQUE("raid_date")
);
--> statement-breakpoint
CREATE TABLE "response_categories" (
	"color" text NOT NULL,
	"counts_as_loot" boolean DEFAULT true NOT NULL,
	"id" integer PRIMARY KEY GENERATED ALWAYS AS IDENTITY (sequence name "response_categories_id_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 2147483647 START WITH 1 CACHE 1),
	"name" text NOT NULL,
	"sort_order" integer NOT NULL,
	"visible_to" "visibility" DEFAULT 'members' NOT NULL,
	CONSTRAINT "response_categories_name_unique" UNIQUE("name")
);
--> statement-breakpoint
CREATE TABLE "response_names" (
	"category_id" integer NOT NULL,
	"id" integer PRIMARY KEY GENERATED ALWAYS AS IDENTITY (sequence name "response_names_id_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 2147483647 START WITH 1 CACHE 1),
	"name" text NOT NULL,
	"name_key" text NOT NULL,
	CONSTRAINT "response_names_name_key_unique" UNIQUE("name_key")
);
--> statement-breakpoint
CREATE TABLE "settings" (
	"contenders_visible_to" "visibility" DEFAULT 'members' NOT NULL,
	"id" integer PRIMARY KEY DEFAULT 1 NOT NULL,
	CONSTRAINT "settings_single_row" CHECK ("settings"."id" = 1)
);
--> statement-breakpoint
ALTER TABLE "account" ADD CONSTRAINT "account_user_id_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "session" ADD CONSTRAINT "session_user_id_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "attendance" ADD CONSTRAINT "attendance_character_id_characters_id_fk" FOREIGN KEY ("character_id") REFERENCES "public"."characters"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "attendance" ADD CONSTRAINT "attendance_raid_id_raids_id_fk" FOREIGN KEY ("raid_id") REFERENCES "public"."raids"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "audit_log" ADD CONSTRAINT "audit_log_actor_user_id_fk" FOREIGN KEY ("actor") REFERENCES "public"."user"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "award_contenders" ADD CONSTRAINT "award_contenders_award_id_awards_id_fk" FOREIGN KEY ("award_id") REFERENCES "public"."awards"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "award_contenders" ADD CONSTRAINT "award_contenders_character_id_characters_id_fk" FOREIGN KEY ("character_id") REFERENCES "public"."characters"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "award_overrides" ADD CONSTRAINT "award_overrides_award_id_awards_id_fk" FOREIGN KEY ("award_id") REFERENCES "public"."awards"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "award_overrides" ADD CONSTRAINT "award_overrides_category_id_response_categories_id_fk" FOREIGN KEY ("category_id") REFERENCES "public"."response_categories"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "award_overrides" ADD CONSTRAINT "award_overrides_updated_by_user_id_fk" FOREIGN KEY ("updated_by") REFERENCES "public"."user"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "awards" ADD CONSTRAINT "awards_character_id_characters_id_fk" FOREIGN KEY ("character_id") REFERENCES "public"."characters"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "awards" ADD CONSTRAINT "awards_instance_id_instances_id_fk" FOREIGN KEY ("instance_id") REFERENCES "public"."instances"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "awards" ADD CONSTRAINT "awards_item_id_items_item_id_fk" FOREIGN KEY ("item_id") REFERENCES "public"."items"("item_id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "awards" ADD CONSTRAINT "awards_raid_id_raids_id_fk" FOREIGN KEY ("raid_id") REFERENCES "public"."raids"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "button_labels" ADD CONSTRAINT "button_labels_raid_id_raids_id_fk" FOREIGN KEY ("raid_id") REFERENCES "public"."raids"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "characters" ADD CONSTRAINT "characters_player_id_players_id_fk" FOREIGN KEY ("player_id") REFERENCES "public"."players"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "discord_roles" ADD CONSTRAINT "discord_roles_user_id_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "imports" ADD CONSTRAINT "imports_created_by_user_id_fk" FOREIGN KEY ("created_by") REFERENCES "public"."user"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "players" ADD CONSTRAINT "players_main_character_id_characters_id_fk" FOREIGN KEY ("main_character_id") REFERENCES "public"."characters"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "response_names" ADD CONSTRAINT "response_names_category_id_response_categories_id_fk" FOREIGN KEY ("category_id") REFERENCES "public"."response_categories"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "account_userId_idx" ON "account" USING btree ("user_id");--> statement-breakpoint
CREATE INDEX "session_userId_idx" ON "session" USING btree ("user_id");--> statement-breakpoint
CREATE INDEX "verification_identifier_idx" ON "verification" USING btree ("identifier");--> statement-breakpoint
CREATE INDEX "attendance_character_id_idx" ON "attendance" USING btree ("character_id");--> statement-breakpoint
CREATE INDEX "audit_log_at_idx" ON "audit_log" USING btree ("at");--> statement-breakpoint
CREATE INDEX "award_contenders_character_id_idx" ON "award_contenders" USING btree ("character_id");--> statement-breakpoint
CREATE INDEX "awards_raid_id_idx" ON "awards" USING btree ("raid_id");--> statement-breakpoint
CREATE INDEX "awards_character_id_idx" ON "awards" USING btree ("character_id");--> statement-breakpoint
CREATE INDEX "awards_item_id_idx" ON "awards" USING btree ("item_id");--> statement-breakpoint
CREATE INDEX "characters_player_id_idx" ON "characters" USING btree ("player_id");--> statement-breakpoint
CREATE INDEX "response_names_category_id_idx" ON "response_names" USING btree ("category_id");