-- CreateTable
CREATE TABLE "discovery_filter_settings" (
    "user_id" UUID NOT NULL,
    "filters" JSONB NOT NULL DEFAULT '{}',
    "dealbreakers" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "run_out" BOOLEAN NOT NULL DEFAULT false,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "discovery_filter_settings_pkey" PRIMARY KEY ("user_id")
);

-- AddForeignKey
ALTER TABLE "discovery_filter_settings" ADD CONSTRAINT "discovery_filter_settings_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

