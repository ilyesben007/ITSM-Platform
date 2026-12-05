const prisma = require("../prismaClient");
const {
  notifyTechEmployeeReply,
  notifyTechConfirmed,
  notifyTechRejected,
} = require("./notification.service");

const employeeConfirmReply = async (req, res) => {
  try {
    const id = parseInt(req.params.id, 10);
    const { confirmed } = req.body ?? {};

    if (confirmed !== true && confirmed !== false && confirmed !== "true" && confirmed !== "false") {
      return res.status(400).json({ error: "confirmed requis" });
    }
    if (req.user?.role !== "employee") {
      return res.status(403).json({ error: "Accès réservé aux employés." });
    }

    const isConfirmed = confirmed === true || confirmed === "true";
    const ticket = await prisma.ticket.findUnique({
      where: { id },
      select: { created_by: true, assigned_to: true, title: true },
    });
    if (!ticket) return res.status(404).json({ error: "Ticket introuvable." });
    if (ticket.created_by !== req.user.id) {
      return res.status(403).json({ error: "Ce ticket ne vous appartient pas." });
    }
    const comments = await prisma.ticket_comments.findMany({
      where: { ticket_id: id },
      orderBy: { created_at: "desc" },
      select: { comment: true, created_at: true },
    });
    const lastConfirm = comments.find((comment) => comment.comment.startsWith("confirmation_request:"));
    if (!lastConfirm) {
      return res.status(400).json({ error: "Aucune demande de confirmation." });
    }
    const alreadyReplied = comments.some((comment) =>
      new Date(comment.created_at) > new Date(lastConfirm.created_at) &&
      /^(employee_confirmed|employee_rejected)(:|$)/.test(comment.comment)
    );
    if (alreadyReplied) {
      return res.status(400).json({ error: "Vous avez déjà répondu à cette demande." });
    }

    const repliedAt = new Date();
    await prisma.$transaction(async (tx) => {
      await tx.ticket.update({
        where: { id },
        data: {
          is_resolved_confirmed: isConfirmed,
          status: isConfirmed ? "resolved" : "in_progress",
          updated_at: repliedAt,
        },
      });
      await tx.ticket_comments.create({
        data: {
          ticket_id: id,
          user_id: req.user.id,
          comment: isConfirmed ? "employee_confirmed" : "employee_rejected",
          created_at: repliedAt,
        },
      });
    });
    if (ticket.assigned_to) {
      const employee = await prisma.users.findUnique({ where: { id: req.user.id }, select: { name: true, surname: true } });
      const empName = employee ? `${employee.name} ${employee.surname}`.trim() : "L'employé";

      if (isConfirmed) {
        await notifyTechConfirmed(ticket.assigned_to, id, ticket.title, empName);
      } else {
        await notifyTechRejected(ticket.assigned_to, id, ticket.title, empName);
      }
    }

    res.json({ success: true, confirmed: isConfirmed });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: "Erreur serveur" });
  }
};

const employeeReply = async (req, res) => {
  const files = req.files ?? [];
  try {
    const id = parseInt(req.params.id, 10);
    const { message } = req.body ?? {};
    if (req.user?.role !== "employee") {
      return res.status(403).json({ error: "Accès réservé aux employés." });
    }

    if ((typeof message !== "string" || !message.trim()) && files.length === 0) {
      return res.status(400).json({ error: "Message ou fichier requis" });
    }
    const ticket = await prisma.ticket.findUnique({
      where: { id },
      select: { created_by: true, assigned_to: true, title: true },
    });
    if (!ticket) {
      const fs = require("fs");
      files.forEach((file) => { if (fs.existsSync(file.path)) fs.unlinkSync(file.path); });
      return res.status(404).json({ error: "Ticket introuvable." });
    }
    if (ticket.created_by !== req.user.id) {
      const fs = require("fs");
      files.forEach((file) => { if (fs.existsSync(file.path)) fs.unlinkSync(file.path); });
      return res.status(403).json({ error: "Ce ticket ne vous appartient pas." });
    }
    const repliedAt = new Date();
    const comment = await prisma.$transaction(async (tx) => {
      const createdComment = await tx.ticket_comments.create({
        data: {
          ticket_id: id,
          user_id: req.user.id,
          comment: `employee_reply:${typeof message === "string" ? message.trim() : ""}`,
          created_at: repliedAt,
        },
      });
      if (files.length > 0) {
        await tx.ticket_attachments.createMany({
          data: files.map((file) => ({
            ticket_id: id,
            file_name: require("path").basename(file.originalname).replace(/[^\w.-]/g, "_"),
            file_path: file.path,
            uploaded_by: req.user.id,
            uploaded_at: repliedAt,
          })),
        });
      }
      await tx.ticket.update({ where: { id }, data: { updated_at: repliedAt } });
      return createdComment;
    });
    if (ticket.assigned_to) {
      const employee = await prisma.users.findUnique({ where: { id: req.user.id }, select: { name: true, surname: true } });
      const empName = employee ? `${employee.name} ${employee.surname}`.trim() : "L'employé";
      await notifyTechEmployeeReply(ticket.assigned_to, id, ticket.title, empName);
    }

    res.json({ success: true, commentId: comment.id, filesUploaded: files.length });
  } catch (err) {
    console.error(err);
    const fs = require("fs");
    files.forEach((file) => {
      if (fs.existsSync(file.path)) fs.unlinkSync(file.path);
    });
    res.status(500).json({ error: "Erreur envoi" });
  }
};

module.exports = { employeeConfirmReply, employeeReply };