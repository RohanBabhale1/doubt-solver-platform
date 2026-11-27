ALTER TABLE "users"
  ADD COLUMN "emailVerified" BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN "emailVerifiedAt" TIMESTAMP(3),
  ADD COLUMN "verificationTokenHash" TEXT,
  ADD COLUMN "verificationExpiresAt" TIMESTAMP(3),
  ADD COLUMN "isDemo" BOOLEAN NOT NULL DEFAULT false;
CREATE UNIQUE INDEX "users_verificationTokenHash_key" ON "users"("verificationTokenHash");
-- Preserve fictional showcase content, but explicitly disable these logins and email delivery.
UPDATE "users" SET "isDemo" = true
WHERE "email" IN ('sample-0@doubtsolve.example','sample-1@doubtsolve.example',
'sample-2@doubtsolve.example','sample-3@doubtsolve.example','sample-4@doubtsolve.example','sample-5@doubtsolve.example');

CREATE TABLE "media_deletions" (
  "id" TEXT NOT NULL,
  "url" TEXT NOT NULL,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "media_deletions_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "media_deletions_url_key" ON "media_deletions"("url");
