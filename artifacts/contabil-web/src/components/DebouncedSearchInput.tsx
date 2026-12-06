import { useEffect, useRef, useState } from "react";
import { Input } from "@/components/ui/input";

interface DebouncedSearchInputProps {
  value: string;
  onValueChange: (value: string) => void;
  placeholder: string;
  ariaLabel: string;
  dataTestId: string;
  className?: string;
}

export function DebouncedSearchInput({
  value,
  onValueChange,
  placeholder,
  ariaLabel,
  dataTestId,
  className,
}: DebouncedSearchInputProps) {
  const [draft, setDraft] = useState(value);
  const previousValue = useRef(value);

  useEffect(() => {
    if (value !== previousValue.current) {
      previousValue.current = value;
      setDraft(value);
    }
  }, [value]);

  useEffect(() => {
    if (draft === value) return;
    const timer = setTimeout(() => onValueChange(draft), 180);
    return () => clearTimeout(timer);
  }, [draft, onValueChange, value]);

  return (
    <Input
      type="search"
      className={className}
      placeholder={placeholder}
      aria-label={ariaLabel}
      value={draft}
      onChange={(event) => setDraft(event.target.value)}
      data-testid={dataTestId}
    />
  );
}
