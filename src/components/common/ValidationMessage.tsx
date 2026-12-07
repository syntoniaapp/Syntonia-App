import React from 'react';
import { AlertCircle } from 'lucide-react';

interface FieldErrorProps {
  message?: string | null;
  className?: string;
}

/**
 * Silent-by-default inline validation error message.
 * Renders nothing until an error occurs, keeping forms calm and uncluttered.
 */
export const FieldError: React.FC<FieldErrorProps> = ({ message, className = '' }) => {
  if (!message) return null;

  return (
    <p
      role="alert"
      className={`mt-1.5 inline-flex items-start gap-1.5 text-[12px] font-medium leading-snug text-rose-600 ${className}`}
    >
      <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
      <span>{message}</span>
    </p>
  );
};
