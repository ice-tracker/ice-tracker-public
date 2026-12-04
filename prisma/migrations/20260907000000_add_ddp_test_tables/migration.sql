-- CreateTable
CREATE TABLE "Test_Arrest" (
    "id" SERIAL NOT NULL,
    "ApprehensionDate" TEXT NOT NULL,
    "ApprehensionTime" TEXT,
    "BirthYear" INTEGER NOT NULL,
    "Gender" TEXT NOT NULL,
    "CitizenshipCountry" TEXT NOT NULL,
    "ApprehensionSiteLandmark" TEXT NOT NULL DEFAULT 'Unknown',

    CONSTRAINT "Test_Arrest_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Test_Detainer" (
    "id" SERIAL NOT NULL,
    "Date" TEXT NOT NULL,
    "BirthYear" INTEGER NOT NULL,
    "Gender" TEXT NOT NULL,
    "CitizenshipCountry" TEXT NOT NULL,
    "DetentionFacility" TEXT NOT NULL,
    "FacilityCity" TEXT NOT NULL DEFAULT 'Unknown',

    CONSTRAINT "Test_Detainer_pkey" PRIMARY KEY ("id")
);
