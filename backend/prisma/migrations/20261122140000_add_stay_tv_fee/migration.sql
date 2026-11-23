ALTER TABLE "estadias"
  ADD COLUMN "tv_fee" DECIMAL(10, 2),
  ADD COLUMN "tv_fee_paid" BOOLEAN NOT NULL DEFAULT FALSE,
  ADD CONSTRAINT "estadias_tv_fee_check"
    CHECK (("tv_fee" IS NULL AND NOT "tv_fee_paid") OR ("tv_fee" IS NOT NULL AND "tv_fee" > 0));
