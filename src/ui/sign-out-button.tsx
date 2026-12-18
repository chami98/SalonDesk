"use client";

import { createAuthClient } from "better-auth/react";
import { LogOut } from "lucide-react";
import { useTranslations } from "next-intl";
import { Button } from "./button";

const client = createAuthClient();

export function SignOutButton() {
  const t = useTranslations("auth");
  return (
    <Button
      variant="outline"
      onClick={async () => {
        await client.signOut();
        window.location.assign("/sign-in");
      }}
    >
      <LogOut aria-hidden /> {t("signOut")}
    </Button>
  );
}
