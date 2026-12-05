import React, { useState, useEffect } from "react";
import { MdEmail, MdPhone, MdLocationOn, MdBadge, MdDomain, MdWork, MdMeetingRoom, MdApartment } from "react-icons/md";
import { HiOutlineIdentification } from "react-icons/hi2";
import { useTranslation } from "react-i18next";
import { useNavigate } from "react-router-dom";

const InfoRow = ({ icon: Icon, label, value, iconColor = "#94a3b8" }) => (
  <div style={{ display: "flex", alignItems: "center", gap: 16, padding: "18px 0", borderBottom: "1px solid #f1ede8" }}>
    <div style={{ width: 52, height: 52, borderRadius: 14, background: "#faf9f7", border: "1px solid #e8e2d9", display: "flex", alignItems: "center", justifyContent: "center", flexShrink: 0 }}>
      <Icon size={26} color={iconColor} />
    </div>
    <div>
      <p style={{ fontSize: 11, fontWeight: 700, color: "#b0a99e", textTransform: "uppercase", letterSpacing: "0.8px", margin: "0 0 4px" }}>{label}</p>
      <p style={{ fontSize: 15, fontWeight: 600, color: "#1e293b", margin: 0 }}>{value || "—"}</p>
    </div>
  </div>
);

const Card = ({ title, icon: Icon, children, span }) => (
  <div style={{ background: "#fff", border: "1px solid #d9d4cc", borderRadius: 14, padding: "28px 30px", gridColumn: span }}>
    {title && (
      <div style={{ display: "flex", alignItems: "center", gap: 10, marginBottom: 6, paddingBottom: 18, borderBottom: "1px solid #f1ede8" }}>
        <div style={{ width: 36, height: 36, borderRadius: 10, background: "#fdf2f2", display: "flex", alignItems: "center", justifyContent: "center" }}>
          <Icon size={20} color="#b20000" />
        </div>
        <span style={{ fontSize: 12, fontWeight: 700, color: "#94a3b8", textTransform: "uppercase", letterSpacing: "1px" }}>{title}</span>
      </div>
    )}
    {children}
  </div>
);

