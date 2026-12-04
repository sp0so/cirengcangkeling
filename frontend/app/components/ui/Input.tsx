'use client';

import React, { useId } from 'react';
import { IconChevronDown } from '../Icons';

export interface FormFieldProps {
  label: string;
  htmlFor?: string;
  required?: boolean;
  hint?: string;
  error?: string;
  className?: string;
  children: React.ReactNode;
}

export function FormField({
  label,
  htmlFor,
  required,
  hint,
  error,
  className = '',
  children,
}: FormFieldProps) {
  return (
    <div className={`space-y-1.5 ${className}`}>
      <label
        htmlFor={htmlFor}
        className="block text-xs font-semibold tracking-[0.2px] text-[#231821]"
      >
        {label}
        {required && (
          <span className="text-[#BA1A1A] ml-0.5" aria-hidden="true">
            *
          </span>
        )}
      </label>
      {children}
      {error ? (
        <p role="alert" className="text-xs font-medium text-[#BA1A1A]">
          {error}
        </p>
      ) : hint ? (
        <p className="text-xs text-[#50434D]">{hint}</p>
      ) : null}
    </div>
  );
}

const CONTROL_BASE =
  'w-full min-h-[44px] rounded-[14px] bg-[#FEFEFE] border text-sm text-[#231821] placeholder:text-[#82737E] transition-[border-color,box-shadow] duration-150 ease-out focus:outline-none disabled:bg-[#F6ECF5] disabled:text-[#82737E] disabled:cursor-not-allowed';

function getBorderStateClass(hasError: boolean): string {
  return hasError
    ? 'border-[#BA1A1A] focus:border-[#BA1A1A] focus:ring-2 focus:ring-[#BA1A1A]/20'
    : 'border-[#DFC8DD] hover:border-[#A04D9B] focus:border-[#7D3578] focus:ring-2 focus:ring-[#A04D9B]/20';
}

export interface InputProps extends React.InputHTMLAttributes<HTMLInputElement> {
  label?: string;
  error?: string;
  hint?: string;
  leftIcon?: React.ReactNode;
  rightAdornment?: React.ReactNode;
  containerClassName?: string;
}

export const Input = React.forwardRef<HTMLInputElement, InputProps>(function Input(
  {
    label,
    error,
    hint,
    leftIcon,
    rightAdornment,
    id,
    required,
    className = '',
    containerClassName = '',
    ...props
  },
  ref
) {
  const autoId = useId();
  const inputId = id || autoId;
  const feedbackId = `${inputId}-feedback`;

  const control = (
    <div className="relative flex items-center">
      {leftIcon && (
        <span className="pointer-events-none absolute left-3.5 text-[#82737E] inline-flex items-center">
          {leftIcon}
        </span>
      )}
      <input
        ref={ref}
        id={inputId}
        required={required}
        aria-invalid={Boolean(error) || undefined}
        aria-describedby={error || hint ? feedbackId : undefined}
        className={`${CONTROL_BASE} ${getBorderStateClass(Boolean(error))} ${
          leftIcon ? 'pl-10' : 'pl-3.5'
        } ${rightAdornment ? 'pr-11' : 'pr-3.5'} ${className}`}
        {...props}
      />
      {rightAdornment && (
        <span className="absolute right-2.5 inline-flex items-center">{rightAdornment}</span>
      )}
    </div>
  );

  if (!label) {
    return (
      <div className={containerClassName}>
        {control}
        {error && (
          <p id={feedbackId} role="alert" className="mt-1 text-xs font-medium text-[#BA1A1A]">
            {error}
          </p>
        )}
      </div>
    );
  }

  return (
    <FormField
      label={label}
      htmlFor={inputId}
      required={required}
      hint={hint}
      error={error}
      className={containerClassName}
    >
      {control}
    </FormField>
  );
});

export interface TextareaProps extends React.TextareaHTMLAttributes<HTMLTextAreaElement> {
  label?: string;
  error?: string;
  hint?: string;
  containerClassName?: string;
}

export const Textarea = React.forwardRef<HTMLTextAreaElement, TextareaProps>(function Textarea(
  { label, error, hint, id, required, className = '', containerClassName = '', rows = 3, ...props },
  ref
) {
  const autoId = useId();
  const textareaId = id || autoId;

  const control = (
    <textarea
      ref={ref}
      id={textareaId}
      rows={rows}
      required={required}
      aria-invalid={Boolean(error) || undefined}
      className={`${CONTROL_BASE} ${getBorderStateClass(Boolean(error))} p-3.5 min-h-[88px] ${className}`}
      {...props}
    />
  );

  if (!label) return <div className={containerClassName}>{control}</div>;

  return (
    <FormField
      label={label}
      htmlFor={textareaId}
      required={required}
      hint={hint}
      error={error}
      className={containerClassName}
    >
      {control}
    </FormField>
  );
});

export interface SelectOption {
  value: string;
  label: string;
  disabled?: boolean;
}

export interface SelectProps extends React.SelectHTMLAttributes<HTMLSelectElement> {
  label?: string;
  error?: string;
  hint?: string;
  options: SelectOption[];
  placeholder?: string;
  containerClassName?: string;
}

export const Select = React.forwardRef<HTMLSelectElement, SelectProps>(function Select(
  {
    label,
    error,
    hint,
    options,
    placeholder,
    id,
    required,
    className = '',
    containerClassName = '',
    ...props
  },
  ref
) {
  const autoId = useId();
  const selectId = id || autoId;

  const control = (
    <div className="relative">
      <select
        ref={ref}
        id={selectId}
        required={required}
        aria-invalid={Boolean(error) || undefined}
        className={`${CONTROL_BASE} ${getBorderStateClass(Boolean(error))} appearance-none pl-3.5 pr-10 cursor-pointer ${className}`}
        {...props}
      >
        {placeholder && (
          <option value="" disabled>
            {placeholder}
          </option>
        )}
        {options.map((opt) => (
          <option key={opt.value} value={opt.value} disabled={opt.disabled}>
            {opt.label}
          </option>
        ))}
      </select>
      <span className="pointer-events-none absolute right-3.5 top-1/2 -translate-y-1/2 text-[#50434D]">
        <IconChevronDown size={16} aria-hidden="true" />
      </span>
    </div>
  );

  if (!label) return <div className={containerClassName}>{control}</div>;

  return (
    <FormField
      label={label}
      htmlFor={selectId}
      required={required}
      hint={hint}
      error={error}
      className={containerClassName}
    >
      {control}
    </FormField>
  );
});
