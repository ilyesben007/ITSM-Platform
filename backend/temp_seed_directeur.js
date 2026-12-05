const bcrypt = require('bcryptjs');
const { PrismaClient } = require('@prisma/client');
const prisma = new PrismaClient();

(async () => {
  await prisma.$connect();
  const email = 'directeur@example.com';
  const existing = await prisma.users.findUnique({ where: { email } });

  if (!existing) {
    const password = await bcrypt.hash('directeur123', 10);
    await prisma.users.create({
      data: {
        email,
        password,
        name: 'Directeur',
        surname: 'Test',
        role: 'admin',
        is_active: true,
      },
    });
    console.log('CREATED directeur@example.com');
  } else {
    console.log('EXISTS directeur@example.com');
  }

  await prisma.$disconnect();
})().catch((e) => {
  console.error(e.message);
  process.exit(1);
});
