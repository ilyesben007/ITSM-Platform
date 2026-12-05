const prisma = require("../prismaClient");
const {
  notifyEmployeeStatusChanged,
  notifyEmployeeSolution,
  notifyEmployeeInfoRequest,
  notifyTechAssigned,
  notifyAllManagersOfService,
  notifyAllTechsOfService,
 notifyEmployeeRedirected,  
} = require("./notification.service");

const getAssignedTicket = async (req, res, id) => {
  if (!Number.isInteger(id) || id < 1) {
    res.status(400).json({ error: "Identifiant de ticket invalide." });
    return null;
  }
  if (req.user?.role !== "technician") {
    res.status(403).json({ error: "Accès réservé aux techniciens." });
    return null;
  }
  const ticket = await prisma.ticket.findUnique({ where: { id } });
  if (!ticket) {
    res.status(404).json({ error: "Ticket non trouvé" });
    return null;
  }
  if (ticket.assigned_to !== req.user.id) {
    res.status(403).json({ error: "Ce ticket ne vous est pas assigné." });
    return null;
  }
  return ticket;
};

const classifyComment = (value) => {
  const [marker, ...parts] = value.split(":");
  const message = parts.join(":").trim();
  const types = {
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
  };
  return {
    comment_type: types[marker] ?? "comment",
    message: types[marker] && marker !== "status_changed" && message ? message : value,
    marker,
  };
};

const safeUploadName = (name) => require("path").basename(name).replace(/[^\w.-]/g, "_");

const cleanupUploads = (files) => {
  const fs = require("fs");
  files.forEach((file) => {
    if (fs.existsSync(file.path)) fs.unlinkSync(file.path);
  });
};

