const express = require("express");
const prisma = require("../prismaClient");
const router = express.Router();
const multer = require("multer");
const path = require("path");
const fs = require("fs");
const { getMyTickets } = require("../controllers/ticket.controller");
const { getTicketDetailTech } = require("../controllers/technicien.controller");
const { employeeConfirmReply, employeeReply } = require("../controllers/employee.controller");
const { verifyToken } = require("../middleware/auth.middleware");
const {
  notifyAllManagersOfService,
  notifyAllTechsOfService,
  notifyTechAssigned,
  notifyEmployeeAssigned,
  notifyEmployeeTechTook, 
  notifyTechTicketUpdated, 
} = require("../controllers/notification.service");

// ── Working hours calculator (Sun–Thu, 08:00–16:00) ───────────────────────
// ── Working hours calculator (Sun–Thu, 08:00–16:00) ───────────────────────
function addWorkingHours(startDate, workingHours) {
const WORK_START = 7;  // 08:00 Algérie = 07:00 UTC
const WORK_END   = 15; // 16:00 Algérie = 15:00 UTC
  const WORK_DAYS  = new Set([0, 1, 2, 3, 4]); // Sun=0 Mon=1 Tue=2 Wed=3 Thu=4
  const TZ_OFFSET  = 0; // Algeria = UTC+1

  // Convert UTC ms to local hour/day
  const localHour = (d) => ((d.getUTCHours() + TZ_OFFSET) % 24);
  const localDay  = (d) => {
    const localMs = d.getTime() + TZ_OFFSET * 3600000;
    return new Date(localMs).getUTCDay();
  };
  const localMin  = (d) => d.getUTCMinutes();

  // Set local time on a date (modifies UTC internally)
  const setLocalHour = (d, h, m = 0) => {
    d.setTime(d.getTime() - localHour(d) * 3600000 - localMin(d) * 60000 + h * 3600000 + m * 60000);
  };

  let current   = new Date(startDate);
  let remaining = workingHours;

  while (remaining > 0) {
    const day  = localDay(current);
    const hour = localHour(current);
    const min  = localMin(current);

    // Skip Friday (5) & Saturday (6)
    if (!WORK_DAYS.has(day)) {
      // Jump to next day 08:00 local
      current.setTime(current.getTime() + (24 - hour + WORK_START) * 3600000 - min * 60000);
      continue;
    }

    // Before 08:00 local → jump to 08:00
    if (hour < WORK_START) {
      current.setTime(current.getTime() + (WORK_START - hour) * 3600000 - min * 60000);
      continue;
    }

    // After 16:00 local → jump to next day 08:00
    if (hour >= WORK_END) {
      current.setTime(current.getTime() + (24 - hour + WORK_START) * 3600000 - min * 60000);
      continue;
    }

    // Working hours left today
    const hoursLeftToday = WORK_END - hour - min / 60;
    if (remaining <= hoursLeftToday) {
      current.setTime(current.getTime() + remaining * 3600000);
      remaining = 0;
    } else {
      remaining -= hoursLeftToday;
      current.setTime(current.getTime() + hoursLeftToday * 3600000);
    }
  }

  return current;
}

// ── Multer for existing ticket replies (id known via :id param) ───────────
const storage = multer.diskStorage({
  destination: (req, file, cb) => {
    const dir = path.join(__dirname, `../../uploads/tickets/${req.params.id}`);
    fs.mkdirSync(dir, { recursive: true });
    cb(null, dir);
  },
  filename: (req, file, cb) => cb(null, `${Date.now()}-${path.basename(file.originalname).replace(/[^\w.-]/g, "_")}`),
});
const upload = multer({ storage });

// ── Multer for ticket creation (ticket id not known yet → temp dir) ───────
const storageCreate = multer.diskStorage({
  destination: (req, file, cb) => {
    // Use a request-scoped temp dir so all files share the same folder
    if (!req._tempUploadDir) {
      req._tempUploadDir = path.join(
        __dirname,
        `../../uploads/tmp/${Date.now()}_${Math.random().toString(36).slice(2)}`
      );
      fs.mkdirSync(req._tempUploadDir, { recursive: true });
    }
    cb(null, req._tempUploadDir);
  },
  filename: (req, file, cb) => cb(null, `${Date.now()}-${file.originalname}`),
});
const uploadCreate = multer({ storage: storageCreate });

