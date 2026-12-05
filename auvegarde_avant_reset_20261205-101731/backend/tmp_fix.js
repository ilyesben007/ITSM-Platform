const fs = require('fs');
const path = 'c:/Users/ilyes.benbouziane/Desktop/PFE-main/PFE-main/backend/src/controllers/technicien.controller.js';
let text = fs.readFileSync(path, 'utf8');

const newDetail = `// ── GET détail ticket technicien ───────────────────────────────────────────
const getTicketDetailTech = async (req, res) => {
  try {
    const id = parseInt(req.params.id);

    const ticket = await prisma.ticket.findUnique({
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

    if (!ticket) return res.status(404).json({ error: 'Ticket non trouvé' });

    const assignmentHistory = await prisma.ticket_assignments_history.findFirst({
      where: { ticket_id: id, to_user_id: ticket.assigned_to ?? null },
      orderBy: { created_at: 'asc' },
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

    const message = (ticket.ticket_comments || []).map((comment) => ({
      id: comment.id,
      message: comment.comment,
      comment_type: comment.comment.startsWith('status_changed:') ? 'status' : 'comment',
      author: (comment.users?.name ?? '') + ' ' + (comment.users?.surname ?? '').trim(),
      authorRole: comment.users?.role ?? '',
      authorId: comment.users?.id ?? null,
      date: comment.created_at,
      files: [],
    }));

    res.json({
      id: ticket.id,
      title: ticket.title,
      description: ticket.description,
      category: ticket.category,
      type: ticket.category,
      status: ticket.status,
      priority: ticket.priority,
      impact: ticket.impact,
      urgency: ticket.urgency,
      sla_date_limite: ticket.sla_due_date,
      sla_date_debut: ticket.created_at,
      createdAt: ticket.created_at,
      updatedAt: ticket.updated_at,
      assignedAt: assignmentHistory?.created_at ?? ticket.created_at,
      closedAt: ['closed', 'rejected'].includes(ticket.status) ? ticket.updated_at : null,
      solution: ticket.solution,
      sla_statut: ticket.status,
      redirect_note: null,
      redirectInfo: null,
      sla_pause_elapsed_ms: null,
      closing_note: null,
      is_resolved_confirmed: ticket.is_resolved_confirmed,
      confirmation_requested: false,
      employee: ticket.user_ticket_created_byTouser,
      technician: ticket.user_ticket_assigned_toTouser,
      service: ticket.service?.name ?? null,
      serviceId: ticket.service?.id ?? null,
      assignedBy,
      assigned_action: ticket.assigned_to ? 'assigned' : null,
      message,
      ticket_attachments: (ticket.ticket_attachments || []).map((a) => ({
        id: a.id,
        fileName: a.file_name,
        filePath: a.file_path ? a.file_path.replace(/^.*[\\/]uploads[\\/]/, 'uploads/').replace(/\\/g, '/') : null,
        uploadedBy: (a.user?.name ?? '') + ' ' + (a.user?.surname ?? '').trim(),
        uploadedAt: a.uploaded_at,
      })),
    });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Erreur serveur' });
  }
};
`;

const newStatus = `// ── PUT statut ─────────────────────────────────────────────────────────────
const updateTicketStatus = async (req, res) => {
  try {
    const id = parseInt(req.params.id);
    const { status, technicianId } = req.body;

    const valid = ['open', 'in_progress', 'pending', 'pending_supplier', 'resolved', 'closed', 'rejected'];
    if (!valid.includes(status)) return res.status(400).json({ error: 'Statut invalide' });

    const currentTicket = await prisma.ticket.findUnique({
      where: { id },
      select: { status: true, title: true, created_by: true },
    });

    if (!currentTicket) return res.status(404).json({ error: 'Ticket non trouvé' });

    await prisma.ticket.update({
      where: { id },
      data: { status, updated_at: new Date() },
    });

    if (currentTicket.status !== status) {
      await prisma.ticket_comments.create({
        data: {
          ticket_id: id,
          user_id: technicianId ? parseInt(technicianId) : null,
          comment: \`status_changed:\${status}\`,
          created_at: new Date(),
        },
      });
    }

    res.json({ success: true, status });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Erreur lors de la mise à jour du statut' });
  }
};
`;

const newAssigned = `// ── GET tickets assignés ───────────────────────────────────────────────────
const getAssignedTickets = async (req, res) => {
  try {
    const techId = parseInt(req.params.techId);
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
        orderBy: { created_at: 'asc' },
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
`;

const start1 = text.indexOf('const getTicketDetailTech = async');
const end1 = text.indexOf('const updateTicketStatus = async');
text = text.slice(0, start1) + newDetail + text.slice(end1);

const start2 = text.indexOf('const updateTicketStatus = async');
const end2 = text.indexOf('const getAssignedTickets = async');
text = text.slice(0, start2) + newStatus + text.slice(end2);

const start3 = text.indexOf('const getAssignedTickets = async');
const end3 = text.indexOf('// ── GET enums');
text = text.slice(0, start3) + newAssigned + text.slice(end3);
fs.writeFileSync(path, text, 'utf8');
console.log('updated');
