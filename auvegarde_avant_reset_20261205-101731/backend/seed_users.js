const prisma = require("./src/prismaClient");
const bcrypt = require("bcryptjs");

async function seedUsers() {
  try {
    const users = [
      {
        name: "Admin",
        surname: "System",
        email: "admin@example.com",
        password: await bcrypt.hash("admin123", 10),
        role: "admin",
        phone: "+213770000000",
        department: "IT",
        job_title: "Administrator",
        office: "HQ",
        block_number: "A",
        is_active: true,
      },
      {
        name: "Chef",
        surname: "Service",
        email: "chef@example.com",
        password: await bcrypt.hash("chef123", 10),
        role: "chef_service",
        phone: "+213770000001",
        department: "Support",
        job_title: "Service Chief",
        office: "HQ",
        block_number: "B",
        is_active: true,
      },
      {
        name: "Employe",
        surname: "Test",
        email: "employe@example.com",
        password: await bcrypt.hash("employe123", 10),
        role: "employee",
        phone: "+213770000002",
        department: "Support",
        job_title: "Employee",
        office: "HQ",
        block_number: "C",
        is_active: true,
      },
      {
        name: "Manager",
        surname: "Test",
        email: "manager@example.com",
        password: await bcrypt.hash("manager123", 10),
        role: "manager",
        phone: "+213770000003",
        department: "Support",
        job_title: "Manager",
        office: "HQ",
        block_number: "D",
        is_active: true,
      },
      {
        name: "Technicien",
        surname: "Test",
        email: "technicien@example.com",
        password: await bcrypt.hash("technicien123", 10),
        role: "technician",
        phone: "+213770000004",
        department: "Support",
        job_title: "Technician",
        office: "HQ",
        block_number: "E",
        is_active: true,
      },
    ];

    for (const user of users) {
      try {
        await prisma.users.upsert({
          where: { email: user.email },
          update: user,
          create: user,
        });
        console.log(`✓ User created/updated: ${user.email}`);
      } catch (error) {
        console.error(`✗ Error with ${user.email}:`, error.message);
      }
    }

    console.log("✓ Database seeded successfully!");
  } catch (error) {
    console.error("✗ Seeding error:", error);
  } finally {
    await prisma.$disconnect();
  }
}

seedUsers();
