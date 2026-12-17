CREATE TYPE "public"."reservation_status" AS ENUM('held', 'confirmed', 'released');--> statement-breakpoint
CREATE TABLE "performance" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"title" text NOT NULL
);
--> statement-breakpoint
CREATE TABLE "reservation" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"performance_id" uuid NOT NULL,
	"buyer_id" text NOT NULL,
	"seat_count" integer NOT NULL,
	"status" "reservation_status" DEFAULT 'held' NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "seat" (
	"performance_id" uuid NOT NULL,
	"label" text NOT NULL,
	"reservation_id" uuid,
	"held_until" timestamp with time zone,
	CONSTRAINT "seat_performance_id_label_pk" PRIMARY KEY("performance_id","label"),
	CONSTRAINT "seat_hold_has_reservation" CHECK ("seat"."held_until" is null or "seat"."reservation_id" is not null)
);
--> statement-breakpoint
CREATE TABLE "ticket" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"performance_id" uuid NOT NULL,
	"seat_label" text NOT NULL,
	"reservation_id" uuid NOT NULL,
	CONSTRAINT "ticket_one_per_seat" UNIQUE("performance_id","seat_label")
);
--> statement-breakpoint
ALTER TABLE "reservation" ADD CONSTRAINT "reservation_performance_id_performance_id_fk" FOREIGN KEY ("performance_id") REFERENCES "public"."performance"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "seat" ADD CONSTRAINT "seat_performance_id_performance_id_fk" FOREIGN KEY ("performance_id") REFERENCES "public"."performance"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "seat" ADD CONSTRAINT "seat_reservation_id_reservation_id_fk" FOREIGN KEY ("reservation_id") REFERENCES "public"."reservation"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "ticket" ADD CONSTRAINT "ticket_reservation_id_reservation_id_fk" FOREIGN KEY ("reservation_id") REFERENCES "public"."reservation"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "ticket" ADD CONSTRAINT "ticket_performance_id_seat_label_seat_performance_id_label_fk" FOREIGN KEY ("performance_id","seat_label") REFERENCES "public"."seat"("performance_id","label") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "seat_reservation_idx" ON "seat" USING btree ("reservation_id");