CREATE TABLE "commitments" (
	"id" bigserial PRIMARY KEY NOT NULL,
	"commitment_year" smallint NOT NULL,
	"commitment_uo_code" text NOT NULL,
	"commitment_number" text NOT NULL,
	"commitment_date" date,
	"committed_amount" numeric(19, 4) NOT NULL,
	"legal_instrument_code" text,
	"bidding_year" smallint,
	"bidding_modality_code" text,
	"bidding_number" text,
	"description_raw" text NOT NULL,
	"description_masked" text NOT NULL,
	"description_normalized" text NOT NULL,
	"budget_classification" text NOT NULL,
	"uo_code" text NOT NULL,
	"uo_name" text NOT NULL,
	"uo_name_normalized" text NOT NULL,
	"ua_code" text NOT NULL,
	"ua_name" text NOT NULL,
	"function_code" text NOT NULL,
	"subfunction_code" text NOT NULL,
	"subfunction_name" text NOT NULL,
	"program_code" text NOT NULL,
	"program_name" text NOT NULL,
	"action_code" text NOT NULL,
	"action_name" text NOT NULL,
	"subaction_code" text NOT NULL,
	"subaction_name" text NOT NULL,
	"expense_nature_code" text NOT NULL,
	"economic_category_code" text NOT NULL,
	"economic_category_name" text NOT NULL,
	"expense_group_code" text NOT NULL,
	"expense_group_name" text NOT NULL,
	"application_modality_code" text NOT NULL,
	"application_modality_name" text NOT NULL,
	"expense_element_code" text NOT NULL,
	"expense_element_name" text NOT NULL,
	"expense_item_code" text NOT NULL,
	"expense_item_name" text NOT NULL,
	"funding_source_code" text,
	"funding_source_name" text,
	"siafic_source_group_code" text,
	"siafic_source_group_name" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "expense_payments" (
	"id" bigserial PRIMARY KEY NOT NULL,
	"commitment_id" bigint NOT NULL,
	"source_file_id" integer NOT NULL,
	"row_hash" char(64) NOT NULL,
	"fiscal_year" smallint NOT NULL,
	"committed_cancelled_amount" numeric(19, 4) NOT NULL,
	"settlement_year" smallint,
	"settlement_uo_code" text,
	"settlement_number" text,
	"settlement_date" date,
	"settled_amount" numeric(19, 4) NOT NULL,
	"settled_cancelled_amount" numeric(19, 4) NOT NULL,
	"payment_order_year" smallint,
	"payment_order_number" text,
	"payment_date" date,
	"paid_amount" numeric(19, 4) NOT NULL,
	"supplier_name" text,
	"supplier_name_normalized" text,
	"supplier_document" text,
	"supplier_document_masked" text,
	"supplier_type" text DEFAULT 'UNKNOWN' NOT NULL,
	"source_row_number" integer NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "expense_payments_row_hash_unique" UNIQUE("row_hash")
);
--> statement-breakpoint
CREATE TABLE "source_files" (
	"id" serial PRIMARY KEY NOT NULL,
	"file_name" text NOT NULL,
	"source_url" text NOT NULL,
	"release_url" text,
	"sha256" char(64) NOT NULL,
	"size_bytes" bigint NOT NULL,
	"row_count" integer DEFAULT 0 NOT NULL,
	"imported_rows" integer DEFAULT 0 NOT NULL,
	"skipped_rows" integer DEFAULT 0 NOT NULL,
	"status" text DEFAULT 'importing' NOT NULL,
	"error_message" text,
	"downloaded_at" timestamp with time zone,
	"imported_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "source_files_sha256_unique" UNIQUE("sha256")
);
--> statement-breakpoint
ALTER TABLE "expense_payments" ADD CONSTRAINT "expense_payments_commitment_id_commitments_id_fk" FOREIGN KEY ("commitment_id") REFERENCES "public"."commitments"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "expense_payments" ADD CONSTRAINT "expense_payments_source_file_id_source_files_id_fk" FOREIGN KEY ("source_file_id") REFERENCES "public"."source_files"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "commitments_natural_key_uidx" ON "commitments" USING btree ("commitment_year","commitment_uo_code","commitment_number");--> statement-breakpoint
CREATE INDEX "commitments_uo_norm_idx" ON "commitments" USING btree ("uo_name_normalized");--> statement-breakpoint
CREATE INDEX "commitments_uo_code_idx" ON "commitments" USING btree ("uo_code");--> statement-breakpoint
CREATE INDEX "expense_payments_commitment_id_idx" ON "expense_payments" USING btree ("commitment_id");--> statement-breakpoint
CREATE INDEX "expense_payments_fiscal_year_idx" ON "expense_payments" USING btree ("fiscal_year");--> statement-breakpoint
CREATE INDEX "expense_payments_payment_date_idx" ON "expense_payments" USING btree ("payment_date");--> statement-breakpoint
CREATE INDEX "expense_payments_year_date_idx" ON "expense_payments" USING btree ("fiscal_year","payment_date");--> statement-breakpoint
CREATE INDEX "expense_payments_supplier_doc_idx" ON "expense_payments" USING btree ("supplier_document");--> statement-breakpoint
CREATE INDEX "expense_payments_supplier_name_norm_idx" ON "expense_payments" USING btree ("supplier_name_normalized");