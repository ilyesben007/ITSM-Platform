const fs = require("fs");
const bcrypt = require("bcryptjs");

const prisma = require("../src/prismaClient");

async function ensureDemoUsers() {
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
    await prisma.users.upsert({
      where: { email: user.email },
      update: user,
      create: user,
    });
  }

  console.log("Demo accounts ensured");
}

async function main() {
  // Services
  const services = JSON.parse(fs.readFileSync("prisma/seed/services.json", "utf-8"));
  await prisma.services.createMany({ data: services, skipDuplicates: true });

  // Users
  const users = JSON.parse(fs.readFileSync("prisma/seed/users.json", "utf-8"));
  for (const user of users) {
    await prisma.users.upsert({
      where: { email: user.email },
      update: user,
      create: user,
    });
  }

  await ensureDemoUsers();

  // Tickets
  const tickets = JSON.parse(fs.readFileSync("prisma/seed/tickets.json", "utf-8"));
  await prisma.ticket.createMany({ data: tickets });

  // Ticket comments
  const comments = JSON.parse(fs.readFileSync("prisma/seed/ticket_comments.json", "utf-8"));
  await prisma.ticket_comments.createMany({ data: comments });

  // Attachments
  const attachments = JSON.parse(fs.readFileSync("prisma/seed/ticket_attachments.json", "utf-8"));
  await prisma.ticket_attachments.createMany({ data: attachments });

  // Assignment history
  const history = JSON.parse(fs.readFileSync("prisma/seed/ticket_assignments_history.json", "utf-8"));
  await prisma.ticket_assignments_history.createMany({ data: history });

  // SLA Config
  const slaConfig = JSON.parse(fs.readFileSync("prisma/seed/slaConfig.json", "utf-8"));
  await prisma.sla_config.createMany({ data: slaConfig, skipDuplicates: true });

  console.log("Database seeded successfully!");
}

main()
  .catch(e => console.error(e))
  .finally(() => prisma.$disconnect());