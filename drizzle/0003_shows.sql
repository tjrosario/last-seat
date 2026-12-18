CREATE TABLE "show" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"slug" text NOT NULL,
	"title" text NOT NULL,
	"company" text NOT NULL,
	"venue" text NOT NULL,
	"blurb" text NOT NULL,
	"created_by" uuid,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "show_slug_unique" UNIQUE("slug")
);
--> statement-breakpoint
ALTER TABLE "reservation" DROP CONSTRAINT "reservation_performance_id_performance_id_fk";
--> statement-breakpoint
ALTER TABLE "seat" DROP CONSTRAINT "seat_performance_id_performance_id_fk";
--> statement-breakpoint
ALTER TABLE "ticket" DROP CONSTRAINT "ticket_reservation_id_reservation_id_fk";
--> statement-breakpoint
ALTER TABLE "ticket" DROP CONSTRAINT "ticket_performance_id_seat_label_seat_performance_id_label_fk";
--> statement-breakpoint
ALTER TABLE "performance" ADD COLUMN "show_id" uuid;--> statement-breakpoint
ALTER TABLE "performance" ADD COLUMN "starts_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "show" ADD CONSTRAINT "show_created_by_user_id_fk" FOREIGN KEY ("created_by") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "performance" ADD CONSTRAINT "performance_show_id_show_id_fk" FOREIGN KEY ("show_id") REFERENCES "public"."show"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "reservation" ADD CONSTRAINT "reservation_performance_id_performance_id_fk" FOREIGN KEY ("performance_id") REFERENCES "public"."performance"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "seat" ADD CONSTRAINT "seat_performance_id_performance_id_fk" FOREIGN KEY ("performance_id") REFERENCES "public"."performance"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "ticket" ADD CONSTRAINT "ticket_reservation_id_reservation_id_fk" FOREIGN KEY ("reservation_id") REFERENCES "public"."reservation"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "ticket" ADD CONSTRAINT "ticket_performance_id_seat_label_seat_performance_id_label_fk" FOREIGN KEY ("performance_id","seat_label") REFERENCES "public"."seat"("performance_id","label") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "performance" ADD CONSTRAINT "performance_show_starts" UNIQUE("show_id","starts_at");--> statement-breakpoint
ALTER TABLE "performance" ADD CONSTRAINT "performance_show_has_start" CHECK ("performance"."show_id" is null or "performance"."starts_at" is not null);