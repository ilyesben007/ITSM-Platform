import { useCallback, useEffect, useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { HiOutlineArrowPath, HiOutlineMagnifyingGlass, HiOutlineUsers } from "react-icons/hi2";
import { formatDate } from "../../../constants/ticketKeys";

const CLOSED_STATUSES = new Set(["closed", "resolved", "rejected"]);

export default function ManagerTechniciansPage() {
  const { t } = useTranslation(["manager", "common"]);
  const navigate = useNavigate();
  const [workload, setWorkload] = useState({ service: null, technicians: [] });
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const loadWorkload = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const token = localStorage.getItem("token") || sessionStorage.getItem("token");
      if (!token) {
        navigate("/", { replace: true });
        return;
      }
      const response = await fetch("http://localhost:3001/api/manager/technicians/workload", {
        headers: { Authorization: `Bearer ${token}` },
      });
      const data = await response.json().catch(() => ({}));
      if (response.status === 401) {
        localStorage.removeItem("token");
        localStorage.removeItem("user");
        sessionStorage.removeItem("token");
        sessionStorage.removeItem("user");
        navigate("/", { replace: true });
        return;
      }
      if (!response.ok) {
        throw new Error(data.error || data.message || t("technicians.loadError"));
      }
      if (!Array.isArray(data.technicians)) {
        throw new Error(t("technicians.loadError"));
      }
      setWorkload(data);
    } catch (err) {
      console.error("Technician workload fetch failed:", err);
      setError(err.message || t("technicians.loadError"));
    } finally {
      setLoading(false);
    }
  }, [navigate, t]);

  useEffect(() => {
    loadWorkload();
  }, [loadWorkload]);

  const filteredTechnicians = useMemo(() => {
    const query = search.trim().toLocaleLowerCase();
    return workload.technicians
      .map((technician) => ({
        ...technician,
        visibleTickets: technician.ticket_ticket_assigned_toTouser.filter((ticket) =>
          (!statusFilter || ticket.status === statusFilter) &&
          (!query ||
            `${technician.name || ""} ${technician.surname || ""} ${technician.email || ""}`
              .toLocaleLowerCase().includes(query) ||
            `#${ticket.id} ${ticket.title}`.toLocaleLowerCase().includes(query))
        ),
      }))
      .filter((technician) =>
        technician.visibleTickets.length > 0 ||
        (!query && !statusFilter)
      );
  }, [workload.technicians, search, statusFilter]);

  const allTickets = workload.technicians.flatMap(
    (technician) => technician.ticket_ticket_assigned_toTouser
  );
  const activeCount = allTickets.filter((ticket) => !CLOSED_STATUSES.has(ticket.status)).length;
  const statuses = [...new Set(allTickets.map((ticket) => ticket.status).filter(Boolean))];
  const fullName = (person) => `${person.name || ""} ${person.surname || ""}`.trim() || person.email;
  const tStatus = (status) => t(`status.${status}`, { ns: "common", defaultValue: status });
  const tPriority = (priority) => t(`priority.${priority}`, { ns: "common", defaultValue: priority || "—" });
  const statusColor = (status) => CLOSED_STATUSES.has(status)
    ? { background: "#f1f5f9", color: "#475569" }
    : { background: "#eff6ff", color: "#1d4ed8" };

  if (loading) {
    return <div style={{ padding: 32, color: "#64748b" }}>{t("technicians.loading")}</div>;
  }

  return (
    <div style={{ minHeight: "100%", padding: "28px 32px", background: "#faf9f7" }}>
      <header style={{ display: "flex", alignItems: "flex-start", justifyContent: "space-between", gap: 16, marginBottom: 24 }}>
        <div>
          <h1 style={{ margin: 0, color: "#0f172a", fontSize: 24, fontWeight: 750 }}>
            {t("technicians.title")}
          </h1>
          <p style={{ margin: "6px 0 0", color: "#64748b", fontSize: 14 }}>
            {t("technicians.subtitle")}
          </p>
        </div>
        <button
          type="button"
          onClick={loadWorkload}
          style={{ display: "flex", alignItems: "center", gap: 7, padding: "9px 13px", border: "1px solid #e2e8f0", borderRadius: 9, background: "#fff", color: "#334155", cursor: "pointer" }}
        >
          <HiOutlineArrowPath size={16} /> {t("performances.retry")}
        </button>
      </header>

      {error ? (
        <div role="alert" style={{ padding: 16, border: "1px solid #fecaca", borderRadius: 10, background: "#fef2f2", color: "#b91c1c" }}>
          <p style={{ margin: "0 0 12px" }}>{error}</p>
          <button type="button" onClick={loadWorkload} style={{ border: 0, borderRadius: 7, padding: "8px 12px", background: "#b91c1c", color: "#fff", cursor: "pointer" }}>
            {t("technicians.retry")}
          </button>
        </div>
      ) : (
        <>
          <div style={{ display: "flex", alignItems: "center", flexWrap: "wrap", gap: 12, marginBottom: 18 }}>
            <span style={{ padding: "7px 12px", borderRadius: 20, background: "#fff", border: "1px solid #e2e8f0", color: "#475569", fontSize: 12 }}>
              {t("technicians.service")}: <strong>{workload.service || t("technicians.unassignedService")}</strong>
            </span>
            <span style={{ padding: "7px 12px", borderRadius: 20, background: "#eff6ff", color: "#1d4ed8", fontSize: 12 }}>
              {t("technicians.technician")}: <strong>{workload.technicians.length}</strong>
            </span>
            <span style={{ padding: "7px 12px", borderRadius: 20, background: "#fff7ed", color: "#c2410c", fontSize: 12 }}>
              {t("technicians.active")}: <strong>{activeCount}</strong>
            </span>
          </div>

          <div style={{ display: "flex", flexWrap: "wrap", gap: 10, marginBottom: 20 }}>
            <label style={{ position: "relative", flex: "1 1 280px", maxWidth: 460 }}>
              <HiOutlineMagnifyingGlass size={16} style={{ position: "absolute", left: 11, top: 11, color: "#94a3b8" }} />
              <input
                value={search}
                onChange={(event) => setSearch(event.target.value)}
                placeholder={t("technicians.search")}
                style={{ boxSizing: "border-box", width: "100%", height: 38, padding: "0 12px 0 35px", border: "1px solid #e2e8f0", borderRadius: 8, background: "#fff", outline: "none" }}
              />
            </label>
            <select
              value={statusFilter}
              onChange={(event) => setStatusFilter(event.target.value)}
              aria-label={t("technicians.status")}
              style={{ minWidth: 170, height: 38, padding: "0 10px", border: "1px solid #e2e8f0", borderRadius: 8, background: "#fff", color: "#334155" }}
            >
              <option value="">{t("technicians.allStatuses")}</option>
              {statuses.map((status) => <option key={status} value={status}>{tStatus(status)}</option>)}
            </select>
          </div>

          {workload.technicians.length === 0 ? (
            <div style={{ padding: 28, border: "1px solid #e2e8f0", borderRadius: 12, background: "#fff", color: "#64748b", textAlign: "center" }}>
              <HiOutlineUsers size={28} style={{ marginBottom: 8, color: "#94a3b8" }} />
              <div>{t("technicians.noTechnicians")}</div>
            </div>
          ) : filteredTechnicians.length === 0 ? (
            <div style={{ padding: 28, border: "1px solid #e2e8f0", borderRadius: 12, background: "#fff", color: "#64748b", textAlign: "center" }}>
              {t("common:noTicketsFilter")}
            </div>
          ) : (
            <div style={{ display: "grid", gap: 16 }}>
              {filteredTechnicians.map((technician) => (
                <section key={technician.id} style={{ overflow: "hidden", border: "1px solid #e8e2d9", borderRadius: 12, background: "#fff", boxShadow: "0 2px 8px rgba(15,23,42,.03)" }}>
                  <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: 12, padding: "16px 18px", borderBottom: "1px solid #f1f5f9" }}>
                    <div>
                      <h2 style={{ margin: 0, color: "#0f172a", fontSize: 16, fontWeight: 700 }}>{fullName(technician)}</h2>
                      <div style={{ marginTop: 4, color: "#64748b", fontSize: 12 }}>{technician.email}</div>
                    </div>
                    <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
                      <span style={{ padding: "4px 9px", borderRadius: 20, background: technician.is_active ? "#f0fdf4" : "#f1f5f9", color: technician.is_active ? "#15803d" : "#64748b", fontSize: 11, fontWeight: 600 }}>
                        {technician.is_active ? t("technicians.activeAccount") : t("technicians.inactiveAccount")}
                      </span>
                      <span style={{ color: "#475569", fontSize: 12, fontWeight: 600 }}>
                        {t("technicians.tasks")}: {technician.visibleTickets.length}
                      </span>
                    </div>
                  </div>

                  {technician.visibleTickets.length === 0 ? (
                    <p style={{ margin: 0, padding: 18, color: "#94a3b8", fontSize: 13 }}>{t("technicians.noTasks")}</p>
                  ) : (
                    <div style={{ overflowX: "auto" }}>
                      <table style={{ width: "100%", borderCollapse: "collapse", minWidth: 650, textAlign: "left" }}>
                        <thead>
                          <tr style={{ background: "#fafbfc", color: "#64748b", fontSize: 11, textTransform: "uppercase", letterSpacing: ".04em" }}>
                            {[t("technicians.ticket"), t("technicians.status"), t("technicians.priority"), t("technicians.createdAt")].map((label) => (
                              <th key={label} style={{ padding: "10px 16px", fontWeight: 650 }}>{label}</th>
                            ))}
                          </tr>
                        </thead>
                        <tbody>
                          {technician.visibleTickets.map((ticket) => (
                            <tr key={ticket.id} style={{ borderTop: "1px solid #f1f5f9", color: "#334155", fontSize: 13 }}>
                              <td style={{ padding: "12px 16px" }}>
                                <button
                                  type="button"
                                  onClick={() => navigate(`/manager/tickets-service/${ticket.id}`)}
                                  style={{ padding: 0, border: 0, background: "none", color: "#1d4ed8", font: "inherit", fontWeight: 650, textAlign: "left", cursor: "pointer" }}
                                >
                                  #{ticket.id} · {ticket.title}
                                </button>
                              </td>
                              <td style={{ padding: "12px 16px" }}>
                                <span style={{ ...statusColor(ticket.status), display: "inline-block", padding: "4px 8px", borderRadius: 14, fontSize: 11, fontWeight: 600 }}>
                                  {tStatus(ticket.status)}
                                </span>
                              </td>
                              <td style={{ padding: "12px 16px" }}>{tPriority(ticket.priority)}</td>
                              <td style={{ padding: "12px 16px", whiteSpace: "nowrap" }}>{formatDate(t, ticket.created_at)}</td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  )}
                </section>
              ))}
            </div>
          )}
        </>
      )}
    </div>
  );
}
