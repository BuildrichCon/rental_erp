import React, { useState, useRef, useEffect } from 'react';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { Palette, Check, Sparkles, X } from 'lucide-react';

const PRESET_THEMES = [
  { id: 'slate', name: 'Slate', colorHex: '#0f172a' },
  { id: 'blue', name: 'Blue', colorHex: '#1d4ed8' },
  { id: 'indigo', name: 'Indigo', colorHex: '#4338ca' },
  { id: 'emerald', name: 'Emerald', colorHex: '#047857' },
  { id: 'teal', name: 'Teal', colorHex: '#0f766e' },
  { id: 'amber', name: 'Amber', colorHex: '#b45309' },
  { id: 'rose', name: 'Rose', colorHex: '#be123c' },
];

export const ThemeColorPickerPopover: React.FC = () => {
  const { user, updateCompanyTheme } = useAuth();
  const { toast } = useToast();
  const [isOpen, setIsOpen] = useState(false);
  const [updating, setUpdating] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);

  const currentTheme = user?.currentCompany?.themeColor || 'slate';
  const isCustomHex = currentTheme.startsWith('#');

  const [customColor, setCustomColor] = useState<string>(
    isCustomHex ? currentTheme : '#2563eb'
  );

  useEffect(() => {
    if (user?.currentCompany?.themeColor) {
      if (user.currentCompany.themeColor.startsWith('#')) {
        setCustomColor(user.currentCompany.themeColor);
      }
    }
  }, [user?.currentCompany?.themeColor]);

  // Click outside to close
  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(event.target as Node)) {
        setIsOpen(false);
      }
    };
    if (isOpen) {
      document.addEventListener('mousedown', handleClickOutside);
    }
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
    };
  }, [isOpen]);

  const handleApplyTheme = async (themeValue: string) => {
    setUpdating(true);
    try {
      await updateCompanyTheme(themeValue);
      toast.success(
        themeValue.startsWith('#')
          ? `Theme updated to custom color (${themeValue.toUpperCase()})`
          : `Theme updated to ${themeValue}`
      );
    } catch (err: any) {
      toast.error(err.message || 'Failed to update theme');
    } finally {
      setUpdating(false);
    }
  };

  return (
    <div className="relative inline-block" ref={containerRef}>
      {/* Theme Trigger Button */}
      <button
        type="button"
        onClick={() => setIsOpen((prev) => !prev)}
        className="inline-flex items-center space-x-1.5 px-2.5 py-1 text-xs font-medium text-slate-700 bg-slate-100 hover:bg-slate-200/80 rounded-md border border-slate-200 transition-colors cursor-pointer"
        title="Choose Theme & Color Picker"
      >
        <span
          className="w-2.5 h-2.5 rounded-full shrink-0 shadow-2xs"
          style={{ backgroundColor: 'var(--theme-accent, #0f172a)' }}
        />
        <Palette className="w-3.5 h-3.5 text-slate-600" />
        <span>Theme</span>
      </button>

      {/* Popover Dropdown */}
      {isOpen && (
        <div className="absolute right-0 mt-2 w-72 bg-white rounded-xl shadow-xl border border-slate-200 p-3.5 z-50 text-slate-900 animate-in fade-in zoom-in-95 duration-100">
          <div className="flex items-center justify-between pb-2 mb-2 border-b border-slate-100">
            <div className="flex items-center space-x-1.5">
              <Palette className="w-4 h-4 text-slate-700" />
              <span className="text-xs font-semibold text-slate-900">Brand theme color</span>
            </div>
            <button
              type="button"
              onClick={() => setIsOpen(false)}
              className="text-slate-400 hover:text-slate-600 p-1 rounded-md hover:bg-slate-100 transition-colors cursor-pointer"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>

          {/* Color Picker Control */}
          <div className="p-2.5 bg-slate-50 rounded-lg border border-slate-200/90 mb-3">
            <label className="block text-[11px] font-semibold text-slate-700 mb-1.5">
              Custom color picker
            </label>
            <div className="flex items-center space-x-2">
              <div className="relative shrink-0">
                <input
                  type="color"
                  value={customColor}
                  disabled={updating}
                  onChange={(e) => setCustomColor(e.target.value)}
                  className="w-9 h-9 rounded-lg cursor-pointer border border-slate-300 p-0.5 bg-white shadow-2xs block"
                  title="Click to pick any custom color"
                />
              </div>
              <div className="flex-1 min-w-0">
                <div className="flex items-center space-x-1">
                  <span className="text-[10px] text-slate-400 font-mono uppercase">HEX</span>
                  <input
                    type="text"
                    value={customColor.toUpperCase()}
                    maxLength={7}
                    onChange={(e) => {
                      const val = e.target.value;
                      setCustomColor(val.startsWith('#') ? val : `#${val}`);
                    }}
                    className="w-20 px-1.5 py-0.5 text-xs font-mono font-medium rounded border border-slate-200 bg-white text-slate-800"
                  />
                </div>
              </div>
              <button
                type="button"
                disabled={updating}
                onClick={() => handleApplyTheme(customColor)}
                className="px-2.5 py-1 text-xs font-medium rounded-md text-white transition-opacity cursor-pointer shadow-2xs hover:opacity-90 disabled:opacity-50 shrink-0"
                style={{ backgroundColor: customColor }}
              >
                Apply
              </button>
            </div>
          </div>

          {/* Preset Palettes */}
          <div>
            <div className="text-[11px] font-semibold text-slate-600 mb-1.5">Preset palettes</div>
            <div className="grid grid-cols-4 gap-1.5">
              {PRESET_THEMES.map((theme) => {
                const isSelected = currentTheme === theme.id;
                return (
                  <button
                    key={theme.id}
                    type="button"
                    disabled={updating}
                    onClick={() => handleApplyTheme(theme.id)}
                    className={`flex flex-col items-center justify-center p-1.5 rounded-lg border text-center transition-all cursor-pointer ${
                      isSelected
                        ? 'border-slate-900 ring-2 ring-slate-900/15 bg-slate-50'
                        : 'border-slate-200 hover:border-slate-300 hover:bg-slate-50/50 bg-white'
                    }`}
                  >
                    <span
                      className="w-5 h-5 rounded-full mb-1 flex items-center justify-center shadow-2xs"
                      style={{ backgroundColor: theme.colorHex }}
                    >
                      {isSelected && <Check className="w-3 h-3 text-white stroke-[3]" />}
                    </span>
                    <span className="text-[10px] font-medium text-slate-700 truncate w-full">
                      {theme.name}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
