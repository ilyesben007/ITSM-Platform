const prisma = require("../prismaClient");
const bcrypt = require("bcrypt");

const safeUserSelect = {
  id: true,
  name: true,
  surname: true,
  email: true,
  role: true,
  department: true,
  phone: true,
  job_title: true,
  office: true,
  block_number: true,
  service_id: true,
  is_active: true,
  created_at: true,
};

const normalizeEmail = (email) => (typeof email === "string" ? email.trim().toLowerCase() : "");

const requiresService = (role) => ["technician", "manager"].includes(String(role || "").trim().toLowerCase());

const findEmailConflict = async (email, excludeUserId = null) => {
  const normalizedEmail = normalizeEmail(email);
  if (!normalizedEmail) return null;

  const matches = await prisma.users.findMany({
    where: {
      email: {
        equals: normalizedEmail,
        mode: "insensitive",
      },
    },
    select: { id: true, email: true },
  });

  return matches.find((user) => user.id !== excludeUserId) || null;
};

// GET ALL USERS
exports.getAllUsers = async (req, res) => {
  try {
    const users = await prisma.users.findMany({
      select: safeUserSelect,
      orderBy: {
        created_at: "desc",
      },
    });

    return res.json(users);
  } catch (error) {
    console.error("[GET /api/users] error", error);
    return res.status(500).json({ error: error.message || "Erreur serveur" });
  }
};

// GET ALL SERVICES for dropdowns
exports.getServices = async (req, res) => {
  try {
    const services = await prisma.services.findMany({
      select: { id: true, name: true },
      orderBy: { name: 'asc' }
    });
    res.json(services);
  } catch (error) {
    console.error('Get services error:', error);
    res.status(500).json({ error: "Erreur serveur" });
  }
};

// CREATE USER
exports.createUser = async (req, res) => {
  const { name, surname, email, role, department, phone, job_title, office, block_number, service_id, password } = req.body;

  const parsedServiceId = service_id ? parseInt(service_id, 10) : null;
  const normalizedRole = String(role || "").trim();
  const normalizedEmail = normalizeEmail(email);

  if (typeof password !== "string" || !password.trim()) {
    return res.status(400).json({ error: "Mot de passe obligatoire." });
  }

  if (requiresService(normalizedRole) && !parsedServiceId) {
    return res.status(400).json({ error: "Service obligatoire pour ce rôle." });
  }

  if (parsedServiceId) {
    const service = await prisma.services.findUnique({ where: { id: parsedServiceId } });
    if (!service) {
      return res.status(400).json({ error: "Service sélectionné n'existe pas." });
    }
  }

  const existingUser = await findEmailConflict(normalizedEmail);
  if (existingUser) {
    return res.status(409).json({ error: "Email déjà utilisé." });
  }

  try {
    const newUser = await prisma.users.create({
      data: {
        name,
        surname,
        email: normalizedEmail,
        role: normalizedRole,
        department,
        phone,
        job_title,
        office,
        block_number,
        service_id: requiresService(normalizedRole) ? parsedServiceId : null,
        password: await bcrypt.hash(password, 10),
      },
      select: safeUserSelect,
    });

    return res.status(201).json(newUser);
  } catch (error) {
    console.error(`[POST /api/users] error for ${normalizedEmail}:`, error);
    return res.status(500).json({ error: "Erreur création utilisateur: " + (error.code || error.message) });
  }
};

// UPDATE USER
exports.updateUser = async (req, res) => {
  const id = parseInt(req.params.id);
  const { name, surname, email, role, department, phone, job_title, office, block_number, service_id, password } = req.body;

  const parsedServiceId = service_id ? parseInt(service_id, 10) : null;
  const normalizedRole = String(role || "").trim();
  const normalizedEmail = normalizeEmail(email);

  if (requiresService(normalizedRole) && !parsedServiceId) {
    return res.status(400).json({ error: "Service obligatoire pour ce rôle." });
  }

  if (parsedServiceId) {
    const service = await prisma.services.findUnique({ where: { id: parsedServiceId } });
    if (!service) {
      return res.status(400).json({ error: "Service sélectionné n'existe pas." });
    }
  }

  const existingUser = await findEmailConflict(normalizedEmail, id);
  if (existingUser) {
    return res.status(409).json({ error: "Email déjà utilisé." });
  }

  try {
    const updateData = {
      name,
      surname,
      email: normalizedEmail,
      role: normalizedRole,
      department,
      phone,
      job_title,
      office,
      block_number,
      service_id: requiresService(normalizedRole) ? parsedServiceId : null,
    };
    if (password && password.trim()) {
      updateData.password = await bcrypt.hash(password, 10);
    }

    const updatedUser = await prisma.users.update({
      where: { id },
      data: updateData,
      select: safeUserSelect,
    });
    return res.json(updatedUser);
  } catch (error) {
    console.error(`UpdateUser error for id ${id}:`, error);
    return res.status(500).json({ error: "Erreur mise à jour: " + (error.code || error.message) });
  }
};

// TOGGLE ACTIVE
exports.toggleActive = async (req, res) => {
  const id = parseInt(req.params.id);

  try {
    const user = await prisma.users.findUnique({ where: { id } });

    const updated = await prisma.users.update({
      where: { id },
      data: {
        is_active: !user.is_active,
      },
      select: safeUserSelect,
    });

    return res.json(updated);
  } catch (error) {
    res.status(500).json({ error: "Erreur serveur" });
  }
};
