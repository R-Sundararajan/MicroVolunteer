CREATE TYPE "public"."campus_affiliation" AS ENUM('Undergraduate student', 'Postgraduate student', 'Research student', 'Other campus member');--> statement-breakpoint
CREATE TYPE "public"."category" AS ENUM('environment', 'essential', 'academic', 'community', 'accessibility', 'other');--> statement-breakpoint
CREATE TYPE "public"."image_kind" AS ENUM('request', 'completion');--> statement-breakpoint
CREATE TYPE "public"."campus_location" AS ENUM('Main Gate', 'Central Library', 'Academic Blocks', 'Hostel Common Areas', 'Student Centre', 'Sports Grounds', 'Other Campus Area');--> statement-breakpoint
CREATE TYPE "public"."contact_method" AS ENUM('email', 'phone');--> statement-breakpoint
CREATE TYPE "public"."report_reason" AS ENUM('Unsafe activity', 'Personal information', 'Harassment', 'Spam or unrelated', 'Other');--> statement-breakpoint
CREATE TYPE "public"."request_status" AS ENUM('OPEN', 'CLAIMED', 'AWAITING_CONFIRMATION', 'COMPLETED', 'CANCELLED');--> statement-breakpoint
CREATE TABLE "private_contacts" (
	"user_id" uuid PRIMARY KEY NOT NULL,
	"email" text NOT NULL,
	"phone" text,
	"method" "contact_method" DEFAULT 'email' NOT NULL,
	CONSTRAINT "private_contacts_email_unique" UNIQUE("email"),
	CONSTRAINT "private_contact_phone_required" CHECK ("private_contacts"."method" <> 'phone' or "private_contacts"."phone" is not null)
);
--> statement-breakpoint
CREATE TABLE "request_images" (
	"request_id" uuid NOT NULL,
	"kind" "image_kind" NOT NULL,
	"bytes" "bytea" NOT NULL,
	CONSTRAINT "request_images_request_id_kind_pk" PRIMARY KEY("request_id","kind"),
	CONSTRAINT "request_image_bytes" CHECK (octet_length("request_images"."bytes") between 1 and 524288)
);
--> statement-breakpoint
CREATE TABLE "profiles" (
	"user_id" uuid PRIMARY KEY NOT NULL,
	"name" text NOT NULL,
	"affiliation" "campus_affiliation" NOT NULL,
	CONSTRAINT "profile_name_length" CHECK (length("profiles"."name") between 2 and 70)
);
--> statement-breakpoint
CREATE TABLE "reports" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"request_id" uuid NOT NULL,
	"reporter_id" uuid NOT NULL,
	"reason" "report_reason" NOT NULL,
	"details" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"reviewed_at" timestamp with time zone,
	"reviewer_id" uuid,
	"resolution" text,
	CONSTRAINT "one_report_per_user_per_request" UNIQUE("request_id","reporter_id")
);
--> statement-breakpoint
CREATE TABLE "requests" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"requester_id" uuid NOT NULL,
	"volunteer_id" uuid,
	"status" "request_status" DEFAULT 'OPEN' NOT NULL,
	"title" text NOT NULL,
	"description" text NOT NULL,
	"category" "category" NOT NULL,
	"location" "campus_location" NOT NULL,
	"minutes" integer NOT NULL,
	"deadline" timestamp with time zone,
	"contact_method" "contact_method" NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"claimed_at" timestamp with time zone,
	"submitted_at" timestamp with time zone,
	"completed_at" timestamp with time zone,
	"cancelled_at" timestamp with time zone,
	"hidden_at" timestamp with time zone,
	CONSTRAINT "request_bounds" CHECK (length("requests"."title") between 5 and 90 and length("requests"."description") between 20 and 1200 and "requests"."minutes" between 1 and 240),
	CONSTRAINT "request_distinct_users" CHECK ("requests"."requester_id" <> "requests"."volunteer_id"),
	CONSTRAINT "request_participant_state" CHECK (("requests"."status" in ('CLAIMED', 'AWAITING_CONFIRMATION', 'COMPLETED')) = ("requests"."volunteer_id" is not null) and ("requests"."volunteer_id" is null) = ("requests"."claimed_at" is null)),
	CONSTRAINT "request_timestamp_state" CHECK (("requests"."status" in ('AWAITING_CONFIRMATION', 'COMPLETED')) = ("requests"."submitted_at" is not null) and ("requests"."status" = 'COMPLETED') = ("requests"."completed_at" is not null) and ("requests"."status" = 'CANCELLED') = ("requests"."cancelled_at" is not null))
);
--> statement-breakpoint
CREATE TABLE "sessions" (
	"digest" text PRIMARY KEY NOT NULL,
	"user_id" uuid NOT NULL,
	"expires_at" timestamp with time zone NOT NULL
);
--> statement-breakpoint
CREATE TABLE "users" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"verified_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "verification_tokens" (
	"digest" text PRIMARY KEY NOT NULL,
	"email" text NOT NULL,
	"expires_at" timestamp with time zone NOT NULL
);
--> statement-breakpoint
ALTER TABLE "private_contacts" ADD CONSTRAINT "private_contacts_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "request_images" ADD CONSTRAINT "request_images_request_id_requests_id_fk" FOREIGN KEY ("request_id") REFERENCES "public"."requests"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "profiles" ADD CONSTRAINT "profiles_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "reports" ADD CONSTRAINT "reports_request_id_requests_id_fk" FOREIGN KEY ("request_id") REFERENCES "public"."requests"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "reports" ADD CONSTRAINT "reports_reporter_id_users_id_fk" FOREIGN KEY ("reporter_id") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "reports" ADD CONSTRAINT "reports_reviewer_id_users_id_fk" FOREIGN KEY ("reviewer_id") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "requests" ADD CONSTRAINT "requests_requester_id_users_id_fk" FOREIGN KEY ("requester_id") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "requests" ADD CONSTRAINT "requests_volunteer_id_users_id_fk" FOREIGN KEY ("volunteer_id") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "sessions" ADD CONSTRAINT "sessions_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "report_review_queue" ON "reports" USING btree ("created_at") WHERE "reports"."reviewed_at" is null;--> statement-breakpoint
CREATE INDEX "report_request" ON "reports" USING btree ("request_id");--> statement-breakpoint
CREATE INDEX "request_feed" ON "requests" USING btree ("status","created_at" DESC NULLS LAST) WHERE "requests"."hidden_at" is null;--> statement-breakpoint
CREATE INDEX "request_open_filters" ON "requests" USING btree ("category","location","minutes") WHERE "requests"."hidden_at" is null and "requests"."status" = 'OPEN';--> statement-breakpoint
CREATE INDEX "request_owner_history" ON "requests" USING btree ("requester_id","updated_at" DESC NULLS LAST);--> statement-breakpoint
CREATE INDEX "request_volunteer_history" ON "requests" USING btree ("volunteer_id","updated_at" DESC NULLS LAST);--> statement-breakpoint
CREATE INDEX "session_expiry" ON "sessions" USING btree ("expires_at");--> statement-breakpoint
CREATE INDEX "session_user" ON "sessions" USING btree ("user_id");--> statement-breakpoint
CREATE INDEX "verification_expiry" ON "verification_tokens" USING btree ("expires_at");