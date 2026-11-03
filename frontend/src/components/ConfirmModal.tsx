import React, { useState } from 'react';
import { AlertTriangle, Info, HelpCircle, X } from 'lucide-react';

export interface ConfirmModalProps {
  isOpen: boolean;
  title: string;
  message: string;
  confirmLabel?: string;
  cancelLabel?: string;
  variant?: 'danger' | 'primary' | 'warning';
  showInput?: boolean;
  inputPlaceholder?: string;
  inputRequired?: boolean;
  onConfirm: (inputValue?: string) => void;
  onCancel: () => void;
}

export const ConfirmModal: React.FC<ConfirmModalProps> = ({
  isOpen,
  title,
  message,
  confirmLabel = 'Confirm',
  cancelLabel = 'Cancel',
  variant = 'primary',
  showInput = false,
  inputPlaceholder = 'Enter reason...',
  inputRequired = false,
  onConfirm,
  onCancel,
}) => {
  const [inputValue, setInputValue] = useState('');
  const [inputError, setInputError] = useState('');

  if (!isOpen) return null;

  const handleConfirm = () => {
    if (showInput && inputRequired && !inputValue.trim()) {
      setInputError('This field is required.');
      return;
    }
    onConfirm(inputValue);
  };

  const getIcon = () => {
    switch (variant) {
      case 'danger':
        return <AlertTriangle className="w-5 h-5 text-rose-600" />;
      case 'warning':
        return <AlertTriangle className="w-5 h-5 text-amber-600" />;
      default:
        return <Info className="w-5 h-5 text-blue-600" />;
    }
  };

  const getConfirmBtnClass = () => {
    switch (variant) {
      case 'danger':
        return 'crm-btn-primary bg-rose-600 hover:bg-rose-700 shadow-rose-600/30';
      case 'warning':
        return 'crm-btn-primary bg-amber-600 hover:bg-amber-700 shadow-amber-600/30';
      default:
        return 'crm-btn-primary';
    }
  };

  return (
    <div className="crm-modal__root">
      <div className="crm-modal__backdrop" onClick={onCancel} />
      <div className="crm-modal__panel crm-modal__panel--sm">
        <header className="crm-modal__head">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-lg bg-slate-100 flex items-center justify-center shrink-0">
              {getIcon()}
            </div>
            <h3 className="crm-modal__title text-sm">{title}</h3>
          </div>
          <button
            type="button"
            className="crm-modal__icon"
            onClick={onCancel}
            aria-label="Close"
          >
            <X className="w-4 h-4" />
          </button>
        </header>

        <div className="crm-modal__body space-y-3 text-xs text-slate-600">
          <p className="leading-relaxed">{message}</p>

          {showInput && (
            <div>
              <input
                type="text"
                value={inputValue}
                onChange={(e) => {
                  setInputValue(e.target.value);
                  if (inputError) setInputError('');
                }}
                placeholder={inputPlaceholder}
                className={`crm-control text-xs ${inputError ? 'crm-control-error' : ''}`}
                autoFocus
              />
              {inputError && <div className="crm-err text-[11px] mt-1">{inputError}</div>}
            </div>
          )}
        </div>

        <footer className="crm-modal__foot">
          <button
            type="button"
            onClick={onCancel}
            className="crm-modal__cancel"
          >
            {cancelLabel}
          </button>
          <button
            type="button"
            onClick={handleConfirm}
            className={getConfirmBtnClass()}
          >
            {confirmLabel}
          </button>
        </footer>
      </div>
    </div>
  );
};

