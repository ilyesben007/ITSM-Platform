import { useTranslation } from 'react-i18next';
import { useState, useRef, useEffect } from "react";
import { useNavigate } from "react-router-dom";
import {
  Bell, ChevronDown, User, LogOut, CheckCircle2,
  AlertCircle, Clock, Info, Ticket, Languages, Forward,
  Moon, Sun,
} from "lucide-react";

// ─── Role keys only (no labels here — labels come from i18n) ───────────────
const ROLE_PATH = {
  technician: "technician", technicien: "technician",
  chef_service: "director",
  manager: "manager", director: "director",
  employee: "employee", admin: "admin",
};

// Role key → i18n translation key
const ROLE_I18N_KEY = {
  technician: "roles.technician", technicien: "roles.technician",
  chef_service: "roles.director",
  manager: "roles.manager", director: "roles.director",
  employee: "roles.employee", admin: "roles.admin",
};

const LANGUAGES = [
  { code: "fr", label: "Français", flag: "🇫🇷" },
  { code: "en", label: "English",  flag: "🇬🇧" },
];

function getNotifMeta(type) {
  switch (type) {
    case "assigned":
    case "new_ticket":       return { icon: Ticket,       color: "text-blue-600 bg-blue-50"     };
    case "solution":
    case "confirmed":        return { icon: CheckCircle2, color: "text-green-600 bg-green-50"   };
    case "sla":
    case "rejected_confirm": return { icon: AlertCircle,  color: "text-red-600 bg-red-50"       };
    case "info":
    case "emp_reply":
    case "updated":          return { icon: Info,         color: "text-amber-600 bg-amber-50"   };
    case "status":           return { icon: Clock,        color: "text-purple-600 bg-purple-50" };
    case "redirect":         return { icon: Forward,      color: "text-purple-600 bg-purple-50" };
    default:                 return { icon: Info,         color: "text-gray-600 bg-gray-50"     };
  }
}

// ─── Parse raw French DB message → extract dynamic parts ─────────────────
// The DB has no metadata column, so we extract the ticket title, actor name,
// and status value directly from the known French message patterns.
// Returns { title, actor, status, ticket, variant } ready for t() interpolation.
function parseNotifParams(n) {
  const msg = n.message || "";
  const ticket = n.ticket_id ? String(n.ticket_id) : "";

  // ── Title ──────────────────────────────────────────────────────────────────
  // Messages have the title as the FIRST quoted string: …"titre"…
  // We cannot anchor to end-of-string because assigned_employee ends with
  // "…assigné à Prénom Nom." (the actor comes AFTER the title).
  const titleMatch = msg.match(/"([^"]+)"/);
  const title = titleMatch ? titleMatch[1] : "";

  // ── Actor ──────────────────────────────────────────────────────────────────
  // Two distinct patterns:
  //   a) emp_reply / confirmed / updated / reopen  → "Firstname Lastname a …"  (at the start)
  //   b) assigned_employee                         → "… assigné à Firstname Lastname."  (at the end)
  let actor = "";
  const actorStartMatch = msg.match(/^\s*([A-ZÀ-Ö][^\s]+(?: [A-ZÀ-Ö][^\s]+)*)\s+a\s/);
  if (actorStartMatch) {
    actor = actorStartMatch[1];
  } else {
    const actorEndMatch = msg.match(/assigné à ([^.]+)\./);
    if (actorEndMatch) actor = actorEndMatch[1].trim();
  }

  // ── Status ─────────────────────────────────────────────────────────────────
  const statusMatch = msg.match(/a changé\s*:\s*([^.]+)\./);
  const status = statusMatch ? statusMatch[1].trim() : "";

  // ── SLA variant ────────────────────────────────────────────────────────────
  let slaVariant = "";
  if (n.type === "sla") {
    const isWarning    = msg.includes("bientôt dépassé");
    const isUnassigned = msg.includes("non assigné");
    slaVariant = isWarning ? "warning" : isUnassigned ? "exceeded_unassigned" : "exceeded_assigned";
  }

  // ── new_ticket variant ─────────────────────────────────────────────────────
  let newVariant = "";
  if (n.type === "new_ticket") {
    newVariant = msg.includes("avec succès") ? "created" : "service";
  }

  // ── assigned variant ───────────────────────────────────────────────────────
  let assignedVariant = "";
  if (n.type === "assigned") {
    assignedVariant = msg.trimStart().startsWith("Votre ticket") ? "employee" : "technician";
  }

  return { ticket, title, actor, status, slaVariant, newVariant, assignedVariant };
}

