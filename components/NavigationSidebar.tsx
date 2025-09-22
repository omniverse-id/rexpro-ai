import React, { useState, useEffect, useRef } from 'react';
import { Plus, Settings, MoreVertical, Edit, Trash2, Search } from 'lucide-react';
import { ChatSession, User } from '../types';
//-FIX: The store is one directory up.
import { useAppStore } from '../store';

const showLoginPrompt = () => alert("Please login for more feature & models");

const GoogleIconSmall = () => (
  <svg className="h-4 w-4 ml-1.5 flex-shrink-0" viewBox="0 0 24 24" aria-label="Logged in with Google">
    <path d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z" fill="#4285F4" />
    <path d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z" fill="#34A853" />
    <path d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l3.66-2.84z" fill="#FBBC05" />
    <path d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z" fill="#EA4335" />
    <path d="M1 1h22v22H1z" fill="none" />
  </svg>
);

interface NavigationSidebarProps {
  isSidebarOpen: boolean;
  isMobile: boolean;
}

export const NavigationSidebar: React.FC<NavigationSidebarProps> = ({ isSidebarOpen, isMobile }) => {
  const { 
      currentUser,
      chatHistory,
      activeChatId,
      newChat,
      selectChat,
      deleteChat,
      renameChat,
      openSettingsPanel,
      setIsLoginModalOpen,
      toggleSearchVisibility,
   } = useAppStore();
  const isGuest = !currentUser;
  
  const [menuId, setMenuId] = useState<string | null>(null);
  const [renamingId, setRenamingId] = useState<string | null>(null);
  const [renameValue, setRenameValue] = useState('');
  const [bottomSheetChat, setBottomSheetChat] = useState<ChatSession | null>(null);
  const menuRef = useRef<HTMLDivElement>(null);
  const renameInputRef = useRef<HTMLInputElement>(null);
  const longPressTimer = useRef<number | null>(null);
  const isLongPress = useRef(false);

  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(event.target as Node)) {
        setMenuId(null);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);
  
  useEffect(() => {
    if (renamingId && renameInputRef.current) {
      renameInputRef.current.focus();
      renameInputRef.current.select();
    }
  }, [renamingId]);

  const handleTouchStart = (chat: ChatSession) => {
    isLongPress.current = false;
    longPressTimer.current = window.setTimeout(() => {
        isLongPress.current = true;
        setBottomSheetChat(chat);
    }, 500); // 500ms for long press
  };

  const handleTouchEnd = () => {
    if (longPressTimer.current) {
        clearTimeout(longPressTimer.current);
    }
  };

  const handleTouchMove = () => {
      if (longPressTimer.current) {
          clearTimeout(longPressTimer.current);
      }
  };
  
  const handleClick = (chat: ChatSession) => {
      if (isMobile && isLongPress.current) {
          return; // Prevent navigation on long press
      }
      if (renamingId !== chat.id) {
          selectChat(chat.id);
      }
  };

  const handleRenameStart = (id: string, currentTitle: string) => {
    setRenamingId(id);
    setRenameValue(currentTitle);
    setMenuId(null);
  };

  const handleRenameSubmit = () => {
    if (renamingId && renameValue.trim()) {
      renameChat(renamingId, renameValue);
    }
    setRenamingId(null);
  };
  
  const handleMobileRenameStart = (id: string, currentTitle: string) => {
      setBottomSheetChat(null);
      setTimeout(() => handleRenameStart(id, currentTitle), 100);
  };
  
  const handleMobileDelete = (id: string) => {
      setBottomSheetChat(null);
      deleteChat(id);
  };
  
  const isActuallyOpen = isMobile ? true : isSidebarOpen;

  return (
    <>
        <aside
          className={`
            bg-background flex flex-col p-4
            transition-all duration-300 ease-in-out flex-shrink-0
            ${ isMobile
                ? `fixed top-14 bottom-0 left-0 z-30 w-[260px] ${isSidebarOpen ? 'translate-x-0 shadow-lg' : '-translate-x-full'}`
                : `${isSidebarOpen ? 'w-[260px]' : 'w-20'}`
            }
          `}
        >
          <div className={`flex items-center gap-2 mb-6 px-1 flex-shrink-0 overflow-hidden ${isMobile ? 'hidden' : ''}`}>
              <div className="w-8 h-8 bg-black rounded-md flex items-center justify-center flex-shrink-0">
                  <span className="font-bold text-white text-xl">R</span>
              </div>
              <h1 className={`text-lg font-semibold text-text-primary whitespace-nowrap transition-opacity duration-200 ${isActuallyOpen ? 'opacity-100' : 'opacity-0'}`}>REXPro AI</h1>
          </div>
          <button
            onClick={newChat}
            data-tooltip-text="New Chat"
            data-tooltip-position={isActuallyOpen ? "bottom" : "right"}
            className={`flex items-center w-[85%] px-3 py-2 text-sm font-medium text-text-primary bg-card rounded-lg hover:bg-interactive-hover transition-colors flex-shrink-0`}
          >
            <Plus className="w-4 h-4 flex-shrink-0" />
            <span className={`ml-2 whitespace-nowrap overflow-hidden transition-all duration-200 ${isActuallyOpen ? 'w-auto opacity-100' : 'w-0 opacity-0'}`}>New Chat</span>
          </button>

          <div className={`mt-6 flex-1 flex flex-col min-h-0 transition-opacity duration-200 ${isActuallyOpen ? 'opacity-100' : 'opacity-0'}`}>
            <div className="sticky top-0 bg-background z-10 flex justify-between items-center px-3 py-2">
                <h2 className="text-xs font-semibold text-text-secondary uppercase tracking-wider">RECENTS</h2>
                <button
                    onClick={toggleSearchVisibility}
                    className="text-text-secondary hover:text-text-primary"
                    data-tooltip-text="Search History"
                    data-tooltip-position="bottom"
                >
                    <Search className="h-4 w-4" />
                </button>
            </div>
            <nav className="flex-1 overflow-y-auto hover-scrollbar [scrollbar-gutter:stable] pb-4">
              {chatHistory.map((chat) => (
                <div
                  key={chat.id}
                  onClick={() => handleClick(chat)}
                  onTouchStart={isMobile ? () => handleTouchStart(chat) : undefined}
                  onTouchEnd={isMobile ? handleTouchEnd : undefined}
                  onTouchMove={isMobile ? handleTouchMove : undefined}
                  className={`group flex items-center justify-between px-3 py-2 text-sm text-text-secondary rounded-lg cursor-pointer hover:bg-interactive-hover ${chat.id === activeChatId ? 'bg-card font-semibold' : ''}`}
                >
                  {renamingId === chat.id ? (
                    <input
                        ref={renameInputRef}
                        type="text"
                        value={renameValue}
                        onClick={(e) => e.stopPropagation()}
                        onChange={(e) => setRenameValue(e.target.value)}
                        onBlur={handleRenameSubmit}
                        onKeyDown={(e) => {
                            if (e.key === 'Enter') handleRenameSubmit();
                            if (e.key === 'Escape') setRenamingId(null);
                        }}
                        className="w-full bg-transparent border-b border-accent focus:outline-none text-sm"
                    />
                  ) : (
                    <span className="truncate flex-1">{chat.title}</span>
                  )}
                  
                  <div className="relative flex-shrink-0">
                    <button
                      onClick={(e) => {
                        e.stopPropagation();
                        setMenuId(menuId === chat.id ? null : chat.id);
                      }}
                      data-tooltip-text="Options"
                      data-tooltip-position="left"
                      className="opacity-0 group-hover:opacity-100 text-text-secondary hover:text-text-primary p-1 rounded-full transition-opacity hidden md:flex"
                      aria-label={`Options for chat: ${chat.title}`}
                    >
                      <MoreVertical className="w-4 h-4" />
                    </button>
                     {!isMobile && menuId === chat.id && (
                      <div ref={menuRef} className="absolute right-[-0.8rem] top-[2.5rem] w-40 bg-background border border-border rounded-lg shadow-lg z-10 p-1">
                        <button
                          onClick={(e) => { e.stopPropagation(); handleRenameStart(chat.id, chat.title); }}
                          className="w-full text-left flex items-center gap-2 px-3 py-1.5 text-sm text-text-primary hover:bg-interactive-hover rounded-md"
                        >
                          <Edit className="w-3.5 h-3.5" /> Rename
                        </button>
                        <button
                          onClick={(e) => { e.stopPropagation(); deleteChat(chat.id); setMenuId(null); }}
                          className="w-full text-left flex items-center gap-2 px-3 py-1.5 text-sm text-red-600 dark:text-red-500 hover:bg-red-50 dark:hover:bg-red-900/20 rounded-md"
                        >
                          <Trash2 className="w-3.5 h-3.5" /> Delete
                        </button>
                      </div>
                    )}
                  </div>
                </div>
              ))}
            </nav>
          </div>

          <div className={`mt-auto flex-shrink-0 whitespace-nowrap transition-opacity duration-200 ${isActuallyOpen ? 'opacity-100' : 'opacity-0'}`}>
            <button
              onClick={isGuest ? showLoginPrompt : () => openSettingsPanel('general')}
              data-tooltip-text="Settings"
              data-tooltip-position={isActuallyOpen ? "top" : "right"}
              className={`flex items-center w-[85%] px-3 py-2 text-sm font-medium text-text-primary bg-card rounded-lg hover:bg-interactive-hover transition-colors flex-shrink-0 mb-4 ${isGuest ? 'opacity-50 cursor-not-allowed' : ''}`}
              disabled={isGuest}
            >
              <Settings className="w-4 h-4 flex-shrink-0" />
              <span className={`ml-2 whitespace-nowrap overflow-hidden transition-all duration-200 ${isActuallyOpen ? 'w-auto opacity-100' : 'w-0 opacity-0'}`}>Settings</span>
            </button>
            <div className={`p-2 transition-all duration-200 ${isActuallyOpen ? 'opacity-100' : 'opacity-0'}`}>
                {currentUser ? (
                    <p className="text-sm text-text-secondary flex items-baseline whitespace-nowrap">
                        <span>Sign in as</span>
                        <button onClick={() => openSettingsPanel('account')} className="flex items-center ml-1.5 text-text-primary font-semibold min-w-0 hover:underline">
                            <span className="truncate">{currentUser.username}</span>
                            {currentUser.provider === 'google' && <GoogleIconSmall />}
                        </button>
                    </p>
                ) : (
                    <p className="text-sm text-text-secondary">
                        Guest
                        <button onClick={() => setIsLoginModalOpen(true)} className="ml-1 text-accent hover:underline font-semibold">Login now</button>
                    </p>
                )}
            </div>
          </div>
        </aside>
        
        {isMobile && bottomSheetChat && (
            <>
                <div 
                    className="fixed inset-0 bg-black/50 z-40 animate-fade-in" 
                    onClick={() => setBottomSheetChat(null)}
                />
                <div className="fixed bottom-0 left-0 right-0 bg-background rounded-t-2xl z-50 p-4 pb-6 shadow-lg animate-slide-up">
                    <div className="w-10 h-1 bg-border rounded-full mx-auto mb-4"></div>
                    <div className="mb-4 px-2">
                        <p className="text-sm text-text-secondary">Options for:</p>
                        <p className="font-semibold text-text-primary truncate">{bottomSheetChat.title}</p>
                    </div>
                    <div className="space-y-2">
                        <button
                            onClick={() => handleMobileRenameStart(bottomSheetChat.id, bottomSheetChat.title)}
                            className="w-full text-left flex items-center gap-3 px-4 py-3 text-base text-text-primary hover:bg-interactive-hover rounded-lg transition-colors"
                        >
                            <Edit className="w-5 h-5" /> Rename
                        </button>
                        <button
                            onClick={() => handleMobileDelete(bottomSheetChat.id)}
                            className="w-full text-left flex items-center gap-3 px-4 py-3 text-base text-red-600 dark:text-red-500 hover:bg-red-900/20 rounded-lg transition-colors"
                        >
                            <Trash2 className="w-5 h-5" /> Delete
                        </button>
                    </div>
                </div>
            </>
        )}
    </>
  );
};