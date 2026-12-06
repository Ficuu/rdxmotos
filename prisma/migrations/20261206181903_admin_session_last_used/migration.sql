-- AlterTable
ALTER TABLE "admin_sessions" ADD COLUMN     "last_used_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP;
