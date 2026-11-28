BEGIN;
-- Existing answers remain root replies; removing a parent preserves other authors' replies.
ALTER TABLE "replies" ADD COLUMN "parentReplyId" TEXT;
CREATE INDEX "replies_parentReplyId_idx" ON "replies"("parentReplyId");
ALTER TABLE "replies" ADD CONSTRAINT "replies_parentReplyId_fkey"
FOREIGN KEY ("parentReplyId") REFERENCES "replies"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- Preserve every doubt and its subject link when renaming or merging the category.
UPDATE "doubts" SET "subjectId" = other."id"
FROM "subjects" literature, "subjects" other
WHERE literature."name" = 'Literature' AND other."name" = 'Others'
AND "doubts"."subjectId" = literature."id";
DELETE FROM "subjects" WHERE "name" = 'Literature'
AND EXISTS (SELECT 1 FROM "subjects" WHERE "name" = 'Others');
UPDATE "subjects" SET "name" = 'Others' WHERE "name" = 'Literature';
INSERT INTO "subjects" ("id", "name", "iconEmoji", "colorHex")
SELECT 'subject-others', 'Others', '', '#E91E8C'
WHERE NOT EXISTS (SELECT 1 FROM "subjects" WHERE "name" = 'Others');

COMMIT;
