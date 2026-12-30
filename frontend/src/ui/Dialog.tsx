'use client';
import { X } from 'lucide-react';
import { useEffect, useRef } from 'react';

export function Dialog({ title, onClose, children, bare = false }: { title: string; onClose: () => void; children: React.ReactNode; bare?: boolean }) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => { const d = ref.current!; if (!d.open) d.showModal(); return () => d.close(); }, []);
  return (
    <dialog ref={ref} className={bare ? 'film' : 'sheet'} aria-label={title} onCancel={(e) => { e.preventDefault(); onClose(); }}
      onClick={(e) => { if (e.target === ref.current && !bare) onClose(); }}>
      {!bare && <header><h2>{title}</h2><button type="button" className="icon" onClick={onClose} aria-label="Close"><X size={20} /></button></header>}
      {children}
    </dialog>
  );
}
