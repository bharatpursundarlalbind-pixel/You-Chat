import { Search } from 'lucide-react';
import { useMemo, useState } from 'react';
import { EMOJI_CATEGORIES } from '../constants/emojis';

interface EmojiPickerProps {
  onSelect: (emoji: string) => void;
}

export function EmojiPicker({ onSelect }: EmojiPickerProps) {
  const [activeCategory, setActiveCategory] = useState(EMOJI_CATEGORIES[0].id);
  const [queryText, setQueryText] = useState('');

  const displayedEmojis = useMemo(() => {
    const q = queryText.trim().toLowerCase();
    if (!q) {
      return EMOJI_CATEGORIES.find((c) => c.id === activeCategory)?.emojis || [];
    }
    const matchingCategories = EMOJI_CATEGORIES.filter((c) =>
      c.label.toLowerCase().includes(q),
    );
    if (matchingCategories.length > 0) {
      return matchingCategories.flatMap((c) => c.emojis);
    }
    return EMOJI_CATEGORIES.flatMap((c) => c.emojis);
  }, [activeCategory, queryText]);

  return (
    <div className="w-80 sm:w-96 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0D1322] shadow-xl overflow-hidden">
      <div className="p-2.5 border-b border-slate-200 dark:border-slate-800">
        <div className="relative">
          <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={queryText}
            onChange={(e) => setQueryText(e.target.value)}
            placeholder="Filter category (Smileys, Food, Flags...)"
            className="w-full pl-8 pr-3 py-1.5 text-xs rounded-lg bg-slate-100 dark:bg-[#141C31] text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-500"
          />
        </div>
      </div>

      <div className="flex items-center gap-1 px-2 py-1.5 border-b border-slate-200 dark:border-slate-800 overflow-x-auto">
        {EMOJI_CATEGORIES.map((cat) => (
          <button
            key={cat.id}
            type="button"
            onClick={() => {
              setQueryText('');
              setActiveCategory(cat.id);
            }}
            className={`px-2.5 py-1 rounded-md text-xs font-medium whitespace-nowrap shrink-0 transition-colors ${
              activeCategory === cat.id && !queryText
                ? 'bg-blue-600 text-white'
                : 'text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800'
            }`}
          >
            {cat.label}
          </button>
        ))}
      </div>

      <div className="h-56 overflow-y-auto p-2.5 grid grid-cols-8 gap-1">
        {displayedEmojis.map((emoji, idx) => (
          <button
            key={`${emoji}-${idx}`}
            type="button"
            onClick={() => onSelect(emoji)}
            className="h-9 w-9 flex items-center justify-center text-lg rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
            aria-label={`Insert ${emoji}`}
          >
            {emoji}
          </button>
        ))}
      </div>
    </div>
  );
}
