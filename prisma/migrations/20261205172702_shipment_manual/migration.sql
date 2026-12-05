-- AlterTable
ALTER TABLE "shipments" ADD COLUMN     "created_via_api" BOOLEAN NOT NULL DEFAULT false,
ALTER COLUMN "weight_grams" DROP NOT NULL,
ALTER COLUMN "length_cm" DROP NOT NULL,
ALTER COLUMN "width_cm" DROP NOT NULL,
ALTER COLUMN "height_cm" DROP NOT NULL,
ALTER COLUMN "declared_value" DROP NOT NULL;
