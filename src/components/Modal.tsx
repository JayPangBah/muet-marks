"use client";
import { useEffect } from "react";

export function Modal({ title, onClose, children, foot }: { title: string; onClose: () => void; children: React.ReactNode; foot?: React.ReactNode }) {
  useEffect(() => {
    const k = (e: KeyboardEvent) => { if (e.key === "Escape") onClose(); };
    document.addEventListener("keydown", k);
    return () => document.removeEventListener("keydown", k);
  }, [onClose]);
  return (
    <div className="scrim" onMouseDown={(e) => { if (e.target === e.currentTarget) onClose(); }}>
      <div className="modal" role="dialog" aria-modal="true" aria-label={title}>
        <h2>{title}</h2>
        {children}
        {foot ? <div className="foot">{foot}</div> : null}
      </div>
    </div>
  );
}

export function useToast() {
  return (msg: string) => {
    const el = document.createElement("div");
    el.className = "toast"; el.textContent = msg; document.body.append(el);
    setTimeout(() => el.remove(), 3800);
  };
}