// ─── Translate a notification using its type + parsed params ──────────────
// Falls back to n.message (raw French) if no key matches — safe for any
// notification types added in the future without a translation entry.
function resolveNotifMessage(n, t) {
  const p = parseNotifParams(n);

  switch (n.type) {
    case "assigned":
      return t(`notifications.messages.assigned_${p.assignedVariant}`, p, { defaultValue: n.message });

    case "solution":
      return t("notifications.messages.solution", p, { defaultValue: n.message });

    case "info":
  return t("notifications.messages.info", p, { defaultValue: n.message });

    case "status":
      return t("notifications.messages.status", p, { defaultValue: n.message });

    case "emp_reply":
  return t("notifications.messages.emp_reply", p, { defaultValue: n.message });

    case "confirmed":
      return t("notifications.messages.confirmed", p, { defaultValue: n.message });

    case "updated":
      return t("notifications.messages.updated", p, { defaultValue: n.message });

    case "reopen":
      return t("notifications.messages.reopen", p, { defaultValue: n.message });

    case "redirect":
      return t("notifications.messages.redirect", p, { defaultValue: n.message });

    case "new_ticket":
      return t(`notifications.messages.new_ticket_${p.newVariant}`, p, { defaultValue: n.message });

    case "sla":
      return t(`notifications.messages.sla_${p.slaVariant}`, p, { defaultValue: n.message });

    default:
      return n.message;
  }
}

function formatTime(dateStr, t) {
  if (!dateStr) return "";
  const diff = Date.now() - new Date(dateStr).getTime();
  const m = Math.floor(diff / 60000);
  const h = Math.floor(diff / 3600000);
  const d = Math.floor(diff / 86400000);
  if (m < 1)  return t("notifications.timeJustNow");
  if (m < 60) return t("notifications.timeMinutes", { count: m });
  if (h < 24) return t("notifications.timeHours",   { count: h });
  return t("notifications.timeDays", { count: d });
}

function useOnClickOutside(ref, handler) {
  useEffect(() => {
    const listener = (e) => {
      if (!ref.current || ref.current.contains(e.target)) return;
      handler();
    };
    document.addEventListener("mousedown", listener);
    return () => document.removeEventListener("mousedown", listener);
  }, [ref, handler]);
}