export default function ProfilePage() {
  const { t } = useTranslation("profil");
  const navigate = useNavigate();
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [retryCount, setRetryCount] = useState(0);

  useEffect(() => {
    let active = true;
    const controller = new AbortController();

    (async () => {
      try {
        const token = localStorage.getItem("token");
        if (!token) {
          navigate("/", { replace: true });
          return;
        }
        const res = await fetch("http://localhost:3001/api/profile", {
          headers: { Authorization: `Bearer ${token}` },
          signal: controller.signal,
        });
        if (res.status === 401) {
          localStorage.removeItem("token");
          localStorage.removeItem("user");
          navigate("/", { replace: true });
          return;
        }
        if (!res.ok) throw new Error(t("errors.loadError"));
        const profile = await res.json();
        if (active) setUser(profile);
      } catch (err) {
        if (active && err.name !== "AbortError") setError(t("errors.cannotLoad"));
      } finally {
        if (active) setLoading(false);
      }
    })();
    return () => {
      active = false;
      controller.abort();
    };
  }, [navigate, retryCount, t]);

 if (loading) return (
  <div style={{ display: "flex", alignItems: "center", justifyContent: "center", minHeight: "100vh", background: "#f9f6f2" }}>
    <div style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: 12 }}>
      <div style={{ width: 36, height: 36, border: "3px solid #e2e8f0", borderTopColor: "#b91c1c", borderRadius: "50%", animation: "spin 0.8s linear infinite" }} />
    </div>
  </div>
);
  if (error || !user) return (
    <div style={{ padding: 28 }}>
      <h1 className="text-2xl font-bold text-slate-900">{t("pageTitle")}</h1>
      <p role="alert" style={{ color: "#b91c1c", marginTop: 16 }}>{error || t("errors.cannotLoad")}</p>
      <button
        type="button"
        onClick={() => {
          setError("");
          setLoading(true);
          setRetryCount((count) => count + 1);
        }}
        style={{ marginTop: 8, padding: "8px 14px", borderRadius: 8, background: "#b20000", color: "#fff", fontWeight: 600 }}
      >
        {t("errors.retry")}
      </button>
    </div>
  );

  const initials = `${user.name?.[0] ?? ""}${user.surname?.[0] ?? ""}`.toUpperCase();

  return (
    <div style={{ minHeight: "100vh", fontFamily: "sans-serif" }}>

      {/* Header */}
      <div style={{ borderBottom: "1px solid #e8e2d9", padding: "14px 28px" }}>
        <h1 className="text-2xl font-bold text-slate-900">{t("pageTitle")}</h1>
        <p style={{ fontSize: 14, color: "#6b7280", margin: 0, fontWeight: 500 }}>{t("pageSubtitle")}</p>
      </div>

      {/* Body */}
      <div style={{ padding: "20px 28px" }}>
        <div style={{ display: "grid", gridTemplateColumns: "repeat(3, 1fr)", gap: 16, width: "100%" }}>

          {/* ── Identity hero card (full width) ── */}
          <div style={{ gridColumn: "1 / -1", background: "#fff", border: "1px solid #d9d4cc", borderRadius: 14, padding: "24px 28px", display: "flex", alignItems: "center", gap: 22 }}>
            <div style={{ position: "relative", flexShrink: 0 }}>
              <div style={{ width: 72, height: 72, borderRadius: "50%", background: "linear-gradient(135deg,#3b82f6,#1d4ed8)", display: "flex", alignItems: "center", justifyContent: "center", fontSize: 24, fontWeight: 800, color: "#fff", letterSpacing: "-1px" }}>
                {initials}
              </div>
              <div style={{ position: "absolute", bottom: -3, right: -3, width: 16, height: 16, borderRadius: "50%", background: "#22c55e", border: "2.5px solid #fff" }} />
            </div>
            <div style={{ flex: 1 }}>
              <p style={{ fontSize: 10, fontWeight: 700, color: "#b20000", textTransform: "uppercase", letterSpacing: "1.5px", marginBottom: 4 }}>{t("collaboratorLabel")}</p>
              <h2 style={{ fontSize: 20, fontWeight: 800, color: "#0f172a", margin: "0 0 6px" }}>{user.name} {user.surname}</h2>
              <span style={{ display: "inline-flex", alignItems: "center", gap: 5, background: "#faf9f7", border: "1px solid #e2ddd8", borderRadius: 20, padding: "3px 12px", fontSize: 12, fontWeight: 600, color: "#64748b" }}>
                <HiOutlineIdentification size={13} />
                {t(`roles.${user.role}`, { defaultValue: user.role })}
              </span>
            </div>
            <div style={{ textAlign: "right" }}>
              <span style={{
                fontSize: 11, fontWeight: 700,
                color: user.is_active === false ? "#b91c1c" : "#16a34a",
                background: user.is_active === false ? "#fef2f2" : "#f0fdf4",
                border: `1px solid ${user.is_active === false ? "#fecaca" : "#bbf7d0"}`,
                borderRadius: 20, padding: "4px 12px",
              }}>● {t(user.is_active === false ? "inactive" : "active")}</span>
            </div>
          </div>

          {/* ── Contact ── */}
          <Card title={t("cards.contact")} icon={MdEmail}>
            <div style={{ marginTop: 12 }}>
              <InfoRow icon={MdEmail} label={t("fields.email")} value={user.email} iconColor="#3b82f6" />
              <InfoRow icon={MdPhone} label={t("fields.phone")} value={user.phone} iconColor="#22c55e" />
            </div>
          </Card>

          {/* ── Localisation ── */}
          <Card title={t("cards.location")} icon={MdLocationOn}>
            <div style={{ marginTop: 12 }}>
              <InfoRow icon={MdApartment}   label={t("fields.block")}  value={user.block_number ? `${t("fields.blockPrefix")} ${user.block_number}` : null} iconColor="#8b5cf6" />
              <InfoRow icon={MdMeetingRoom} label={t("fields.office")} value={user.office ? ` ${user.office}` : null} iconColor="#f59e0b" />
            </div>
          </Card>

          {/* ── Poste ── */}
          <Card title={t("cards.position")} icon={MdWork}>
            <div style={{ marginTop: 12 }}>
              <InfoRow icon={MdWork}   label={t("fields.jobTitle")}   value={user.job_title}  iconColor="#8d1212" />
              <InfoRow icon={MdDomain} label={t("fields.department")} value={user.department} iconColor="#0ea5e9" />
              {(user.role === "technician" || user.role === "manager" ) && (
                <InfoRow icon={MdBadge} label={t("fields.service")} value={user.service?.name} iconColor="#7c3aed" />
              )}
            </div>
          </Card>

        </div>
      </div>
    </div>
  );
}