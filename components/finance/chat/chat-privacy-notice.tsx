import { MonitorCheck, Send } from "lucide-react";
import { useTranslations } from "next-intl";

import type { ChatPrivacyNoticeProps } from "@/lib/interfaces/components/chat";

export function ChatPrivacyNotice({ local }: ChatPrivacyNoticeProps) {
  const t = useTranslations("chat");
  const Icon = local ? MonitorCheck : Send;
  return (
    <p className="flex items-start gap-1.5 text-xs text-content-muted">
      <Icon className="mt-0.5 size-3.5 shrink-0" aria-hidden="true" />
      {t(local ? "privacyLocal" : "privacy")}
    </p>
  );
}
