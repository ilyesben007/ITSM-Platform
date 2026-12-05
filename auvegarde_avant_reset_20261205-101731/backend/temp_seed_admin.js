const bcrypt = require('bcryptjs');
const { PrismaClient } = require('@prisma/client');
const prisma = new PrismaClient();

(async () => {
  await prisma.$connect();
  const email = 'admin@example.com';
  const existing = await prisma.users.findUnique({ where: { email } });

  if (!existing) {
    const password = await bcrypt.hash('admin123', 10);
    await prisma.users.create({
      data: {
        email,
        password,
        name: 'Admin',
        surname: 'System',
        role: 'admin',
        is_active: true,
      },
    });
    console.log('CREATED_ADMIN');
  } else {
    console.log('ADMIN_EXISTS');
  }

  await prisma.$disconnect();
})().catch((e) => {
  console.error(e.message);
  process.exit(1);
});