export default function TopNavbar() {
  const { t, i18n } = useTranslation("topnavbar");
  const navigate    = useNavigate();
  const [user, setUser] = useState(() => {
    try {
      return JSON.parse(localStorage.getItem("user") || "null");
    } catch (error) {
      console.error("Unable to read the cached user profile.", error);
      return null;
    }
  });

  const initials = user ? `${user?.name?.[0] || "?"}${user?.surname?.[0] || ""}`.toUpperCase() : "?";
  const rolePath    = ROLE_PATH[user?.role] || "";

  // Role label is now resolved via i18n so it reacts to language changes
  const roleI18nKey = ROLE_I18N_KEY[user?.role];
  const roleLabel   = roleI18nKey ? t(roleI18nKey) : (user?.role || "");

  useEffect(() => {
    const refreshUser = async () => {
      const token = localStorage.getItem("token");
      if (!token) {
        setUser(null);
        return;
      }

      try {
        const res = await fetch("http://localhost:3001/api/profile", {
          headers: { Authorization: `Bearer ${token}` },
        });
        if (!res.ok) throw new Error(`Unable to refresh profile (HTTP ${res.status}).`);
        const profile = await res.json();
        localStorage.setItem("user", JSON.stringify(profile));
        setUser(profile);
      } catch (error) {
        console.error("Unable to refresh the user profile.", error);
      }
    };

    const syncCachedUser = () => {
      try {
        setUser(JSON.parse(localStorage.getItem("user") || "null"));
      } catch (error) {
        console.error("Unable to read the cached user profile.", error);
      }
    };

    refreshUser();
    const interval = setInterval(refreshUser, 30000);
    window.addEventListener("storage", syncCachedUser);
    window.addEventListener("user-profile-updated", syncCachedUser);
    return () => {
      clearInterval(interval);
      window.removeEventListener("storage", syncCachedUser);
      window.removeEventListener("user-profile-updated", syncCachedUser);
    };
  }, []);

  const [notifOpen,   setNotifOpen]   = useState(false);
  const [profileOpen, setProfileOpen] = useState(false);
  const [langOpen,    setLangOpen]    = useState(false);

  const [activeLang, setActiveLang] = useState(
    LANGUAGES.find(l => l.code === (localStorage.getItem("lang") || "en")) || LANGUAGES[1]
  );

  const [theme, setTheme] = useState(() => {
    if (typeof window === "undefined") return "light";
    return localStorage.getItem("theme") || (window.matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light");
  });

  useEffect(() => {
    const isDark = theme === "dark";
    document.documentElement.classList.toggle("dark", isDark);
    localStorage.setItem("theme", theme);
  }, [theme]);

  const [notifs, setNotifs] = useState([]);

  const notifRef   = useRef(null);
  const profileRef = useRef(null);
  const langRef    = useRef(null);

  useOnClickOutside(notifRef,   () => setNotifOpen(false));
  useOnClickOutside(profileRef, () => setProfileOpen(false));
  useOnClickOutside(langRef,    () => setLangOpen(false));

  useEffect(() => {
    if (!user?.id) return;
    const fetchNotifs = async () => {
      try {
        const res = await fetch(`http://localhost:3001/api/notifications/${user.id}`);
        if (res.ok) setNotifs(await res.json());
        else throw new Error(`Unable to load notifications (HTTP ${res.status}).`);
      } catch (error) {
        console.error("Unable to load notifications.", error);
      }
    };
    fetchNotifs();
    const interval = setInterval(fetchNotifs, 30000);
    return () => clearInterval(interval);
  }, [user?.id]);

  const unread = notifs.filter(n => !n.is_read).length;

  const markAllRead = async () => {
    try {
      await fetch(`http://localhost:3001/api/notifications/read-all/${user.id}`, { method: "PUT" });
      setNotifs(prev => prev.map(n => ({ ...n, is_read: true })));
    } catch (error) {
      console.error("Unable to mark notifications as read.", error);
    }
  };

  const markRead = async (id) => {
    try {
      await fetch(`http://localhost:3001/api/notifications/${id}/read`, { method: "PUT" });
      setNotifs(prev => prev.map(n => n.id === id ? { ...n, is_read: true } : n));
    } catch (error) {
      console.error("Unable to mark notification as read.", error);
    }
  };

  const handleLogout = () => {
    localStorage.removeItem("token");
    localStorage.removeItem("user");
    navigate("/");
  };

  const closeAll = () => { setNotifOpen(false); setProfileOpen(false); setLangOpen(false); };

  return (
    <header className="w-full px-6 py-4" >
      <div className="flex items-center justify-between bg-white px-8 h-16 rounded-[40px] border border-[#e2e8f0] shadow-sm">

        {/* ── LEFT ── */}
        <div className="flex items-center gap-6">
          
        </div>

        {/* ── RIGHT ── */}
        <div className="flex items-center gap-4">

          <div className="relative flex items-center gap-3">
            {/* ── Language Switcher ── */}
            <div ref={langRef} className="relative">
              <button
                onClick={() => { closeAll(); setLangOpen(v => !v); }}
                className="flex items-center gap-2 px-3 py-2 rounded-2xl text-slate-500 hover:bg-slate-50 hover:text-blue-600 transition-all cursor-pointer border border-slate-100 bg-transparent"
                title={t("language.tooltip")}
              >
                <Languages size={16} />
                <span className="text-xs font-bold uppercase">{activeLang.code}</span>
                <ChevronDown size={12} className={`text-slate-300 transition-transform ${langOpen ? "rotate-180" : ""}`} />
              </button>

              {langOpen && (
                <div className="absolute right-0 mt-3 w-40 bg-white rounded-2xl shadow-2xl border border-slate-100 overflow-hidden z-50 p-1.5">
                  {LANGUAGES.map(lang => (
                    <button
                      key={lang.code}
                      onClick={() => {
                        setActiveLang(lang);
                        i18n.changeLanguage(lang.code);
                        localStorage.setItem("lang", lang.code);
                        setLangOpen(false);
                      }}
                      className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-xl text-sm transition border-none cursor-pointer
                        ${activeLang.code === lang.code
                          ? "bg-blue-50 text-blue-600 font-bold"
                          : "bg-transparent text-slate-600 hover:bg-slate-50"}`}
                    >
                      <span className="text-base">{lang.flag}</span>
                      <span className="font-semibold">{lang.label}</span>
                      {activeLang.code === lang.code && (
                        <CheckCircle2 size={13} className="ml-auto text-blue-500" />
                      )}
                    </button>
                  ))}
                </div>
              )}
            </div>

            {/* ── Theme toggle ── */}
            <button
              onClick={() => {
                closeAll();
                setTheme(prev => prev === "dark" ? "light" : "dark");
              }}
              className="flex items-center justify-center p-2.5 rounded-2xl text-slate-500 hover:bg-slate-50 hover:text-blue-600 transition-all cursor-pointer border border-slate-100 bg-transparent"
              title={t("theme.tooltip")}
            >
              {theme === "dark" ? <Sun size={16} /> : <Moon size={16} />}
            </button>
          </div>

          {rolePath !== "director" && rolePath !== "admin" && <>
          <div className="w-[1px] h-8 bg-slate-100 mx-1" />

          {/* ── Notifications ── */}
          <div ref={notifRef} className="relative">
            <button
              onClick={() => { closeAll(); setNotifOpen(v => !v); }}
              className="relative p-2.5 rounded-2xl text-slate-400 hover:bg-slate-50 hover:text-blue-600 transition-all cursor-pointer border-none bg-transparent"
              title={t("notifications.tooltip")}
            >
              <Bell size={20} />
              {unread > 0 && (
                <span className="absolute top-2.5 right-2.5 w-2 h-2 bg-red-500 rounded-full border-2 border-white" />
              )}
            </button>

            {notifOpen && (
              <div className="absolute right-0 mt-3 w-80 bg-white rounded-3xl shadow-2xl border border-slate-100 overflow-hidden z-50">
                <div className="px-5 py-4 border-b border-slate-50 flex justify-between items-center">
                  <div className="flex items-center gap-2">
                    <span className="font-bold text-slate-800">{t("notifications.title")}</span>
                    {unread > 0 && (
                      <span className="bg-blue-100 text-blue-600 text-[10px] px-2 py-0.5 rounded-full font-bold">{unread}</span>
                    )}
                  </div>
                  {unread > 0 && (
                    <button
                      onClick={markAllRead}
                      className="text-[11px] text-blue-600 hover:underline bg-transparent border-none cursor-pointer font-semibold"
                    >
                      {t("notifications.markAllRead")}
                    </button>
                  )}
                </div>

                <div className="max-h-[400px] overflow-y-auto">
                  {notifs.length === 0 ? (
                    <div className="p-8 text-center text-slate-400 text-sm">{t("notifications.empty")}</div>
                  ) : (
                    notifs.map(n => {
                      const { icon: Icon, color } = getNotifMeta(n.type);
                      return (
                        <button
                          key={n.id}
                          onClick={() => {
                            markRead(n.id);
                            setNotifOpen(false);
                            if (n.ticket_id) {
                              if (rolePath === "technician") {
  const goToService = n.type === "new_ticket" || n.type === "redirect";
  navigate(goToService
    ? `/technician/tickets-service/${n.ticket_id}`
    : `/technician/ticket-technicien/${n.ticket_id}`
  );
}else if (rolePath === "manager" || rolePath === "chef") {
                                navigate(`/manager/tickets-service/${n.ticket_id}`);
                              } else if (rolePath === "employee") {
                                navigate(`/employee/ticket/${n.ticket_id}`);
                              }
                            }
                          }}
                          className={`w-full flex gap-3 px-5 py-4 text-left hover:bg-slate-50 transition border-none bg-transparent cursor-pointer ${!n.is_read ? "bg-blue-50/30" : ""}`}
                        >
                          <div className={`w-8 h-8 rounded-xl flex items-center justify-center shrink-0 ${color}`}>
                            <Icon size={14} />
                          </div>
                          <div className="flex-1 min-w-0">
                            <div className="flex items-start justify-between gap-2">
                              <p className={`text-xs leading-snug ${!n.is_read ? "font-bold text-slate-900" : "text-slate-600"}`}>{resolveNotifMessage(n, t)}</p>
                              {!n.is_read && <span className="w-2 h-2 bg-blue-500 rounded-full shrink-0 mt-1" />}
                            </div>
                            <p className="text-[10px] text-slate-400 mt-1">{formatTime(n.created_at, t)}</p>
                          </div>
                        </button>
                      );
                    })
                  )}
                </div>
              </div>
)}
          </div>
          </>}

          <div className="w-[1px] h-8 bg-slate-100 mx-1" />

          {/* ── Profile ── */}
          <div ref={profileRef} className="relative">
            <button
              onClick={() => { closeAll(); setProfileOpen(v => !v); }}
              className="flex items-center gap-3 p-1 rounded-2xl hover:bg-slate-50 transition-all cursor-pointer border-none bg-transparent"
            >
              <div className="hidden md:flex flex-col text-right">
                <span className="text-xs font-bold text-slate-900 leading-none">{user?.name} {user?.surname}</span>
                {/* roleLabel now uses t() so it updates on language switch */}
                <span className="text-[10px] text-slate-400 font-bold mt-1 uppercase tracking-tighter">{roleLabel}</span>
              </div>
              <div className="w-10 h-10 rounded-full bg-blue-600 text-white text-xs font-black flex items-center justify-center shadow-lg ">
                {initials}
              </div>
              <ChevronDown size={14} className={`text-slate-300 transition-transform ${profileOpen ? "rotate-180" : ""}`} />
            </button>

            {profileOpen && (
              <div className="absolute right-0 mt-3 w-56 bg-white rounded-3xl shadow-2xl border border-slate-100 overflow-hidden z-50 p-2">
                <button
                  onClick={() => { navigate(`/${rolePath}/profile`); setProfileOpen(false); }}
                  className="w-full flex items-center gap-3 px-4 py-3 rounded-2xl text-sm text-slate-600 hover:bg-slate-50 hover:text-blue-600 transition border-none bg-transparent cursor-pointer"
                >
                  <User size={16} />
                  <span className="font-semibold">{t("profile.myProfile")}</span>
                </button>
                <div className="h-[1px] bg-slate-50 my-1 mx-2" />
                <button
                  onClick={handleLogout}
                  className="w-full flex items-center gap-3 px-4 py-3 rounded-2xl text-sm text-red-500 hover:bg-red-50 transition border-none bg-transparent cursor-pointer"
                >
                  <LogOut size={16} />
                  <span className="font-semibold">{t("profile.logout")}</span>
                </button>
              </div>
            )}
          </div>

        </div>
      </div>
    </header>
  );
}