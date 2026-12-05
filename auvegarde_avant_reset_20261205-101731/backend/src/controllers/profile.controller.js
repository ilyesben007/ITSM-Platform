const prisma = require("../prismaClient");

const getProfile = async (req, res) => {
  try {
    const user = await prisma.users.findUnique({
      where: { id: req.user.id },
      select: {
        id: true,
        name: true,
        surname: true,
        email: true,
        role: true,
        is_active: true,
        service_id: true,
        phone: true,
        block_number: true,
        office: true,
        job_title: true,
        department: true,
        services: { select: { id: true, name: true } },
      },
    });

    if (!user)
      return res.status(404).json({ message: "Utilisateur introuvable" });

    const { services, ...profile } = user;
    return res.json({ ...profile, service: services });
  } catch (err) {
    console.error("PROFILE ERROR:", err);
    return res.status(500).json({ message: "Impossible de charger le profil." });
  }
};

module.exports = { getProfile };