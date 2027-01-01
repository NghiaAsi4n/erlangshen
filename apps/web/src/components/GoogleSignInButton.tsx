"use client";

import { useEffect, useRef, useState } from "react";
import { api } from "@/lib/api";
import { useLang } from "@/lib/i18n";

interface GoogleIdApi {
  initialize(options: { client_id: string; callback: (response: { credential: string }) => void }): void;
  renderButton(parent: HTMLElement, options: Record<string, string | number>): void;
}

let loading: Promise<GoogleIdApi> | null = null;

/** Google requires its script to be loaded from its own address. */
function loadGoogle(): Promise<GoogleIdApi> {
  loading ??= new Promise<GoogleIdApi>((resolve, reject) => {
    const script = document.createElement("script");
    script.src = "https://accounts.google.com/gsi/client";
    script.async = true;
    script.onload = () => resolve((window as unknown as { google: { accounts: { id: GoogleIdApi } } }).google.accounts.id);
    script.onerror = () => {
      loading = null;
      script.remove();
      reject(new Error("Google script blocked"));
    };
    document.head.append(script);
  });
  return loading;
}

export function GoogleSignInButton({ onCredential }: { onCredential: (credential: string) => void }) {
  const { lang, t } = useLang();
  const container = useRef<HTMLDivElement>(null);
  const callback = useRef(onCredential);
  callback.current = onCredential;
  const [problem, setProblem] = useState<"unconfigured" | "unreachable" | null>(null);

  useEffect(() => {
    let active = true;
    (async () => {
      const { google_client_id } = await api.getAuthConfig();
      if (!active) return;
      if (!google_client_id) return setProblem("unconfigured");
      const google = await loadGoogle();
      if (!active || !container.current) return;
      google.initialize({ client_id: google_client_id, callback: (res) => callback.current(res.credential) });
      container.current.replaceChildren();
      google.renderButton(container.current, {
        theme: "outline",
        size: "large",
        shape: "rectangular",
        text: "signin_with",
        locale: lang,
        width: Math.min(400, container.current.clientWidth),
      });
      setProblem(null);
    })().catch(() => active && setProblem("unreachable"));
    return () => {
      active = false;
    };
  }, [lang]);

  return (
    <>
      <div ref={container} className={problem ? "hidden" : "flex min-h-11 justify-center"} />
      {problem && (
        <p role="alert" className="border border-white/25 bg-white/[0.03] p-3 text-xs text-white/75">
          {problem === "unconfigured"
            ? t(
                "Đăng nhập Google chưa được cấu hình trên máy chủ (GOOGLE_CLIENT_ID).",
                "Google sign-in is not configured on this server (GOOGLE_CLIENT_ID).",
              )
            : t(
                "Không tải được đăng nhập Google. Kiểm tra kết nối mạng hoặc trình chặn quảng cáo rồi tải lại trang.",
                "Google sign-in could not be loaded. Check your connection or ad blocker, then reload the page.",
              )}
        </p>
      )}
    </>
  );
}
