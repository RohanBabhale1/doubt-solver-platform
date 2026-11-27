CREATE TABLE "doubt_views" (
 "doubtId" TEXT NOT NULL,
 "viewerKey" TEXT NOT NULL,
 CONSTRAINT "doubt_views_pkey" PRIMARY KEY ("doubtId", "viewerKey"),
 CONSTRAINT "doubt_views_doubtId_fkey" FOREIGN KEY ("doubtId") REFERENCES "doubts"("id") ON DELETE CASCADE ON UPDATE CASCADE
);
INSERT INTO "doubt_views" ("doubtId", "viewerKey") SELECT DISTINCT "doubtId", 'user:' || "authorId" FROM "replies";
UPDATE "doubts" d SET "viewCount" = GREATEST(d."viewCount", (SELECT count(*)::integer FROM "doubt_views" v WHERE v."doubtId"=d.id));