// ── Employee endpoints ────────────────────────────────────────────────────
const requireEmployee = (req, res, next) => {
  if (req.user?.role !== "employee") {
    return res.status(403).json({ error: "Accès réservé aux employés." });
  }
  return next();
};
router.put("/:id/confirm-reply", verifyToken, requireEmployee, employeeConfirmReply);
router.post("/:id/employee-reply", verifyToken, requireEmployee, upload.array("files", 10), employeeReply);

// ── Map ticket categories to the service name, never to a database ID ──────
const CATEGORY_SERVICE_MAP = {
  hardware: "IT Support",
  software: "IT Support",
  network: "IT Support",
  security: "IT Support",
  access: "IT Support",
  account: "IT Support",
};

// ── POST /create ──────────────────────────────────────────────────────────
router.post("/create", uploadCreate.array("files", 10), async (req, res) => {
  try {
const { title, description, impact, urgency, type, created_by } = req.body;

// ✅ Block non-employees from creating tickets
const creator = await prisma.user.findUnique({
  where: { id: parseInt(created_by) },
  select: { role: true }
});
if (!creator || creator.role !== "employee") {
  return res.status(403).json({ error: "Only employees can create tickets" });
}

// ── ML classification ──────────────────────────────────────────────
let category = "access"; // safe default if ML fails

try {
  const mlRes = await fetch("http://127.0.0.1:8000/predict", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ title, description }),
  });
  const mlData = await mlRes.json(); // ← THIS LINE IS MISSING IN YOUR CODE

  if (mlData.category) {
    category = mlData.category;
    console.log("🤖 ML predicted:", category, "| lang:", mlData.detected_lang);

    if (mlData.detected_lang === "fr") {
      try {
        const translateRes = await fetch("https://api.anthropic.com/v1/messages", {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            "x-api-key": process.env.ANTHROPIC_API_KEY,
            "anthropic-version": "2023-06-01",
          },
          body: JSON.stringify({
            model: "claude-haiku-4-5-20251001",
            max_tokens: 300,
            messages: [
              {
                role: "user",
                content: `Translate this ticket to English. Reply with only JSON: {"title":"...","description":"..."}\n\nTitle: ${title}\nDescription: ${description}`,
              },
            ],
          }),
        });
        const translateData = await translateRes.json();
        const raw = translateData.content?.[0]?.text ?? "{}";
        const translated = JSON.parse(raw.replace(/```json|```/g, "").trim());
        console.log("🇬🇧 [FR→EN] Title      :", translated.title ?? "(no translation)");
        console.log("🇬🇧 [FR→EN] Description:", translated.description ?? "(no translation)");
      } catch (err) {
        console.warn("⚠️ Translation failed:", err.message);
      }
    }
  }
} catch (err) {
  console.warn("⚠️ ML API unavailable, using default:", err.message);
}
    // ── Debug logs ────────────────────────────────────────────────────────
    console.log("📥 req.body:", req.body);
    console.log("📎 req.files:", req.files?.map(f => f.originalname) ?? "aucun");

    if (!title || !description || !impact || !urgency || !type || !created_by)

      return res.status(400).json({ error: "Champs manquants" });

    const PRIORITY_MATRIX = {
  high:   { high: "high",   medium: "high",   low: "medium" },
  medium: { high: "high",   medium: "medium", low: "low"    },
  low:    { high: "medium", medium: "low",    low: "low"    },
};

    const priority = PRIORITY_MATRIX[impact]?.[urgency];
    console.log("👉 priority calculé:", priority);

    const slaConfig = await prisma.sla_config.findFirst({ where: { priority } });
    console.log("👉 slaConfig trouvé:", slaConfig);

const serviceName = CATEGORY_SERVICE_MAP[category];
if (!serviceName) {
  return res.status(400).json({ error: "Catégorie de ticket non prise en charge." });
}
const service = await prisma.services.findUnique({
  where: { name: serviceName },
  select: { id: true },
});
if (!service) {
  return res.status(503).json({ error: `Le service « ${serviceName} » n'est pas configuré.` });
}
const service_id = service.id;
const slaDateDebut = new Date();
const slaDateLimite = addWorkingHours(slaDateDebut, slaConfig.duration_hours);
    // ✅ 1. Créer le ticket
