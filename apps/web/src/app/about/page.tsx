import Link from "next/link";
import { EditorialHeader } from "@/components/EditorialHeader";

const MILESTONES = [
  {
    phase: "PHASE 01",
    date: "2025 Q4",
    title: "Local Media Engine & FFmpeg Pipeline",
    desc: "FastAPI loopback engine (:18920) performing ffprobe stream analysis, scdet scene boundary detection, thumbnail extraction, and local MP4 concat rendering.",
  },
  {
    phase: "PHASE 02",
    date: "2026 Q1",
    title: "Microservices Control Plane",
    desc: "Distributed Hono microservices (API Gateway, Auth with PIN OTP & desktop_flow pairing, License HWID enforcement, Catalog & AI Gateway).",
  },
  {
    phase: "PHASE 03",
    date: "2026 Q2–Q3",
    title: "Tauri v2 AI Director Studio",
    desc: "Claude-style desktop workspace with split-view Scenes/Script/Voice/Timeline Studio Panel, local .esproj persistence, and native file dialogs.",
  },
  {
    phase: "PHASE 04",
    date: "2026 Q4 — NOW",
    title: "v0.1.0 Integrated Release",
    desc: "YouTube metadata ingest (yt-dlp), Gemini/OpenAI scripting, Vbee & Edge-TTS narration, VietQR checkout orders, and SSE export progress streaming.",
  },
];

export default function AboutPage() {
  return (
    <div className="min-h-screen bg-[#f2f2ee] pb-24 pt-28 text-black selection:bg-black selection:text-white">
      <div className="mx-auto max-w-6xl px-6">
        <EditorialHeader
          light
          eyebrow="ABOUT // LOCAL-FIRST MANIFESTO"
          title="Kiến trúc dựng phim ưu tiên máy trạm"
          description="Mọi thước phim đều đã chứa đựng câu chuyện của nó. Erlang Shen tách cảnh, viết kịch bản và lồng tiếng mà không buộc bạn tải hàng chục gigabyte video gốc lên đám mây."
          meta="RELEASE v0.1.0"
        />

        <div className="mt-14 grid gap-6 md:grid-cols-3">
          {[
            {
              title: "Không upload video gốc",
              body: "Tệp nguồn MP4/MOV/MKV ở lại trên NVMe của bạn. Chỉ có metadata cảnh và văn bản kịch bản mới gửi qua AI Gateway khi bạn yêu cầu.",
            },
            {
              title: "Định dạng dự án mở (.esproj)",
              body: "Mỗi dự án là một file JSON chuẩn hóa có mã băm SHA-256 checksum — dễ sao lưu, kiểm tra version bằng Git và chia sẻ giữa các máy trạm.",
            },
            {
              title: "Một phiên bản, minh bạch số liệu",
              body: "Toàn bộ web, API gateway, desktop shell và local engine đồng nhất theo phiên bản v0.1.0 với test tự động Vitest và Pytest.",
            },
          ].map((item) => (
            <div key={item.title} className="border border-black/20 bg-white/60 p-7">
              <h2 className="font-eurostile text-base font-bold uppercase tracking-[0.06em]">{item.title}</h2>
              <p className="mt-3 text-sm leading-relaxed text-black/70">{item.body}</p>
            </div>
          ))}
        </div>

        {/* Comparison vs Cloud Editors */}
        <section className="mt-16">
          <h2 className="mb-5 font-eurostile-extended text-xl font-bold uppercase tracking-[0.06em]">
            Local-First vs Cloud Editor truyền thống
          </h2>
          <div className="overflow-x-auto border border-black/25">
            <table className="w-full min-w-[600px] border-collapse text-left text-xs">
              <thead>
                <tr className="border-b border-black/25 bg-black text-white font-eurostile uppercase tracking-[0.14em]">
                  <th className="p-4">Tiêu chí</th>
                  <th className="p-4">Erlang Shen (Local-First)</th>
                  <th className="p-4">Trình dựng Cloud</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-black/15 bg-white/50">
                <tr>
                  <td className="p-4 font-semibold">Truyền dữ liệu footage 4K</td>
                  <td className="p-4 font-mono-tech">0 MB upload (đọc trực tiếp từ ổ cứng)</td>
                  <td className="p-4 text-black/60">Phụ thuộc băng thông upload</td>
                </tr>
                <tr>
                  <td className="p-4 font-semibold">Quyền riêng tư nội dung</td>
                  <td className="p-4 font-mono-tech">Video nguồn luôn ở trên máy người dùng</td>
                  <td className="p-4 text-black/60">Lưu tạm hoặc dài hạn trên máy chủ bên thứ ba</td>
                </tr>
                <tr>
                  <td className="p-4 font-semibold">Tăng tốc phần cứng</td>
                  <td className="p-4 font-mono-tech">Tự dò NVENC / VideoToolbox / QSV / VA-API</td>
                  <td className="p-4 text-black/60">Xếp hàng render chia sẻ GPU</td>
                </tr>
                <tr>
                  <td className="p-4 font-semibold">Kiểm thử &amp; tự host</td>
                  <td className="p-4 font-mono-tech">Chạy full stack qua Docker Compose / CLI</td>
                  <td className="p-4 text-black/60">Khóa chặt vào hạ tầng nhà cung cấp</td>
                </tr>
              </tbody>
            </table>
          </div>
        </section>

        {/* Timeline */}
        <section className="mt-16">
          <h2 className="mb-6 font-eurostile-extended text-xl font-bold uppercase tracking-[0.06em]">
            Lộ trình kiến trúc
          </h2>
          <div className="grid gap-5 md:grid-cols-2">
            {MILESTONES.map((m) => (
              <div key={m.phase} className="border border-black/20 bg-white/60 p-6">
                <div className="flex items-center justify-between font-mono-tech text-[11px] text-black/55">
                  <span>{m.phase}</span>
                  <span>{m.date}</span>
                </div>
                <h3 className="mt-2 font-eurostile text-base font-bold uppercase">{m.title}</h3>
                <p className="mt-2 text-sm leading-relaxed text-black/70">{m.desc}</p>
              </div>
            ))}
          </div>
        </section>

        <div className="mt-14 flex flex-wrap gap-4">
          <Link
            href="/download"
            className="border border-black bg-black px-6 py-3 font-eurostile text-xs font-bold uppercase tracking-[0.2em] text-white"
          >
            Tải Desktop Studio
          </Link>
          <Link
            href="/developers"
            className="border border-black px-6 py-3 font-eurostile text-xs font-bold uppercase tracking-[0.2em] text-black hover:bg-black hover:text-white"
          >
            Kiến trúc kỹ thuật
          </Link>
        </div>
      </div>
    </div>
  );
}
