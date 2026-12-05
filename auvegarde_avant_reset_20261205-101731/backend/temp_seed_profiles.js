const { PrismaClient } = require('@prisma/client');
const prisma = new PrismaClient();

(async () => {
  await prisma.$connect();

  const services = [
    { name: 'IT Support' },
    { name: 'Direction' },
    { name: 'Finance' },
    { name: 'RH' },
  ];

  for (const service of services) {
    await prisma.services.upsert({
      where: { name: service.name },
      update: {},
      create: { name: service.name },
    });
  }

  const serviceMap = {
    'IT Support': await prisma.services.findUnique({ where: { name: 'IT Support' } }),
    Direction: await prisma.services.findUnique({ where: { name: 'Direction' } }),
    Finance: await prisma.services.findUnique({ where: { name: 'Finance' } }),
    RH: await prisma.services.findUnique({ where: { name: 'RH' } }),
  };

  const profiles = [
    {
      email: 'admin@example.com',
      name: 'Admin',
      surname: 'Système',
      phone: '+213 0555 000 001',
      department: 'Administration',
      job_title: 'Administrateur',
      office: 'Bureau 01',
      block_number: 'A1',
      service_id: serviceMap['IT Support'].id,
    },
    {
      email: 'chef@example.com',
      name: 'Chef',
      surname: 'Service',
      phone: '+213 0555 000 002',
      department: 'Support IT',
      job_title: 'Chef de service',
      office: 'Bureau 02',
      block_number: 'A2',
      service_id: serviceMap['IT Support'].id,
    },
    {
      email: 'employe@example.com',
      name: 'Employé',
      surname: 'Test',
      phone: '+213 0555 000 003',
      department: 'Support IT',
      job_title: 'Employé',
      office: 'Bureau 03',
      block_number: 'A3',
      service_id: serviceMap['IT Support'].id,
    },
    {
      email: 'manager@example.com',
      name: 'Manager',
      surname: 'Test',
      phone: '+213 0555 000 004',
      department: 'Opérations',
      job_title: 'Manager',
      office: 'Bureau 04',
      block_number: 'B1',
      service_id: serviceMap['IT Support'].id,
    },
    {
      email: 'technicien@example.com',
      name: 'Technicien',
      surname: 'Test',
      phone: '+213 0555 000 005',
      department: 'Infrastructure',
      job_title: 'Technicien',
      office: 'Bureau 05',
      block_number: 'B2',
      service_id: serviceMap['IT Support'].id,
    },
    {
      email: 'directeur@example.com',
      name: 'Directeur',
      surname: 'Test',
      phone: '+213 0555 000 006',
      department: 'Direction générale',
      job_title: 'Directeur',
      office: 'Bureau 06',
      block_number: 'C1',
      service_id: serviceMap.Direction.id,
    },
  ];

  for (const profile of profiles) {
    await prisma.users.update({
      where: { email: profile.email },
      data: {
        name: profile.name,
        surname: profile.surname,
        phone: profile.phone,
        department: profile.department,
        job_title: profile.job_title,
        office: profile.office,
        block_number: profile.block_number,
        service_id: profile.service_id,
      },
    });
    console.log(`PROFILE_OK ${profile.email}`);
  }

  await prisma.$disconnect();
})().catch((e) => {
  console.error(e.message);
  process.exit(1);
});