// ✅ 1. Créer le ticket
const created = await prisma.ticket.create({
  data: {
    title, description, category, impact, urgency, type, priority,
    created_by:  parseInt(created_by),
    service_id,
    sla_due_date: slaDateLimite,
  },
});
    console.log("👉 ticket id créé:", created.id);

    // ✅ 2. Relire depuis la base
    const ticket = await prisma.ticket.findUnique({ where: { id: created.id } });
    console.log("👉 sla_date_limite relue:", ticket.sla_due_date);
    console.log("👉 ticket id créé:", created.id);

    // ✅ 3. Sauvegarder les pièces jointes si présentes
    const uploadedFiles = req.files ?? [];
    console.log(`📎 ${uploadedFiles.length} fichier(s) à traiter`);

    if (uploadedFiles.length > 0) {
      const finalDir = path.join(__dirname, `../../uploads/tickets/${ticket.id}`);
      fs.mkdirSync(finalDir, { recursive: true });

      // One shared comment for all creation attachments
      const attachmentComment = await prisma.ticket_comments.create({
        data: {
          ticket_id:    ticket.id,
          user_id:      parseInt(created_by),
          comment:      "attachment:Pièces jointes ajoutées à la création du ticket",
        },
      });
      console.log("📝 commentaire attachment créé, id:", attachmentComment.id);

      for (const file of uploadedFiles) {
        const finalPath = path.join(finalDir, path.basename(file.path));
        fs.renameSync(file.path, finalPath);
        console.log("📁 fichier déplacé vers:", finalPath);

        await prisma.ticket_attachments.create({
          data: {
            ticket_id:   ticket.id,
            file_name:   file.originalname,
            file_path:   finalPath,
            uploaded_by: parseInt(created_by),
            uploaded_at: attachmentComment.created_at,
          },
        });
        console.log("💾 attachment sauvegardé en DB:", file.originalname);
      }

      // Clean up the temp directory (now empty after renames)
      try {
        const tmpDir = req._tempUploadDir;
        if (tmpDir && fs.existsSync(tmpDir) && fs.readdirSync(tmpDir).length === 0) {
          fs.rmdirSync(tmpDir);
        }
      } catch (_) { /* non-blocking */ }
    }

    // ✅ 4. Notifications
    if (service_id) {
      await Promise.allSettled([
        notifyAllTechsOfService(service_id, ticket.id, ticket.title),
        notifyAllManagersOfService(service_id, ticket.id, ticket.title),
      ]);
    }

   // Find service name
const serviceInfo = service_id ? await prisma.services.findUnique({
  where: { id: service_id },
  select: { name: true },
}) : null;

res.json({ 
  ticket,
  ml_category: category,
  service_name: serviceInfo?.name ?? null,
});
  } catch (err) {
    console.error("❌ Erreur création ticket:", err);
    res.status(500).json({ error: "Erreur lors de la création du ticket" });
  }
});

router.get("/my/:userId", getMyTickets);

router.get("/assigned/:techId", verifyToken, async (req, res) => {
  try {
    const techId = parseInt(req.params.techId);
    if (req.user?.role !== "technician" || Number(req.user.id) !== techId) {
      return res.status(403).json({ error: "Accès réservé à vos tickets assignés." });
    }
    const tickets = await prisma.ticket.findMany({
      where: { assigned_to: techId },
      include: {
        user_ticket_assigned_toTouser: { select: { name: true, surname: true } },
        service: { select: { name: true } },
      },
      orderBy: { created_at: "desc" },
    });
    res.json(tickets);
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: "Erreur lors du fetch" });
  }
});

// ── GET all tickets by service ────────────────────────────────────────────
router.get("/service/:serviceId", verifyToken, async (req, res) => {
  try {
    const serviceId = parseInt(req.params.serviceId);
    if (!Number.isInteger(serviceId) || serviceId < 1) {
      return res.status(400).json({ error: "serviceId invalide" });
    }
    if (!["technician", "manager"].includes(req.user.role)) {
      return res.status(403).json({ error: "Accès réservé aux techniciens et responsables." });
    }
    const currentUser = await prisma.users.findUnique({
      where: { id: req.user.id },
      select: { service_id: true },
    });
    if (currentUser?.service_id !== serviceId) {
      return res.status(403).json({ error: "Vous ne pouvez consulter que les tickets de votre service." });
    }

    const tickets = await prisma.ticket.findMany({
      where: { service_id: serviceId },
      select: {
        id: true,
        title: true,
        category: true,
        priority: true,
        status: true,
        created_at: true,
        updated_at: true,
        sla_due_date: true,
        assigned_to: true,
        user_ticket_created_byTouser: { select: { name: true, surname: true } },
        user_ticket_assigned_toTouser: { select: { id: true, name: true, surname: true } },
        service: { select: { name: true } },
        ticket_assignments_history: {
          orderBy: { created_at: "desc" },
          take: 1,
          select: { created_at: true },
        },
      },
      orderBy: { created_at: "desc" },
    });

    res.json(tickets.map(t => ({
      id:          t.id,
      title:       t.title,
      category:    t.category,
      priority:    t.priority,
      status:      t.status,
      created_at:  t.created_at,
      assigned_at: t.ticket_assignments_history[0]?.created_at ?? t.created_at,
      closed_at: ["resolved", "closed", "rejected"].includes(t.status) ? t.updated_at : null,
      sla_date_limite: t.sla_due_date,
      sla_date_debut: t.created_at,
      sla_statut: t.status,
      sla_pause_elapsed_ms: null,
      serviceId: serviceId,
      serviceName:  t.service?.name ?? null,
      employee:     t.user_ticket_created_byTouser,
      technician:   t.user_ticket_assigned_toTouser,
      assignedTo:   t.user_ticket_assigned_toTouser,
      technicienId: t.assigned_to,
    })));
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: "Erreur serveur" });
  }
});

