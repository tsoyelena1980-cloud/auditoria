"use client";

import { usePathname } from "next/navigation";

const items = [
  ["/admin", "Сводка", false],
  ["/admin/courses", "Направления", false],
  ["/admin/cohorts", "Потоки", false],
  ["/admin/teachers", "Преподаватели", false],
  ["/admin/enrollments", "Записи", false],
  ["/admin/students", "Слушатели", false],
  ["/admin/waitlist", "Лист ожидания", false],
  ["/admin/notifications", "Уведомления", false],
  ["/admin/audit", "Журнал", false],
  ["/admin/settings", "Настройки", true],
] as const;

export function AdminNav({ role }: { role: "admin" | "manager" }) {
  const path = usePathname();
  return (
    <nav className="admin-nav" aria-label="Журнал">
      {items.filter((item) => !item[2] || role === "admin").map(([href, label]) => {
        const current = href === "/admin" ? path === href : path.startsWith(href);
        return (
          <a key={href} href={href} aria-current={current ? "page" : undefined}>
            {label}
          </a>
        );
      })}
    </nav>
  );
}
