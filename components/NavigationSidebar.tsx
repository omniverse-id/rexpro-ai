import React, { useState, useEffect, useRef } from 'react';
import { Plus, Settings, MoreVertical, Edit, Trash2 } from 'lucide-react';
import { ChatSession, User } from '../types';
import { useAppStore } from '../store';

const showLoginPrompt = () => alert("Please login for more feature & models");

const GoogleIconSmall = () => (
    <svg viewBox="0 0 48 48" className="h-4 w-4 ml-1.5 flex-shrink-0" aria-label="Logged in with Google">
        <path fill="#4285F4" d="M24 9.5c3.9 0 6.8 1.6 8.4 3.1l6.3-6.3C34.9 2.5 30 .5 24 .5 14.9.5 7.3 5.9 4.1 13.6l7.8 6C13.6 13.5 18.3 9.5 24 9.5z"></path>
        <path fill="#34A853" d="M46.1 24.5c0-1.6-.1-3.2-.4-4.7H24v9h12.4c-.5 2.8-2.2 5.2-4.8 6.8l7.8 6c4.6-4.2 7.3-10.4 7.3-17.1z"></path>
        <path fill="#FBBC05" d="M11.9 28.6c-.5-1.5-.8-3-.8-4.6s.3-3.1.8-4.6l-7.8-6C1.6 16.9.5 20.3.5 24s1.1 7.1 3.6 10.6l7.8-6z"></path>
        <path fill="#EA4335" d="M24 47.5c5.1 0 9.4-1.7 12.5-4.6l-7.8-6c-1.7 1.1-3.9 1.8-6.7 1.8-5.6 0-10.4-3.9-12.1-9.2l-7.8 6C7.3 41.6 14.9 47.5 24 47.5z"></path>
        <path fill="none" d="M0 0h48v48H0z"></path>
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
      openSettingsModal,
      setIsLoginModalOpen,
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
            bg-white dark:bg-gray-950 flex flex-col p-4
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
              <h1 className={`text-lg font-semibold text-gray-800 dark:text-gray-200 whitespace-nowrap transition-opacity duration-200 ${isActuallyOpen ? 'opacity-100' : 'opacity-0'}`}>REXPro AI</h1>
          </div>
          <button
            onClick={newChat}
            data-tooltip-text="New Chat"
            data-tooltip-position={isActuallyOpen ? "bottom" : "right"}
            className="flex items-center w-[85%] px-3 py-2 text-sm font-medium text-gray-700 bg-gray-100 rounded-lg hover:bg-gray-200 dark:bg-gray-800 dark:text-gray-300 dark:hover:bg-gray-700 transition-colors flex-shrink-0"
          >
            <Plus className="w-4 h-4 flex-shrink-0" />
            <span className={`ml-2 whitespace-nowrap overflow-hidden transition-all duration-200 ${isActuallyOpen ? 'w-auto opacity-100' : 'w-0 opacity-0'}`}>New Chat</span>
          </button>

          <div className={`mt-6 flex-1 flex flex-col min-h-0 transition-opacity duration-200 ${isActuallyOpen ? 'opacity-100' : 'opacity-0'}`}>
            <h2 className="sticky top-0 bg-white dark:bg-gray-950 z-10 text-xs font-semibold text-gray-400 dark:text-gray-500 uppercase tracking-wider mb-2 px-3 py-2">RECENTS</h2>
            <nav className="flex-1 overflow-y-auto hover-scrollbar [scrollbar-gutter:stable] pb-4">
              {chatHistory.map((chat) => (
                <div
                  key={chat.id}
                  onClick={() => handleClick(chat)}
                  onTouchStart={isMobile ? () => handleTouchStart(chat) : undefined}
                  onTouchEnd={isMobile ? handleTouchEnd : undefined}
                  onTouchMove={isMobile ? handleTouchMove : undefined}
                  className={`group flex items-center justify-between px-3 py-2 text-sm text-gray-600 dark:text-gray-400 rounded-lg cursor-pointer hover:bg-gray-50 dark:hover:bg-gray-800/50 ${chat.id === activeChatId ? 'bg-gray-100 dark:bg-gray-800/80 font-semibold' : ''}`}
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
                        className="w-full bg-transparent border-b border-blue-500 focus:outline-none text-sm"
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
                      className="opacity-0 group-hover:opacity-100 text-gray-500 hover:text-gray-800 dark:text-gray-400 dark:hover:text-gray-200 p-1 rounded-full transition-opacity hidden md:flex"
                      aria-label={`Options for chat: ${chat.title}`}
                    >
                      <MoreVertical className="w-4 h-4" />
                    </button>
                     {!isMobile && menuId === chat.id && (
                      <div ref={menuRef} className="absolute right-[-0.8rem] top-[2.5rem] w-40 bg-white dark:bg-gray-900 border border-gray-200 dark:border-gray-700 rounded-lg shadow-lg z-10 p-1">
                        <button
                          onClick={(e) => { e.stopPropagation(); handleRenameStart(chat.id, chat.title); }}
                          className="w-full text-left flex items-center gap-2 px-3 py-1.5 text-sm text-gray-700 dark:text-gray-300 hover:bg-gray-100 dark:hover:bg-gray-800 rounded-md"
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
              onClick={isGuest ? showLoginPrompt : () => openSettingsModal('general')}
              data-tooltip-text="Settings"
              data-tooltip-position={isActuallyOpen ? "top" : "right"}
              className={`flex items-center w-[85%] px-3 py-2 text-sm font-medium text-gray-700 bg-gray-100 rounded-lg hover:bg-gray-200 dark:bg-gray-800 dark:text-gray-300 dark:hover:bg-gray-700 transition-colors flex-shrink-0 mb-4 ${isGuest ? 'opacity-50 cursor-not-allowed' : ''}`}
              disabled={isGuest}
            >
              <Settings className="w-4 h-4 flex-shrink-0" />
              <span className={`ml-2 whitespace-nowrap overflow-hidden transition-all duration-200 ${isActuallyOpen ? 'w-auto opacity-100' : 'w-0 opacity-0'}`}>Settings</span>
            </button>
            <div className={`p-2 transition-all duration-200 ${isActuallyOpen ? 'opacity-100' : 'opacity-0'}`}>
                {currentUser ? (
                    <p className="text-sm text-gray-500 dark:text-gray-400 flex items-baseline whitespace-nowrap">
                        <span>Sign in as</span>
                        <button onClick={() => openSettingsModal('account')} className="flex items-center ml-1.5 text-gray-800 dark:text-gray-200 font-semibold min-w-0 hover:underline">
                            <span className="truncate">{currentUser.username}</span>
                            {currentUser.provider === 'google' && <GoogleIconSmall />}
                        </button>
                    </p>
                ) : (
                    <p className="text-sm text-gray-500 dark:text-gray-400">
                        Guest
                        <button onClick={() => setIsLoginModalOpen(true)} className="ml-1 text-blue-600 dark:text-blue-500 hover:underline font-semibold">Login now</button>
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
                <div className="fixed bottom-0 left-0 right-0 bg-white dark:bg-gray-900 rounded-t-2xl z-50 p-4 pb-6 shadow-lg animate-slide-up">
                    <div className="w-10 h-1 bg-gray-300 dark:bg-gray-600 rounded-full mx-auto mb-4"></div>
                    <div className="mb-4 px-2">
                        <p className="text-sm text-gray-500 dark:text-gray-400">Options for:</p>
                        <p className="font-semibold text-gray-800 dark:text-gray-200 truncate">{bottomSheetChat.title}</p>
                    </div>
                    <div className="space-y-2">
                        <button
                            onClick={() => handleMobileRenameStart(bottomSheetChat.id, bottomSheetChat.title)}
                            className="w-full text-left flex items-center gap-3 px-4 py-3 text-base text-gray-700 dark:text-gray-300 hover:bg-gray-100 dark:hover:bg-gray-800 rounded-lg transition-colors"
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