router.get("/", async (req, res) => {
  try {
const tickets = await prisma.ticket.findMany({
  where: {
    user_ticket_created_byTouser: {
      role: "employee"  // ✅ add this
    }
  },
  include: {
    user_ticket_created_byTouser: {
      select: { id: true, name: true, surname: true, email: true, role: true },
    },
    user_ticket_assigned_toTouser: {
      select: { id: true, name: true, surname: true, email: true, role: true },
    },
    service: { select: { id: true, name: true } },
    ticket_assignments_history: {
      orderBy: { created_at: "desc" },
      take: 1,
      select: { created_at: true },
    },
  },
  orderBy: { created_at: "desc" },
});
    const formatted = tickets.map((t) => ({
      id:              t.id,
      title:           t.title,
      description:     t.description,
      category:        t.category,
      priority:        t.priority,
      status:          t.status,
      impact:          t.impact,
      urgency:         t.urgency,
      serviceId:       t.service_id,
      serviceName:     t.service?.name || "N/A",
      sla:             t.sla_due_date,
      date_expiration: t.sla_due_date,
      sla_date_limite: t.sla_due_date,
      sla_date_debut:  t.created_at,
      closed_at:       ["resolved", "closed", "rejected"].includes(t.status) ? t.updated_at : null,
      created_at:      t.created_at,
      assigned_at:     t.ticket_assignments_history[0]?.created_at ?? null,
      sla_pause_elapsed_ms: null,
      sla_statut:      t.status,
      createdBy:       t.user_ticket_created_byTouser?.name,
      employee:        t.user_ticket_created_byTouser,
      assignedTo: t.user_ticket_assigned_toTouser,
      technicienId:    t.assigned_to,
    }));
    res.json(formatted);
  } catch (err) {
    res.status(500).json({ error: "Erreur serveur" });
  }
});

