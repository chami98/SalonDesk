-- First-run progress, one row per person. People without a row who already belong
-- to a salon joined before this existed and are treated as done.
CREATE TABLE "UserOnboarding" (
    "userId" UUID NOT NULL,
    "step" TEXT NOT NULL DEFAULT 'welcome',
    "completedAt" TIMESTAMPTZ,
    "tourDoneAt" TIMESTAMPTZ,
    "createdAt" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "UserOnboarding_pkey" PRIMARY KEY ("userId")
);

ALTER TABLE "UserOnboarding" ADD CONSTRAINT "UserOnboarding_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "UserOnboarding" ENABLE ROW LEVEL SECURITY;
CREATE POLICY own_row ON "UserOnboarding" USING ("userId" = app_user_id()) WITH CHECK ("userId" = app_user_id());
