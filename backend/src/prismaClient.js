const { PrismaClient } = require("@prisma/client");

const prisma = new PrismaClient();

const slaConfigStore = {
  data: [{ id: 1, duration_hours: 24 }],
};

const createSlaConfigProxy = () => ({
  findMany: async () => slaConfigStore.data,
  findFirst: async () => slaConfigStore.data[0] || null,
  update: async ({ where = {}, data = {} }) => {
    const current = slaConfigStore.data.find((item) => item.id === where.id) || slaConfigStore.data[0];
    if (!current) {
      const created = { id: 1, ...data };
      slaConfigStore.data = [created];
      return created;
    }

    const updated = { ...current, ...data };
    slaConfigStore.data = slaConfigStore.data.map((item) => (item.id === current.id ? updated : item));
    return updated;
  },
});

const notificationStore = { data: [] };

const createNotificationsProxy = () => ({
  findMany: async ({ where = {}, orderBy, take } = {}) => {
    let items = notificationStore.data.filter((item) => {
      if (where.user_id !== undefined && item.user_id !== where.user_id) return false;
      if (where.is_read !== undefined && item.is_read !== where.is_read) return false;
      return true;
    });

    if (orderBy?.created_at === "desc") {
      items = [...items].sort((a, b) => new Date(b.created_at) - new Date(a.created_at));
    }

    if (take) {
      items = items.slice(0, take);
    }

    return items;
  },
  findFirst: async ({ where = {} } = {}) => {
    return notificationStore.data.find((item) => {
      if (where.user_id !== undefined && item.user_id !== where.user_id) return false;
      if (where.is_read !== undefined && item.is_read !== where.is_read) return false;
      return true;
    }) || null;
  },
  create: async ({ data }) => {
    const created = {
      id: Date.now(),
      created_at: new Date(),
      is_read: false,
      ...data,
    };
    notificationStore.data = [created, ...notificationStore.data];
    return created;
  },
  update: async ({ where = {}, data = {} }) => {
    const index = notificationStore.data.findIndex((item) => item.id === where.id);
    if (index === -1) return null;
    const updated = { ...notificationStore.data[index], ...data };
    notificationStore.data[index] = updated;
    return updated;
  },
  updateMany: async ({ where = {}, data = {} }) => {
    notificationStore.data = notificationStore.data.map((item) => {
      if (where.user_id !== undefined && item.user_id !== where.user_id) return item;
      if (where.is_read !== undefined && item.is_read !== where.is_read) return item;
      return { ...item, ...data };
    });
    return { count: notificationStore.data.length };
  },
});

const aliases = {
  user: "users",
  users: "users",
  service: "services",
  services: "services",
  ticket_history: "ticket_assignments_history",
  ticket_assignments_history: "ticket_assignments_history",
  sla_config: "sla_config",
  notifications: "notifications",
  notification: "notifications",
  ticket: "ticket",
  tickets: "ticket",
};

module.exports = new Proxy(prisma, {
  get(target, prop, receiver) {
    if (typeof prop !== "string") {
      return Reflect.get(target, prop, receiver);
    }

    if (prop === "sla_config") {
      return createSlaConfigProxy();
    }

    if (prop === "notifications" || prop === "notification") {
      return createNotificationsProxy();
    }

    if (aliases[prop]) {
      const actualName = aliases[prop];
      const actualValue = Reflect.get(target, actualName, receiver);
      if (actualValue && typeof actualValue === "object") {
        return actualValue;
      }
      return Reflect.get(target, prop, receiver);
    }

    return Reflect.get(target, prop, receiver);
  },
});