router.put("/:id/status", verifyToken, async (req, res) => {
  try {
    const id = parseInt(req.params.id, 10);
    const { status } = req.body ?? {};
    const editableStatuses = ["open", "in_progress", "pending", "pending_supplier"];
    if (!Number.isInteger(id) || id < 1) {
      return res.status(400).json({ error: "Identifiant de ticket invalide" });
    }
    if (!editableStatuses.includes(status)) {
      return res.status(400).json({ error: "Statut invalide pour cette opération." });
    }

    const ticket = await prisma.ticket.findUnique({
      where: { id },
      select: { status: true, assigned_to: true, service_id: true },
    });
    if (!ticket) return res.status(404).json({ error: "Ticket introuvable." });

    const role = req.user?.role;
    if (role === "technician" && ticket.assigned_to !== Number(req.user.id)) {
      return res.status(403).json({ error: "Ce ticket ne vous est pas assigné." });
    }
    if (role === "manager") {
      const manager = await prisma.users.findUnique({
        where: { id: Number(req.user.id) },
        select: { service_id: true },
      });
      if (!manager?.service_id || manager.service_id !== ticket.service_id) {
        return res.status(403).json({ error: "Vous ne pouvez modifier que les tickets de votre service." });
      }
    } else if (!["technician", "admin"].includes(role)) {
      return res.status(403).json({ error: "Vous n'êtes pas autorisé à modifier ce statut." });
    }

    const changedAt = new Date();
    const updatedTicket = await prisma.$transaction(async (tx) => {
      const updated = await tx.ticket.update({
        where: { id },
        data: { status, updated_at: changedAt },
      });
      if (ticket.status !== status) {
        await tx.ticket_comments.create({
          data: {
            ticket_id: id,
            user_id: Number(req.user.id),
            comment: `status_changed:${status}`,
            created_at: changedAt,
          },
        });
      }
      return updated;
    });
    res.json(updatedTicket);

  } catch (err) {
    console.error(err);
    res.status(500).json({ error: "Erreur lors de la mise à jour du statut" });
  }
});
router.get("/techniciens", async (req, res) => {
  try {
    const techs = await prisma.user.findMany({
      where: { role: "technician" },
      select: { id: true, name: true, surname: true },
    });
    res.json(techs);
  } catch (err) {
    res.status(500).json({ error: "Erreur serveur" });
  }
});
router.get("/techniciens/service/:serviceId", async (req, res) => {
  try {
    const serviceId = parseInt(req.params.serviceId);
    const techs = await prisma.user.findMany({
      where: {
        role: "technician",
        service_id: serviceId,
        is_active: true,
      },
      select: {
        id: true, name: true, surname: true,
        email: true, phone: true, office: true, job_title: true,
      },
    });
    res.json(techs);
  } catch (err) {
    res.status(500).json({ error: "Erreur serveur" });
  }
});
router.get("/:id", async (req, res) => {
  try {
    const id = parseInt(req.params.id);
    if (!Number.isInteger(id) || id < 1) {
      return res.status(400).json({ error: "Identifiant de ticket invalide" });
    }

    const ticket = await prisma.ticket.findUnique({
      where: { id },
      include: {
        user_ticket_created_byTouser: {
          select: {
            name: true, surname: true, email: true,
            department: true, role: true, phone: true,
            office: true, job_title: true,
          },
        },
        user_ticket_assigned_toTouser: {
          select: { name: true, surname: true, id: true },
        },
        service: { select: { id: true, name: true } },
        ticket_assignments_history: {
          orderBy: { created_at: "desc" },
          take: 5,
          include: {
            users_ticket_assignments_history_assigned_byTousers: {
              select: { id: true, name: true, surname: true },
            },
          },
        },
        ticket_comments: {
          orderBy: { created_at: "asc" },
          include: {
            users: { select: { id: true, name: true, surname: true, role: true } },
          },
        },
        ticket_attachments: {
          orderBy: { uploaded_at: "asc" },
          include: {
            user: { select: { id: true, name: true, surname: true } },
          },
        },
      },
    });
    if (!ticket) return res.status(404).json({ error: "Ticket not found" });

    const latestAssignment = ticket.ticket_assignments_history[0] ?? null;
    const managerAssignment = ticket.ticket_assignments_history.find(
      (assignment) => ["assigned", "updated"].includes(assignment.action)
    );
    const redirectAssignment = ticket.ticket_assignments_history.find(
      (assignment) => assignment.action === "redirect"
    );
    const attachments = ticket.ticket_attachments.map((attachment) => ({
      id: attachment.id,
      fileName: attachment.file_name,
      filePath: attachment.file_path
        ? attachment.file_path.replace(/^.*[\\/]uploads[\\/]/, "uploads/").replace(/\\/g, "/")
        : null,
      uploadedById: attachment.uploaded_by,
      uploadedAt: attachment.uploaded_at,
    }));
    const COMMENT_TYPES = {
      status_changed: "status",
      solution: "solution",
      info: "info",
      confirmation_request: "confirm",
      employee_confirmed: "confirmed",
      employee_rejected: "rejected_confirm",
      employee_reply: "emp_reply",
      manual_close: "close",
      closing_note: "note",
      ticket_redirected: "redirect",
      attachment: "attachment",
      employee_reopened: "reopen",
      employee_updated: "update",
    };
    const filesByComment = new Map();
    for (const attachment of attachments) {
      const matchingComment = ticket.ticket_comments
        .filter((comment) => comment.user_id === attachment.uploadedById)
        .map((comment) => ({
          comment,
          delta: Math.abs(new Date(attachment.uploadedAt) - new Date(comment.created_at)),
        }))
        .filter(({ delta }) => delta < 1000)
        .sort((a, b) => a.delta - b.delta)[0]?.comment;
      if (matchingComment) {
        filesByComment.set(matchingComment.id, [
          ...(filesByComment.get(matchingComment.id) ?? []),
          { id: attachment.id, fileName: attachment.fileName, filePath: attachment.filePath },
        ]);
      }
    }
    const messages = ticket.ticket_comments.map((comment) => {
      const [marker, ...parts] = comment.comment.split(":");
      const type = COMMENT_TYPES[marker] ?? "comment";
      return {
        id: comment.id,
        message: COMMENT_TYPES[marker] && marker !== "status_changed" && parts.join(":").trim()
          ? parts.join(":").trim()
          : comment.comment,
        comment_type: type,
        author: `${comment.users?.name ?? ""} ${comment.users?.surname ?? ""}`.trim(),
        authorRole: comment.users?.role ?? "",
        authorId: comment.users?.id ?? null,
        date: comment.created_at,
        files: filesByComment.get(comment.id) ?? [],
      };
    });
    const lastConfirmation = [...ticket.ticket_comments].reverse()
      .find((comment) => comment.comment.startsWith("confirmation_request:"));
    const confirmationReply = lastConfirmation && ticket.ticket_comments.some((comment) =>
      new Date(comment.created_at) > new Date(lastConfirmation.created_at) &&
      /^(employee_confirmed|employee_rejected)(:|$)/.test(comment.comment)
    );
    const closingNote = [...ticket.ticket_comments].reverse()
      .find((comment) => comment.comment.startsWith("closing_note:"));

    res.json({
      id: ticket.id,
      title: ticket.title,
      description: ticket.description,
      category: ticket.category,
      status: ticket.status,
      priority: ticket.priority,
      impact: ticket.impact,
      urgency: ticket.urgency,
      sla_date_limite: ticket.sla_due_date,
      sla_date_debut: ticket.created_at,
      createdAt: ticket.created_at,
      updatedAt: ticket.updated_at,
      closed_at: ["resolved", "closed", "rejected"].includes(ticket.status)
        ? ticket.updated_at
        : null,
      solution: ticket.solution,
      closing_note: closingNote ? closingNote.comment.slice("closing_note:".length).trim() : null,
      redirected_at: redirectAssignment?.created_at ?? null,
      redirect_note: redirectAssignment?.reason ?? null,
      is_resolved_confirmed: ticket.is_resolved_confirmed,
      confirmation_requested: !!lastConfirmation && !confirmationReply,
      employee: ticket.user_ticket_created_byTouser,
      sla_pause_elapsed_ms: null,
      technician: ticket.user_ticket_assigned_toTouser,
      assigned_at: latestAssignment?.created_at ?? null,
      assigned_action: latestAssignment?.action ?? (ticket.assigned_to ? "assigned" : null),
      assigned_by_manager:
        managerAssignment?.users_ticket_assignments_history_assigned_byTousers ?? null,
      service: ticket.service,
      message: messages,
    });
  } catch (err) {
    console.error("❌ TICKET DETAIL ERROR:", err);
    res.status(500).json({ error: "Erreur lors de la récupération du ticket" });
  }
});

