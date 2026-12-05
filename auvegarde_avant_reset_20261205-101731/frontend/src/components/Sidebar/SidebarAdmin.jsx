import React, { useState } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { 
  Users, 
  Layers, 
  Settings, 
  User, 
  LogOut, 
  ChevronRight, 
  ChevronLeft 
} from "lucide-react";
import logo5G from "../../assets/images/5g-logo.svg";

// --- COMPOSANT LOGO 5G ---
const Logo5G = ({ isOpen }) => (
  <div className={`relative transition-all duration-500 flex items-center justify-center ${isOpen ? "w-36 h-20" : "w-16 h-12"}`}>
    <img src={logo5G} alt="5G Logo" className="w-full h-full drop-shadow-md object-contain" />
  </div>
);

export default function SidebarAdmin() {
  const [isOpen, setIsOpen] = useState(false);
  const location = useLocation();
  const navigate = useNavigate();
  const { t } = useTranslation("sidbar");


  const menuItems = [
    { 
      icon: Users, 
      label: t("admin.userManagement"), 
      path: "/admin/utilisateurs",
      hasNotify: true
    },
    { icon: Settings, label: t("admin.settings"),    path: "/admin/parametres" },
    { icon: User,     label: t("common.profile"),    path: "/admin/profile" },
  ];

  const handleLogout = () => {
    localStorage.clear();
    navigate("/");
  };

  return (
    <div className={`
      relative flex flex-col h-[96vh] my-[2vh] ml-[2vh]
      transition-all duration-500 ease-in-out rounded-[2.5rem] py-6 shrink-0 z-50
      bg-gradient-to-b from-white via-white to-gray-50 text-gray-800 
      shadow-[0_10px_40px_-15px_rgba(0,0,0,0.25)] border border-gray-100 backdrop-blur-sm
      ${isOpen ? "w-64" : "w-17"}
    `}>
      
      {/* ── LOGO 5G ── */}
      <div className="flex items-center justify-center mb-10">
        <Logo5G isOpen={isOpen} />
      </div>

      {/* ── BOUTON DE CONTRÔLE ── */}
      <button 
        onClick={() => setIsOpen(!isOpen)}
        className="absolute -right-4 top-10 w-8 h-8 bg-gradient-to-br from-red-500 to-red-600 border-2 border-red-400 rounded-full flex items-center justify-center text-white shadow-xl hover:shadow-2xl hover:scale-125 transition-all z-[60] hover:from-red-600 hover:to-red-700 hover:-translate-y-1"
      >
        {isOpen ? <ChevronLeft size={18} /> : <ChevronRight size={18} />}
      </button>

      {/* ── MENU ADMIN ── */}
      <div className="flex flex-col gap-6 w-full flex-1 items-center px-2">
        {menuItems.map((item) => {
          const Icon = item.icon;
          const isActive = location.pathname === item.path;

          return (
            <Link
              key={item.path}
              to={item.path}
              className={`
                group relative flex items-center transition-all duration-300 rounded-2xl
                ${isOpen ? "w-full px-5 py-3.5 gap-4" : "w-16 h-16 justify-center"}
                ${isActive
                  ? "bg-gradient-to-r from-red-500/20 via-red-400/10 to-red-500/20 text-red-600 shadow-lg hover:shadow-xl border border-red-200 hover:border-red-300" 
                  : "text-gray-500 hover:bg-gradient-to-r hover:from-gray-100 hover:to-gray-50 hover:text-gray-700 hover:shadow-md"
                }
              `}
            >
              {/* Tooltip */}
              {!isOpen && (
                <div className="absolute left-16 scale-0 group-hover:scale-100 transition-all duration-300 z-[70] origin-left">
                   <div className="bg-gradient-to-r from-red-600 to-red-500 text-white text-[12px] font-bold px-3 py-2 rounded-lg shadow-2xl border border-red-400 whitespace-nowrap">
                     {item.label}
                   </div>
                </div>
              )}

              {/* Barre verticale de sélection */}
              {isActive && isOpen && (
                <div className="absolute left-0 top-1/4 bottom-1/4 w-1.5 bg-gradient-to-b from-red-500 via-red-600 to-red-500 rounded-r-full shadow-lg" />
              )}
              
              {/* ICÔNE AVEC BADGE DE NOTIFICATION */}
              <div className="relative flex items-center justify-center shrink-0">
                <Icon size={24} strokeWidth={isActive ? 2.5 : 2} />
                
                {item.hasNotify && (
                  <span className={`
                    absolute -top-1 -right-1 w-3 h-3 rounded-full bg-gradient-to-br from-red-500 to-red-600
                    border-2 border-white animate-pulse shadow-lg
                    ${isActive ? "border-red-50" : "border-white"}
                  `} />
                )}
              </div>
              
              {isOpen && (
                <span className={`text-sm font-bold truncate ${isActive ? "text-gray-900" : "text-gray-500"}`}>
                  {item.label}
                </span>
              )}
            </Link>
          );
        })}
      </div>

      {/* ── DÉCONNEXION ── */}
      <div className="pt-4 border-t border-gray-50 flex justify-center">
        <button 
          onClick={handleLogout}
          className={`
            group relative flex items-center text-gray-400 hover:text-[#ff0113] transition-colors
            ${isOpen ? "w-full px-8 py-4 gap-4" : "w-12 h-12 justify-center"}
          `}
        >
          {!isOpen && (
            <div className="absolute left-16 scale-0 group-hover:scale-100 transition-all duration-300 origin-left">
               <div className="bg-gradient-to-r from-red-600 to-red-500 text-white text-[12px] font-bold px-3 py-2 rounded-lg shadow-2xl border border-red-400">
                 {t("common.quit")}
               </div>
            </div>
          )}
          <LogOut size={24} />
          {isOpen && <span className="text-sm font-bold">{t("common.logout")}</span>}
        </button>
      </div>
    </div>
  );
}