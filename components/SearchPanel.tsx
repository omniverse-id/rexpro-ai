import React, { useMemo } from 'react';
import { Search, X } from 'lucide-react';
import { useAppStore } from '../store';

export const SearchPanel: React.FC = () => {
    const {
        searchQuery,
        setSearchQuery,
        chatHistory,
        selectChat,
        toggleSearchVisibility
    } = useAppStore();

    const filteredChats = useMemo(() => {
        if (!searchQuery.trim()) {
            return [];
        }
        const lowerCaseQuery = searchQuery.toLowerCase();
        return chatHistory.filter(chat =>
            chat.title.toLowerCase().includes(lowerCaseQuery) ||
            chat.messages.some(msg => msg.content.toLowerCase().includes(lowerCaseQuery))
        );
    }, [searchQuery, chatHistory]);
    
    const handleResultClick = (chatId: string) => {
        selectChat(chatId);
        toggleSearchVisibility();
    };

    return (
        <div className="h-full flex flex-col items-center">
            <div className="max-w-4xl w-full h-full flex flex-col p-6">
                <h1 className="text-2xl font-semibold text-text-primary mb-6">Search</h1>

                <div className="relative mb-6">
                    <Search className="absolute left-4 top-1/2 -translate-y-1/2 h-5 w-5 text-text-secondary" />
                    <input
                        type="text"
                        placeholder="Search"
                        value={searchQuery}
                        onChange={(e) => setSearchQuery(e.target.value)}
                        className="w-full pl-12 pr-10 py-3 text-base border border-border rounded-lg bg-transparent text-text-primary focus:outline-none focus:ring-2 focus:ring-accent"
                    />
                    {searchQuery && (
                        <button
                            onClick={() => setSearchQuery('')}
                            className="absolute right-4 top-1/2 -translate-y-1/2 text-text-secondary hover:text-text-primary"
                        >
                            <X className="h-5 w-5" />
                        </button>
                    )}
                </div>
                
                <p className="text-sm text-text-secondary mb-4 px-2">
                    {searchQuery.trim() ? `${filteredChats.length} results for "${searchQuery}"` : 'Search for keywords in your chat history.'}
                </p>

                <div className="flex-1 overflow-y-auto -mx-2 hover-scrollbar">
                    {filteredChats.map(chat => (
                        <button
                            key={chat.id}
                            onClick={() => handleResultClick(chat.id)}
                            className="w-full text-left px-4 py-3 border-b border-border hover:bg-interactive-hover last:border-b-0 flex justify-between items-start"
                        >
                            <div className="flex-1 min-w-0">
                                <p className="text-base font-medium text-text-primary truncate">{chat.title}</p>
                                <p className="text-sm text-text-secondary truncate mt-1">
                                    {chat.messages[0]?.content || 'No messages yet...'}
                                </p>
                            </div>
                            <span className="text-xs text-text-secondary flex-shrink-0 ml-4 mt-1">
                                 {new Date(chat.lastModified).toLocaleDateString('en-US', { month: 'short', day: 'numeric' })}
                            </span>
                        </button>
                    ))}
                </div>
            </div>
        </div>
    );
};
