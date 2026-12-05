"use client";

import { signOut } from "next-auth/react";

export function LogoutButton() {
  return (
    <button className="btn-line" type="button" onClick={() => signOut({ callbackUrl: "/admin/login" })} style={{ margin: 12 }}>
      Выйти
    </button>
  );
}
