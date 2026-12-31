import nodemailer from "nodemailer";
import type { PinPurpose } from "./store.js";

export type SendPin = (to: string, purpose: PinPurpose, code: string) => Promise<void>;

const SUBJECTS: Record<PinPurpose, string> = {
  register: "Mã xác thực đăng ký / Your sign-up code",
  forgot_password: "Mã đặt lại mật khẩu / Your password reset code",
  change_email_current: "Mã xác nhận đổi email / Confirm your email change",
  change_email_new: "Mã xác thực email mới / Verify your new email",
};

/** Returns null when SMTP is not configured; callers then refuse, except in dev mode. */
export function createPinMailer(): SendPin | null {
  const url = process.env.SMTP_URL?.trim();
  if (!url) return null;
  const from = process.env.MAIL_FROM?.trim();
  if (!from) throw new Error("MAIL_FROM must be set together with SMTP_URL");
  const transport = nodemailer.createTransport({ url, connectionTimeout: 10_000, socketTimeout: 15_000 });
  return async (to, purpose, code) => {
    await transport.sendMail({
      from,
      to,
      subject: `Erlang Shen: ${SUBJECTS[purpose]}`,
      text:
        `${code}\n\n` +
        "Mã có hiệu lực trong 10 phút. Nếu bạn không yêu cầu mã này, hãy bỏ qua email.\n" +
        "This code is valid for 10 minutes. If you did not request it, ignore this email.\n",
    });
  };
}
