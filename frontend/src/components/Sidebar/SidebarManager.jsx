import React, { useState } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { 
  BarChart3, 
  Wrench, 
  UsersRound,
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

export default function SidebarManager() {
  const [isOpen, setIsOpen] = useState(false);
  const location = useLocation();
  const navigate = useNavigate();
  const { t } = useTranslation("sidbar");

  const menuItems = [
    { 
      icon: Wrench, 
      label: t("manager.serviceTickets"), 
      path: "/manager/tickets-service",
      hasNotify: true
    },
    { icon: UsersRound, label: t("manager.technicianTasks"), path: "/manager/techniciens" },
    { icon: BarChart3, label: t("manager.performanceTracking"), path: "/manager/performances" },
    { icon: User,      label: t("common.profile"),              path: "/manager/profile" },
  ];

  const handleLogout = () => {
    localStorage.removeItem("token");
    localStorage.removeItem("user");
    navigate("/");
  };

  return (
    <div className={`
      relative flex flex-col h-[96vh] my-[2vh] ml-[2vh]
      transition-all duration-500 ease-in-out rounded-[2.5rem] py-6 shrink-0 z-50
      bg-gradient-to-b from-white via-white to-gray-50 text-gray-800 
      shadow-[0_10px_40px_-15px_rgba(0,0,0,0.2)] border border-gray-100
      ${isOpen ? "w-60" : "w-17"}
    `}>
      
      {/* ── LOGO 5G ── */}
      <div className="flex items-center justify-center mb-10">
        <Logo5G isOpen={isOpen} />
      </div>

      {/* BOUTON FLÈCHE */}
      <button 
        onClick={() => setIsOpen(!isOpen)}
        className="absolute -right-4 top-10 w-8 h-8 bg-white border border-gray-100 rounded-full flex items-center justify-center text-gray-400 shadow-md hover:text-[#ff0113] transition-all z-[60]"
      >
        {isOpen ? <ChevronLeft size={18} /> : <ChevronRight size={18} />}
      </button>

      {/* MENU */}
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
                  ? "bg-[#fff5f5] text-[#ff0113]" 
                  : "text-gray-400 hover:bg-gray-50"
                }
              `}
            >
              {/* Tooltip */}
              {!isOpen && (
                <div className="absolute left-16 scale-0 group-hover:scale-100 transition-all duration-200 z-[70] origin-left">
                   <div className="bg-[#fff5f5] text-[#ff0113] text-[12px] font-bold px-3 py-2 rounded-lg shadow-sm border border-red-50 whitespace-nowrap">
                     {item.label}
                   </div>
                </div>
              )}

              {/* Barre verticale rouge si actif */}
              {isActive && isOpen && (
                <div className="absolute left-0 top-1/4 bottom-1/4 w-1 bg-[#ff0113] rounded-r-full" />
              )}
              
              {/* ── ICÔNE AVEC LE POINT DE DÉTAIL EN ROUGE ── */}
              <div className="relative shrink-0">
                <Icon size={24} strokeWidth={isActive ? 2.5 : 2} />
                
                {item.hasNotify && (
                  <div className={`
                    absolute -top-1 -right-1.5 w-3 h-3 rounded-full bg-[#ff0113]
                    border-2 border-white 
                    ${isActive ? "border-[#fff5f5]" : "border-white"}
                    transition-colors duration-300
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

      {/* DÉCONNEXION */}
      <div className="pt-4 border-t border-gray-50 flex justify-center">
        <button 
          onClick={handleLogout}
          className={`
            group relative flex items-center text-gray-400 hover:text-[#ff0113] transition-colors
            ${isOpen ? "w-full px-8 py-4 gap-4" : "w-12 h-12 justify-center"}
          `}
        >
          {!isOpen && (
            <div className="absolute left-16 scale-0 group-hover:scale-100 transition-all duration-200 origin-left">
               <div className="bg-red-50 text-red-600 text-[12px] font-bold px-3 py-2 rounded-lg shadow-sm">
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