router.put("/:id", verifyToken, async (req, res) => {
  try {
    const id = parseInt(req.params.id, 10);
    const { title, description, impact, urgency, status } = req.body ?? {};
    if (!Number.isInteger(id) || id < 1) {
      return res.status(400).json({ error: "Identifiant de ticket invalide" });
    }
    if (req.user?.role !== "employee") {
      return res.status(403).json({ error: "Accès réservé aux employés." });
    }

    const changes = [];

    const existingTicket = await prisma.ticket.findUnique({
      where: { id }
    });

    if (!existingTicket) {
      return res.status(404).json({ error: "Ticket not found" });
    }
    if (existingTicket.created_by !== Number(req.user.id)) {
      return res.status(403).json({ error: "Ce ticket ne vous appartient pas." });
    }
    if (status && (status !== "open" || existingTicket.status !== "closed" || req.body._reopen !== true)) {
      return res.status(400).json({ error: "Seule la réouverture d'un ticket clôturé est autorisée." });
    }

    // ✅ REOPEN RULE
   let commentType = req.body._reopen ? "reopen" : "update";

if (existingTicket.status === "closed" && status === "open") {
  const closedAt = existingTicket.updated_at;
  if (!closedAt) {
    return res.status(400).json({ error: "Missing closed date" });
  }

  const diffDays = (Date.now() - new Date(closedAt)) / (1000 * 60 * 60 * 24);

  if (diffDays > 30) {
    return res.status(400).json({ error: "Reopen deadline expired" });
  }

  // ── Limite 2 réouvertures ──
  const reopenCount = await prisma.ticket_comments.count({
    where: { ticket_id: id, comment: { startsWith: "employee_reopened:" } },
  });
  if (reopenCount >= 1) {
    return res.status(400).json({ error: "Reopen limit reached" });
  }

  changes.push("Ticket réouvert");
  commentType = "reopen";
}

// ✅ TRACK CHANGES — store keys, not French text
if (title && title !== existingTicket.title) {
  changes.push("title_changed");
}
if (description && description !== existingTicket.description) {
  changes.push("description_changed");
}
if (impact && impact !== existingTicket.impact) {
  changes.push(`impact_changed:${existingTicket.impact}:${impact}`);
}
if (urgency && urgency !== existingTicket.urgency) {
  changes.push(`urgency_changed:${existingTicket.urgency}:${urgency}`);
}
if (status && status !== existingTicket.status) {
  changes.push(`status_changed:${existingTicket.status}:${status}`);
}

    const PRIORITY_MATRIX = {
  high:   { high: "high",   medium: "high",   low: "medium" },
  medium: { high: "high",   medium: "medium", low: "low"    },
  low:    { high: "medium", medium: "low",    low: "low"    },
};
   let priority = existingTicket.priority;

if (impact && urgency) {
  const computed = PRIORITY_MATRIX[impact]?.[urgency];
  if (computed) priority = computed; // ← garde l'ancienne si calcul échoue
}

    // ✅ UPDATE
 const updateData = {
  ...(title && { title }),
  ...(description && { description }),
  ...(impact && { impact }),
  ...(urgency && { urgency }),
  ...(status && { status }),
  ...(priority && { priority }),
  updated_at: new Date(),
  // ✅ Réinitialise la confirmation si réouverture
  ...(existingTicket.status === "closed" && status === "open" && {
    is_resolved_confirmed: false,
  }),
};

    const updatedTicket = await prisma.ticket.update({
      where: { id },
      data: updateData,
    });

    // Compute empName BEFORE the comment creation
const employee = await prisma.user.findUnique({
  where: { id: Number(req.user.id) },
  select: { name: true, surname: true },
});
const empName = employee ? `${employee.name} ${employee.surname}`.trim() : "L'employé";


    if (changes.length > 0) {
  const isReopen = commentType === "reopen";
  await prisma.ticket_comments.create({
    data: {
      ticket_id: id,
      user_id: Number(req.user.id),
comment: isReopen
  ? `employee_reopened:${empName}`   // ← now includes the name
  : `employee_updated:${changes.join(" | ")}`,
    },
  });
}
if (updatedTicket.assigned_to && changes.length > 0) {
  const isReopen = commentType === "reopen";
  await notifyTechTicketUpdated(
    updatedTicket.assigned_to, id, updatedTicket.title, empName,
    isReopen ? "reopen" : "update"
  );
}

    res.json(updatedTicket);

  } catch (err) {
    console.error(err);
    res.status(500).json({ error: "Erreur lors de la mise à jour" });
  }
});

