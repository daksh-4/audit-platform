const fs = require('fs');
const content = `generator client {
  provider = "prisma-client-js"
}

datasource db {
  provider = "sqlite"
  url      = "file:./dev.db"
}

model Audit {
  id               String          @id @default(cuid())
  title            String
  clinicalDomain   String
  targetPopulation String?
  createdAt        DateTime        @default(now())
  updatedAt        DateTime        @updatedAt
  questionnaires   Questionnaire[]
}

model Questionnaire {
  id        String     @id @default(cuid())
  auditId   String
  version   Int        @default(1)
  status    String     @default("DRAFT")
  createdAt DateTime   @default(now())
  updatedAt DateTime   @updatedAt

  audit     Audit      @relation(fields: [auditId], references: [id], onDelete: Cascade)
  questions Question[]
  
  @@unique([auditId, version])
}

model Question {
  id              String        @id @default(cuid())
  questionnaireId String
  orderId         Int
  text            String
  type            String
  required        Boolean       @default(true)
  metadata        String?
  justification   String?

  createdAt       DateTime      @default(now())
  updatedAt       DateTime      @updatedAt

  questionnaire   Questionnaire @relation(fields: [questionnaireId], references: [id], onDelete: Cascade)
}`;
fs.writeFileSync('prisma/schema.prisma', content);
