import {useEffect, useMemo, useRef, useState} from 'react';
import {Check, ChevronDown, Search} from 'lucide-react';
import {LANGUAGES, type LanguageOption} from '../data/languages';

interface LanguageSelectorProps {
  selectedLanguage: LanguageOption;
  onSelect: (lang: LanguageOption) => void;
}

export function LanguageSelector({selectedLanguage, onSelect}: LanguageSelectorProps) {
  const [isOpen, setIsOpen] = useState(false);
  const [query, setQuery] = useState('');
  const containerRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    function handleOutsideClick(e: MouseEvent) {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setIsOpen(false);
      }
    }
    function handleEscape(e: KeyboardEvent) {
      if (e.key === 'Escape') {
        setIsOpen(false);
      }
    }
    document.addEventListener('mousedown', handleOutsideClick);
    document.addEventListener('keydown', handleEscape);
    return () => {
      document.removeEventListener('mousedown', handleOutsideClick);
      document.removeEventListener('keydown', handleEscape);
    };
  }, []);

  useEffect(() => {
    if (isOpen) {
      setTimeout(() => inputRef.current?.focus(), 10);
    } else {
      setQuery('');
    }
  }, [isOpen]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return LANGUAGES;
    return LANGUAGES.filter(
      (lang) =>
        lang.name.toLowerCase().includes(q) ||
        lang.nativeName.toLowerCase().includes(q) ||
        lang.region.toLowerCase().includes(q),
    );
  }, [query]);

  const trimmedQuery = query.trim();
  const hasExactMatch = LANGUAGES.some(
    (l) => l.name.toLowerCase() === trimmedQuery.toLowerCase(),
  );

  function handleSelectLanguage(lang: LanguageOption) {
    onSelect(lang);
    setIsOpen(false);
  }

  return (
    <div ref={containerRef} className="relative">
      <button
        type="button"
        onClick={() => setIsOpen((prev) => !prev)}
        aria-haspopup="listbox"
        aria-expanded={isOpen}
        className="flex items-center justify-between gap-3 min-w-[210px] sm:min-w-[240px] h-10 px-3.5 bg-white border border-slate-300 rounded-lg text-sm font-medium text-slate-900 hover:border-slate-400 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 focus-visible:ring-offset-1 transition-colors whitespace-nowrap shrink-0"
      >
        <span className="truncate">
          {selectedLanguage.name}
          {selectedLanguage.nativeName !== selectedLanguage.name && (
            <span className="text-slate-500 font-normal ml-1.5">
              {selectedLanguage.nativeName}
            </span>
          )}
        </span>
        <ChevronDown
          className={`w-4 h-4 text-slate-500 shrink-0 transition-transform duration-150 ${
            isOpen ? 'rotate-180' : ''
          }`}
        />
      </button>

      {isOpen && (
        <div
          role="listbox"
          aria-label="Target languages"
          className="absolute left-0 mt-2 w-72 sm:w-80 bg-white border border-slate-200 rounded-xl shadow-lg z-30 overflow-hidden"
        >
          <div className="p-2.5 border-b border-slate-100">
            <div className="relative">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                ref={inputRef}
                type="text"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Search or enter any language..."
                className="w-full h-9 pl-9 pr-3 text-sm bg-slate-50 border border-slate-200 rounded-lg text-slate-900 placeholder:text-slate-400 focus:outline-none focus:bg-white focus:border-blue-600 transition-colors"
              />
            </div>
          </div>

          <div className="max-h-64 overflow-y-auto py-1">
            {filtered.map((lang) => {
              const active = lang.code === selectedLanguage.code;
              return (
                <button
                  key={lang.code}
                  type="button"
                  role="option"
                  aria-selected={active}
                  onClick={() => handleSelectLanguage(lang)}
                  className={`w-full flex items-center justify-between gap-3 px-3.5 py-2.5 text-left text-sm transition-colors ${
                    active
                      ? 'bg-blue-50 text-blue-800 font-medium'
                      : 'text-slate-700 hover:bg-slate-50 hover:text-slate-900'
                  }`}
                >
                  <div className="min-w-0">
                    <span className="text-slate-900 font-medium">{lang.name}</span>
                    <span className="text-slate-500 ml-2 text-xs">{lang.nativeName}</span>
                  </div>
                  {active && <Check className="w-4 h-4 text-blue-700 shrink-0" />}
                </button>
              );
            })}

            {trimmedQuery && !hasExactMatch && (
              <button
                type="button"
                onClick={() =>
                  handleSelectLanguage({
                    code: `custom-${trimmedQuery.toLowerCase()}`,
                    name: trimmedQuery,
                    nativeName: trimmedQuery,
                    region: 'Custom',
                  })
                }
                className="w-full flex items-center justify-between px-3.5 py-2.5 text-left text-sm text-blue-700 hover:bg-blue-50 border-t border-slate-100 font-medium"
              >
                <span className="truncate">Use &ldquo;{trimmedQuery}&rdquo;</span>
              </button>
            )}

            {filtered.length === 0 && !trimmedQuery && (
              <div className="px-4 py-6 text-center text-xs text-slate-500">
                No matching languages found.
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