// ── Assignation ───────────────────────────────────────────────────────────
router.put("/:id/assign", verifyToken, async (req, res) => {
  const ticketId = parseInt(req.params.id);
  const { assigned_to, technicienId, action } = req.body;
  const techId = parseInt(assigned_to || technicienId, 10);
  const assignmentAction = action || "assigned";
  if (!Number.isInteger(ticketId) || ticketId < 1) {
    return res.status(400).json({ error: "Identifiant de ticket invalide" });
  }
  if (!["taken", "assigned"].includes(assignmentAction)) {
    return res.status(400).json({ error: "Action d'assignation invalide" });
  }
  if (
    (assignmentAction === "taken" && req.user?.role !== "technician") ||
    (assignmentAction === "assigned" && !["manager", "admin"].includes(req.user?.role))
  ) {
    return res.status(403).json({ error: "Vous n'êtes pas autorisé à effectuer cette assignation." });
  }
  if (!Number.isInteger(techId) || techId < 1) {
    return res.status(400).json({ error: "Technician ID is required" });
  }
  if (assignmentAction === "taken" && Number(req.user.id) !== techId) {
    return res.status(403).json({ error: "Vous ne pouvez prendre en charge un ticket qu'à votre nom." });
  }

  try {
    const ticket = await prisma.ticket.findUnique({
      where: { id: ticketId },
      select: {
        id: true,
        title: true,
        created_by: true,
        assigned_to: true,
        service_id: true,
        status: true,
      },
    });
    if (!ticket) {
      return res.status(404).json({ error: "Ticket not found" });
    }
    if (["closed", "resolved", "rejected"].includes(ticket.status)) {
      return res.status(409).json({ error: "Un ticket clôturé ne peut pas être réassigné." });
    }
    if (assignmentAction === "taken" && ticket.assigned_to !== null) {
      return res.status(409).json({ error: "Ce ticket est déjà assigné." });
    }

    const technician = await prisma.user.findUnique({
      where: { id: techId },
      select: { id: true, name: true, surname: true, role: true, is_active: true, service_id: true },
    });
    if (!technician || technician.role !== "technician" || technician.is_active === false) {
      return res.status(400).json({ error: "Technicien invalide ou inactif" });
    }
    if (!ticket.service_id || technician.service_id !== ticket.service_id) {
      return res.status(400).json({ error: "Le technicien doit appartenir au service du ticket" });
    }

    const actorId = Number(req.user.id);
    if (assignmentAction === "assigned" && req.user.role === "manager") {
      const manager = await prisma.users.findUnique({
        where: { id: actorId },
        select: { service_id: true },
      });
      if (!manager || manager.service_id !== ticket.service_id) {
        return res.status(403).json({ error: "Vous ne pouvez assigner que les tickets de votre service." });
      }
    }
    const now = new Date();
    const updatedTicket = await prisma.$transaction(async (tx) => {
      const updateData = {
        assigned_to: techId,
        status: assignmentAction === "taken" ? "in_progress" : "open",
        updated_at: now,
      };
      let updated;
      if (assignmentAction === "taken") {
        const claim = await tx.ticket.updateMany({
          where: { id: ticketId, assigned_to: null },
          data: updateData,
        });
        if (!claim.count) return null;
        updated = await tx.ticket.findUnique({ where: { id: ticketId } });
      } else {
        updated = await tx.ticket.update({ where: { id: ticketId }, data: updateData });
      }
      await tx.ticket_assignments_history.create({
        data: {
          ticket_id: ticketId,
          from_user_id: ticket.assigned_to,
          to_user_id: techId,
          from_service_id: ticket.service_id,
          to_service_id: technician.service_id,
          action: assignmentAction,
          reason: assignmentAction === "taken" ? "Technician took charge" : "Manager assigned",
          assigned_by: actorId,
          created_at: now,
        },
      });
      await tx.ticket_comments.create({
        data: {
          ticket_id: ticketId,
          user_id: actorId,
          comment: assignmentAction === "taken"
            ? `technician_took_over:${`${technician.name ?? ""} ${technician.surname ?? ""}`.trim()}`
            : `ticket_assigned:${`${technician.name ?? ""} ${technician.surname ?? ""}`.trim()}`,
          created_at: now,
        },
      });
      const assignedStatus = assignmentAction === "taken" ? "in_progress" : "open";
      if (ticket.status !== assignedStatus) {
        await tx.ticket_comments.create({
          data: {
            ticket_id: ticketId,
            user_id: actorId,
            comment: `status_changed:${assignedStatus}`,
            created_at: now,
          },
        });
      }
      return updated;
    });
    if (!updatedTicket) {
      return res.status(409).json({ error: "Ce ticket a déjà été pris en charge." });
    }

    const techFullName = `${technician.name ?? ""} ${technician.surname ?? ""}`.trim();
    if (action === "taken") {
      if (ticket.created_by) {
        await notifyEmployeeTechTook(ticket.created_by, ticketId, ticket.title, techFullName);
      }
      if (ticket.service_id) {
        await notifyAllManagersOfService(ticket.service_id, ticketId, ticket.title, techFullName);
      }
    } else {
      await notifyTechAssigned(techId, ticketId, ticket.title);
      if (ticket.created_by) {
        await notifyEmployeeAssigned(ticket.created_by, ticketId, ticket.title, techFullName);
      }
    }

    res.json({
      id:          updatedTicket.id,
      title:       updatedTicket.title,
      description: updatedTicket.description,
      status:      updatedTicket.status,
      assigned_to: updatedTicket.assigned_to,
      technician: {
        id: technician.id,
        name: technician.name,
        surname: technician.surname,
      },
      createdAt:   updatedTicket.created_at,
      updatedAt:   updatedTicket.updated_at,
    });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: "Impossible d'assigner le ticket" });
  }
});

module.exports = router;