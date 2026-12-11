-- CreateSchema
CREATE SCHEMA IF NOT EXISTS "public";

-- CreateEnum
CREATE TYPE "HireStatus" AS ENUM ('ACTIVE', 'COMPLETED', 'LEFT');

-- CreateEnum
CREATE TYPE "LeftReason" AS ENUM ('MANAGER', 'WORK_CULTURE', 'TEAM', 'PAY', 'PERSONAL');

-- CreateEnum
CREATE TYPE "ActionStatus" AS ENUM ('OPEN', 'IN_PROGRESS', 'DONE', 'DISMISSED');

-- CreateEnum
CREATE TYPE "ActionSource" AS ENUM ('AI', 'HR');

-- CreateTable
CREATE TABLE "new_hires" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "email" TEXT NOT NULL,
    "role" TEXT NOT NULL,
    "department" TEXT NOT NULL,
    "manager_name" TEXT NOT NULL,
    "start_date" TIMESTAMP(3) NOT NULL,
    "status" "HireStatus" NOT NULL DEFAULT 'ACTIVE',
    "left_date" TIMESTAMP(3),
    "left_reason" "LeftReason",
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "new_hires_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "tasks" (
    "id" TEXT NOT NULL,
    "new_hire_id" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "description" TEXT,
    "due_date" TIMESTAMP(3) NOT NULL,
    "completed" BOOLEAN NOT NULL DEFAULT false,
    "completed_at" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "tasks_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "check_ins" (
    "id" TEXT NOT NULL,
    "new_hire_id" TEXT NOT NULL,
    "day_number" INTEGER NOT NULL,
    "scheduled_date" TIMESTAMP(3) NOT NULL,
    "completed" BOOLEAN NOT NULL DEFAULT false,
    "manager_score" INTEGER,
    "team_score" INTEGER,
    "environment_score" INTEGER,
    "comments" TEXT,
    "completed_at" TIMESTAMP(3),
    "ai_analysis" JSONB,

    CONSTRAINT "check_ins_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "hire_briefings" (
    "id" TEXT NOT NULL,
    "new_hire_id" TEXT NOT NULL,
    "flight_risk" INTEGER NOT NULL,
    "summary" TEXT NOT NULL,
    "concerns" JSONB NOT NULL,
    "positives" JSONB NOT NULL,
    "recommended_actions" JSONB NOT NULL,
    "source" TEXT NOT NULL DEFAULT 'heuristic',
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "hire_briefings_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "action_items" (
    "id" TEXT NOT NULL,
    "new_hire_id" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "detail" TEXT,
    "owner" TEXT,
    "due_date" TIMESTAMP(3),
    "status" "ActionStatus" NOT NULL DEFAULT 'OPEN',
    "source" "ActionSource" NOT NULL DEFAULT 'HR',
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "completed_at" TIMESTAMP(3),

    CONSTRAINT "action_items_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "new_hires_email_key" ON "new_hires"("email");

-- CreateIndex
CREATE INDEX "tasks_new_hire_id_idx" ON "tasks"("new_hire_id");

-- CreateIndex
CREATE INDEX "check_ins_new_hire_id_idx" ON "check_ins"("new_hire_id");

-- CreateIndex
CREATE UNIQUE INDEX "check_ins_new_hire_id_day_number_key" ON "check_ins"("new_hire_id", "day_number");

-- CreateIndex
CREATE UNIQUE INDEX "hire_briefings_new_hire_id_key" ON "hire_briefings"("new_hire_id");

-- CreateIndex
CREATE INDEX "action_items_new_hire_id_idx" ON "action_items"("new_hire_id");

-- AddForeignKey
ALTER TABLE "tasks" ADD CONSTRAINT "tasks_new_hire_id_fkey" FOREIGN KEY ("new_hire_id") REFERENCES "new_hires"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "check_ins" ADD CONSTRAINT "check_ins_new_hire_id_fkey" FOREIGN KEY ("new_hire_id") REFERENCES "new_hires"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "hire_briefings" ADD CONSTRAINT "hire_briefings_new_hire_id_fkey" FOREIGN KEY ("new_hire_id") REFERENCES "new_hires"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "action_items" ADD CONSTRAINT "action_items_new_hire_id_fkey" FOREIGN KEY ("new_hire_id") REFERENCES "new_hires"("id") ON DELETE CASCADE ON UPDATE CASCADE;

