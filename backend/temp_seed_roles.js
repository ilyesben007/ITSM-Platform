const bcrypt = require('bcryptjs');
const { PrismaClient } = require('@prisma/client');
const prisma = new PrismaClient();

(async () => {
  await prisma.$connect();

  const users = [
    { email: 'chef@example.com', password: 'chef123', name: 'Chef', surname: 'Service', role: 'chef_service' },
    { email: 'employe@example.com', password: 'employe123', name: 'Employe', surname: 'Test', role: 'employee' },
    { email: 'manager@example.com', password: 'manager123', name: 'Manager', surname: 'Test', role: 'manager' },
    { email: 'technicien@example.com', password: 'technicien123', name: 'Technicien', surname: 'Test', role: 'technician' },
  ];

  for (const user of users) {
    const existing = await prisma.users.findUnique({ where: { email: user.email } });
    if (!existing) {
      const password = await bcrypt.hash(user.password, 10);
      await prisma.users.create({
        data: {
          email: user.email,
          password,
          name: user.name,
          surname: user.surname,
          role: user.role,
          is_active: true,
        },
      });
      console.log(`CREATED ${user.email} (${user.role})`);
    } else {
      console.log(`EXISTS ${user.email} (${existing.role})`);
    }
  }

  await prisma.$disconnect();
})().catch((e) => {
  console.error(e.message);
  process.exit(1);
});