// ── GET détail ticket technicien ───────────────────────────────────────────
// ── GET détail ticket technicien ───────────────────────────────────────────
const getTicketDetailTech = async (req, res) => {
  try {
    const id = parseInt(req.params.id);
    const ticket = await getAssignedTicket(req, res, id);
    if (!ticket) return;
    const detailedTicket = await prisma.ticket.findUnique({
      where: { id },
      include: {
        user_ticket_created_byTouser: {
          select: {
            id: true, name: true, surname: true, email: true,
            department: true, job_title: true, phone: true,
            office: true, block_number: true, role: true,
          },
        },
        user_ticket_assigned_toTouser: {
          select: { id: true, name: true, surname: true, email: true, phone: true },
        },
        service: { select: { id: true, name: true } },
        ticket_attachments: {
          orderBy: { uploaded_at: 'asc' },
          include: {
            user: { select: { id: true, name: true, surname: true } },
          },
        },
        ticket_comments: {
          orderBy: { created_at: 'asc' },
          include: {
            users: { select: { id: true, name: true, surname: true, role: true } },
          },
        },
      },
    });

    const assignmentHistory = await prisma.ticket_assignments_history.findFirst({
      where: { ticket_id: id, to_user_id: ticket.assigned_to },
      orderBy: { created_at: 'desc' },
      include: {
        users_ticket_assignments_history_assigned_byTousers: {
          select: { id: true, name: true, surname: true, role: true },
        },
      },
    });

    const assignedBy = assignmentHistory?.users_ticket_assignments_history_assigned_byTousers
      ? {
          id: assignmentHistory.users_ticket_assignments_history_assigned_byTousers.id,
          name: assignmentHistory.users_ticket_assignments_history_assigned_byTousers.name,
          surname: assignmentHistory.users_ticket_assignments_history_assigned_byTousers.surname,
          role: assignmentHistory.users_ticket_assignments_history_assigned_byTousers.role,
          label: (assignmentHistory.users_ticket_assignments_history_assigned_byTousers.name ?? '') + ' ' + (assignmentHistory.users_ticket_assignments_history_assigned_byTousers.surname ?? '').trim(),
          type: 'manager',
        }
      : { label: 'Auto / Système', type: 'auto' };

    const attachments = (detailedTicket.ticket_attachments || []).map((attachment) => ({
      id: attachment.id,
      fileName: attachment.file_name,
      filePath: attachment.file_path
        ? attachment.file_path.replace(/^.*[\\/]uploads[\\/]/, "uploads/").replace(/\\/g, "/")
        : null,
      uploadedBy: `${attachment.user?.name ?? ""} ${attachment.user?.surname ?? ""}`.trim(),
      uploadedById: attachment.uploaded_by,
      uploadedAt: attachment.uploaded_at,
    }));
    const comments = detailedTicket.ticket_comments || [];
    const filesByComment = new Map();
    for (const attachment of attachments) {
      const matchingComment = comments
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
    const message = comments.map((comment) => {
      const parsed = classifyComment(comment.comment);
      return {
        id: comment.id,
        message: parsed.message,
        comment_type: parsed.comment_type,
        author: `${comment.users?.name ?? ""} ${comment.users?.surname ?? ""}`.trim(),
        authorRole: comment.users?.role ?? "",
        authorId: comment.users?.id ?? null,
        date: comment.created_at,
        files: filesByComment.get(comment.id) ?? [],
      };
    });
    const latestConfirmation = [...detailedTicket.ticket_comments].reverse()
      .find((comment) => comment.comment.startsWith("confirmation_request:"));
    const confirmationReply = latestConfirmation && detailedTicket.ticket_comments.some((comment) =>
      new Date(comment.created_at) > new Date(latestConfirmation.created_at) &&
      /^(employee_confirmed|employee_rejected)(:|$)/.test(comment.comment)
    );
    const closingNote = [...detailedTicket.ticket_comments].reverse()
      .find((comment) => comment.comment.startsWith("closing_note:"));

    res.json({
      id: detailedTicket.id,
      title: detailedTicket.title,
      description: detailedTicket.description,
      category: detailedTicket.category,
      type: detailedTicket.category,
      status: detailedTicket.status,
      priority: detailedTicket.priority,
      impact: detailedTicket.impact,
      urgency: detailedTicket.urgency,
      sla_date_limite: detailedTicket.sla_due_date,
      sla_date_debut: detailedTicket.created_at,
      createdAt: detailedTicket.created_at,
      updatedAt: detailedTicket.updated_at,
      assignedAt: assignmentHistory?.created_at ?? detailedTicket.created_at,
      closedAt: ['closed', 'rejected'].includes(detailedTicket.status) ? detailedTicket.updated_at : null,
      solution: detailedTicket.solution,
      sla_statut: detailedTicket.status,
      redirect_note: null,
      redirectInfo: null,
      sla_pause_elapsed_ms: null,
      closing_note: closingNote ? closingNote.comment.slice("closing_note:".length).trim() : null,
      is_resolved_confirmed: detailedTicket.is_resolved_confirmed,
      confirmation_requested: !!latestConfirmation && !confirmationReply,
      employee: detailedTicket.user_ticket_created_byTouser,
      technician: detailedTicket.user_ticket_assigned_toTouser,
      service: detailedTicket.service?.name ?? null,
      serviceId: detailedTicket.service?.id ?? null,
      assignedBy,
      assigned_action: detailedTicket.assigned_to ? 'assigned' : null,
      message,
      ticket_attachments: attachments,
    });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Erreur serveur' });
  }
};
// ── PUT statut ─────────────────────────────────────────────────────────────
const updateTicketStatus = async (req, res) => {
  try {
    const id = parseInt(req.params.id);
    const { status } = req.body ?? {};

    const valid = ['open', 'in_progress', 'pending', 'pending_supplier'];
    if (!valid.includes(status)) return res.status(400).json({ error: 'Statut invalide' });

    const currentTicket = await getAssignedTicket(req, res, id);
    if (!currentTicket) return;
    const changedAt = new Date();
    await prisma.$transaction(async (tx) => {
      await tx.ticket.update({
        where: { id },
        data: { status, updated_at: changedAt },
      });

      if (currentTicket.status !== status) {
        await tx.ticket_comments.create({
          data: {
            ticket_id: id,
            user_id: req.user.id,
            comment: `status_changed:${status}`,
            created_at: changedAt,
          },
        });
      }
    });
    if (currentTicket.status !== status) {
      await notifyEmployeeStatusChanged(currentTicket.created_by, id, currentTicket.title, status);
    }

    res.json({ success: true, status });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Erreur lors de la mise à jour du statut' });
  }
};
// ── GET tickets assignés ───────────────────────────────────────────────────
const getAssignedTickets = async (req, res) => {
  try {
    const techId = parseInt(req.params.techId);
    if (!Number.isInteger(techId) || techId < 1) {
      return res.status(400).json({ error: "Identifiant technicien invalide." });
    }
    if (req.user?.role !== "technician" || techId !== req.user.id) {
      return res.status(403).json({ error: "Accès réservé à vos tickets assignés." });
    }
    const tickets = await prisma.ticket.findMany({
      where: { assigned_to: techId },
      include: {
        user_ticket_created_byTouser: {
          select: { name: true, surname: true },
        },
      },
      orderBy: { created_at: 'desc' },
    });

    const result = await Promise.all(tickets.map(async (ticket) => {
      const assignment = await prisma.ticket_assignments_history.findFirst({
        where: { ticket_id: ticket.id, to_user_id: techId },
        orderBy: { created_at: 'desc' },
      });

      return {
        id: ticket.id,
        title: ticket.title,
        description: ticket.description,
        priority: ticket.priority,
        category: ticket.category,
        status: ticket.status,
        created_at: ticket.created_at,
        assigned_at: assignment?.created_at ?? ticket.created_at,
        closed_at: ['closed', 'rejected'].includes(ticket.status) ? ticket.updated_at : null,
        sla_date_limite: ticket.sla_due_date,
        sla_date_debut: ticket.created_at,
        sla_pause_elapsed_ms: null,
        sla_statut: ticket.status,
        employee_name: (ticket.user_ticket_created_byTouser?.name ?? '') + ' ' + (ticket.user_ticket_created_byTouser?.surname ?? '').trim(),
      };
    }));

    res.json(result);
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Erreur serveur' });
  }
};
// ── GET enums ──────────────────────────────────────────────────────────────
const getServices = async (req, res) => {
  try {
    const services = await prisma.services.findMany({
      orderBy: { name: 'asc' },
      select: { id: true, name: true },
    });

    res.json(services);
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Erreur serveur' });
  }
};

const getAllTechniciens = async (req, res) => {
  try {
    const techs = await prisma.users.findMany({
      where: { role: 'technician', is_active: true },
      select: {
        id: true,
        name: true,
        surname: true,
        email: true,
        phone: true,
        service_id: true,
        role: true,
      },
      orderBy: [{ name: 'asc' }, { surname: 'asc' }],
    });

    res.json(techs);
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Erreur serveur' });
  }
};

const sendSolution = async (req, res) => {
  const files = req.files ?? [];
  try {
    const id = parseInt(req.params.id);
    const ticket = await getAssignedTicket(req, res, id);
    if (!ticket) {
      cleanupUploads(files);
      return;
    }
    const type = req.body.type === "info" ? "info" : "solution";
    const rawMessage = req.body.message ?? req.body.solution;
    const message = typeof rawMessage === "string" ? rawMessage.trim() : "";
    if (!message && files.length === 0) {
      cleanupUploads(files);
      return res.status(400).json({ error: "Un message ou une pièce jointe est requis." });
    }
    if (type === "solution" && !message) {
      cleanupUploads(files);
      return res.status(400).json({ error: "La solution est obligatoire." });
    }

    const createdAt = new Date();
    await prisma.$transaction(async (tx) => {
      if (type === "solution") {
        await tx.ticket.update({
          where: { id },
          data: {
            solution: message,
            status: "pending",
            updated_at: createdAt,
            is_resolved_confirmed: false,
          },
        });
        if (ticket.status !== "pending") {
          await tx.ticket_comments.create({
            data: {
              ticket_id: id,
              user_id: req.user.id,
              comment: "status_changed:pending",
              created_at: createdAt,
            },
          });
        }
      } else {
        await tx.ticket.update({ where: { id }, data: { updated_at: createdAt } });
      }
      if (message) {
        await tx.ticket_comments.create({
          data: {
            ticket_id: id,
            user_id: req.user.id,
            comment: `${type}:${message}`,
            created_at: createdAt,
          },
        });
      }
      if (type === "solution") {
        await tx.ticket_comments.create({
          data: {
            ticket_id: id,
            user_id: req.user.id,
            comment: "confirmation_request:",
            created_at: createdAt,
          },
        });
      }
      if (files.length > 0) {
        await tx.ticket_attachments.createMany({
          data: files.map((file) => ({
            ticket_id: id,
            file_name: safeUploadName(file.originalname),
            file_path: file.path,
            uploaded_by: req.user.id,
            uploaded_at: createdAt,
          })),
        });
      }
    });

    if (type === "solution") {
      await notifyEmployeeSolution(ticket.created_by, id, ticket.title);
    } else {
      await notifyEmployeeInfoRequest(ticket.created_by, id, ticket.title);
    }
    res.json({ success: true, status: type === "solution" ? "pending" : ticket.status, filesUploaded: files.length });
  } catch (err) {
    console.error(err);
    cleanupUploads(files);
    res.status(500).json({ error: 'Erreur lors de l\'envoi de la solution' });
  }
};

const requestConfirmation = async (req, res) => {
  try {
    const id = parseInt(req.params.id);
    const ticket = await getAssignedTicket(req, res, id);
    if (!ticket) return;
    const { message } = req.body ?? {};
    if (message !== undefined && typeof message !== "string") {
      return res.status(400).json({ error: "Le message doit être du texte." });
    }
    const createdAt = new Date();
    await prisma.$transaction(async (tx) => {
      await tx.ticket.update({ where: { id }, data: { status: "pending", updated_at: createdAt } });
      if (ticket.status !== "pending") {
        await tx.ticket_comments.create({
          data: {
            ticket_id: id,
            user_id: req.user.id,
            comment: "status_changed:pending",
            created_at: createdAt,
          },
        });
      }
      await tx.ticket_comments.create({
        data: {
          ticket_id: id,
          user_id: req.user.id,
          comment: `confirmation_request:${message?.trim() ?? ""}`,
          created_at: createdAt,
        },
      });
    });
    await notifyEmployeeStatusChanged(ticket.created_by, id, ticket.title, "pending");
    res.json({ success: true, status: 'pending' });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Erreur lors de la demande de confirmation' });
  }
};

const closeTicketManually = async (req, res) => {
  const files = req.files ?? [];
  try {
    const id = parseInt(req.params.id);
    const ticket = await getAssignedTicket(req, res, id);
    if (!ticket) {
      cleanupUploads(files);
      return;
    }
    const { solution: rawSolution, closingNote: rawClosingNote } = req.body ?? {};
    const solution = typeof rawSolution === "string" ? rawSolution.trim() : "";
    const closingNote = typeof rawClosingNote === "string" ? rawClosingNote.trim() : "";
    if (!(solution || ticket.solution || closingNote || files.length)) {
      cleanupUploads(files);
      return res.status(400).json({ error: "Ajoutez une solution, une note ou une pièce jointe avant de clôturer." });
    }
    const closedAt = new Date();
    const solutionAt = new Date(closedAt.getTime() + 1);
    const noteAt = new Date(closedAt.getTime() + 2);
    const attachmentAt = solution ? solutionAt : noteAt;
    await prisma.$transaction(async (tx) => {
      await tx.ticket.update({
        where: { id },
        data: {
          solution: solution || ticket.solution || null,
          status: "closed",
          updated_at: closedAt,
        },
      });
      if (ticket.status !== "closed") {
        await tx.ticket_comments.create({
          data: { ticket_id: id, user_id: req.user.id, comment: "status_changed:closed", created_at: closedAt },
        });
      }
      if (solution) {
        await tx.ticket_comments.create({
          data: { ticket_id: id, user_id: req.user.id, comment: `solution:${solution}`, created_at: solutionAt },
        });
      }
      if (closingNote) {
        await tx.ticket_comments.create({
          data: { ticket_id: id, user_id: req.user.id, comment: `closing_note:${closingNote}`, created_at: noteAt },
        });
      }
      if (files.length > 0) {
        await tx.ticket_attachments.createMany({
          data: files.map((file) => ({
            ticket_id: id,
            file_name: safeUploadName(file.originalname),
            file_path: file.path,
            uploaded_by: req.user.id,
            uploaded_at: attachmentAt,
          })),
        });
      }
    });
    if (ticket.status !== "closed") {
      await notifyEmployeeStatusChanged(ticket.created_by, id, ticket.title, "closed");
    }
    res.json({ success: true, status: 'closed' });
  } catch (err) {
    console.error(err);
    cleanupUploads(files);
    res.status(500).json({ error: 'Erreur lors de la clôture manuelle' });
  }
};

const redirectTicket = async (req, res) => {
  try {
    const id = parseInt(req.params.id);
    const ticket = await getAssignedTicket(req, res, id);
    if (!ticket) return;
    const body = req.body ?? {};
    const newServiceId = Number(body.newServiceId ?? body.serviceId);
    const newTechId = body.newTechId ?? body.technicianId;
    const newCategory = body.newCategory;
    const rawReason = body.note ?? body.reason;
    const reason = typeof rawReason === "string" ? rawReason.trim() : "";
    if (!Number.isInteger(newServiceId) || newServiceId < 1) {
      return res.status(400).json({ error: "Service de destination invalide." });
    }
    const service = await prisma.services.findUnique({ where: { id: newServiceId }, select: { id: true } });
    if (!service) return res.status(404).json({ error: "Service de destination introuvable." });
    if (newCategory && !["hardware", "software", "network", "access", "security", "account"].includes(newCategory)) {
      return res.status(400).json({ error: "Catégorie invalide." });
    }
    let targetTech = null;
    if (newTechId) {
      const parsedTechId = Number.parseInt(newTechId, 10);
      if (!Number.isInteger(parsedTechId) || parsedTechId < 1) {
        return res.status(400).json({ error: "Technicien de destination invalide." });
      }
      targetTech = await prisma.users.findUnique({
        where: { id: parsedTechId },
        select: { id: true, name: true, surname: true, service_id: true, role: true, is_active: true },
      });
      if (!targetTech || targetTech.role !== "technician" || !targetTech.is_active || targetTech.service_id !== newServiceId) {
        return res.status(400).json({ error: "Le technicien choisi doit être actif et appartenir au service de destination." });
      }
    }

    const redirectedAt = new Date();
    await prisma.$transaction(async (tx) => {
      await tx.ticket.update({
        where: { id },
        data: {
          assigned_to: targetTech?.id ?? null,
          service_id: newServiceId,
          ...(newCategory ? { category: newCategory } : {}),
          updated_at: redirectedAt,
        },
      });
      await tx.ticket_assignments_history.create({
        data: {
          ticket_id: id,
          from_user_id: ticket.assigned_to,
          to_user_id: targetTech?.id ?? null,
          from_service_id: ticket.service_id,
          to_service_id: newServiceId,
          action: "redirect",
          reason: reason || "redirection",
          assigned_by: req.user.id,
          created_at: redirectedAt,
        },
      });
      await tx.ticket_comments.create({
        data: {
          ticket_id: id,
          user_id: req.user.id,
          comment: `ticket_redirected:${targetTech ? `${targetTech.name} ${targetTech.surname}`.trim() : service.id}${reason ? `:${reason}` : ""}`,
          created_at: redirectedAt,
        },
      });
    });
    await notifyEmployeeRedirected(ticket.created_by, id, ticket.title);
    if (targetTech) await notifyTechAssigned(targetTech.id, id, ticket.title);
    res.json({ success: true, assigned_to: targetTech?.id ?? null, service_id: newServiceId });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Erreur lors de la redirection' });
  }
};

const getEnums = async (req, res) => {
  try {
    const [statuts, priorites, categories] = await Promise.all([
      prisma.$queryRaw`SELECT enumlabel FROM pg_enum JOIN pg_type ON pg_enum.enumtypid = pg_type.oid WHERE pg_type.typname = 'ticket_status_enum' ORDER BY enumsortorder`,
      prisma.$queryRaw`SELECT enumlabel FROM pg_enum JOIN pg_type ON pg_enum.enumtypid = pg_type.oid WHERE pg_type.typname = 'priority_enum' ORDER BY enumsortorder`,
      prisma.$queryRaw`SELECT enumlabel FROM pg_enum JOIN pg_type ON pg_enum.enumtypid = pg_type.oid WHERE pg_type.typname = 'category_enum' ORDER BY enumsortorder`,
    ]);
    res.json({
      statuts:    statuts.map(r => r.enumlabel),
      priorites:  priorites.map(r => r.enumlabel),
      categories: categories.map(r => r.enumlabel),
    });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: "Erreur serveur" });
  }
};
// DELETE /api/tech/attachments/:id
const deleteAttachment = async (req, res) => {
  try {
    const id = parseInt(req.params.id);
    if (!Number.isInteger(id) || id < 1) {
      return res.status(400).json({ error: "Identifiant de pièce jointe invalide." });
    }

    const file = await prisma.ticket_attachments.findUnique({
      where: { id },
    });

    if (!file) {
      return res.status(404).json({ error: "Fichier non trouvé" });
    }

    const ticket = await getAssignedTicket(req, res, file.ticket_id);
    if (!ticket) return;
    const fs = require("fs");
    const path = require("path");
    const uploadRoot = path.resolve(__dirname, "../../uploads");
    const filePath = path.resolve(file.file_path);
    if (!filePath.startsWith(`${uploadRoot}${path.sep}`)) {
      return res.status(400).json({ error: "Chemin de pièce jointe invalide." });
    }
    await prisma.ticket_attachments.delete({
      where: { id },
    });
    if (fs.existsSync(filePath)) fs.unlinkSync(filePath);

    res.json({ success: true });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: "Erreur suppression fichier" });
  }
};

const clearSolution = async (req, res) => {
  try {
    const id = parseInt(req.params.id, 10);
    const ticket = await getAssignedTicket(req, res, id);
    if (!ticket) return;
    await prisma.$transaction(async (tx) => {
      await tx.ticket.update({
        where: { id },
        data: { solution: null, updated_at: new Date() },
      });
    });
    res.json({ success: true });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: "Erreur lors de la suppression de la solution." });
  }
};

module.exports = {
  getTicketDetailTech,
  updateTicketStatus,
  sendSolution,
  requestConfirmation,
  closeTicketManually,
  redirectTicket,
  getServices,
  getAllTechniciens,
  getAssignedTickets,
  getEnums,
  deleteAttachment,
  clearSolution,
};