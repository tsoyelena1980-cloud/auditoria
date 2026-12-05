"use client";

import { useEffect, useState } from "react";
import { Mark } from "./Mark";
import { EnrollButton } from "./EnrollButton";

const links = [
  ["Курсы", "/#courses"],
  ["Расписание", "/schedule"],
  ["Преподаватели", "/teachers"],
  ["Цены", "/prices"],
  ["Контакты", "/contacts"],
];

export function Header({ phone, phoneDisplay }: { phone: string; phoneDisplay: string }) {
  const [overlay, setOverlay] = useState(false);
  const [solid, setSolid] = useState(true);
  const [open, setOpen] = useState(false);

  useEffect(() => {
    const onScroll = () => {
      const home = window.location.pathname === "/";
      setOverlay(home);
      setSolid(!home || window.scrollY > 24);
    };
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener("popstate", onScroll);
    return () => {
      window.removeEventListener("scroll", onScroll);
      window.removeEventListener("popstate", onScroll);
    };
  }, []);

  return (
    <header className={`site-header${overlay ? " overlay" : ""}${solid ? " solid" : ""}`}>
      <a className="brand" href="/">
        <Mark />
        <span>Аудитория</span>
      </a>
      <button className="menu-toggle" type="button" aria-expanded={open} onClick={() => setOpen((value) => !value)}>
        Меню
      </button>
      <nav className={open ? "nav open" : "nav"} aria-label="Разделы">
        {links.map(([label, href]) => (
          <a key={href} href={href} onClick={() => setOpen(false)}>
            {label}
          </a>
        ))}
      </nav>
      <div className="header-tools">
        <a href={`tel:${phone}`}>{phoneDisplay}</a>
        <EnrollButton>Записаться</EnrollButton>
      </div>
    </header>
  );
}
