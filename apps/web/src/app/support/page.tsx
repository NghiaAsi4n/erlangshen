import Link from "next/link";

const FAQS = [
  {
    q: "Erlang Shen có upload video gốc của tôi lên cloud không?",
    a: "Không. Toàn bộ quá trình đọc video, tách cảnh và xuất MP4 chạy local-first trên máy của bạn qua Erlang Shen Local Engine & FFmpeg.",
  },
  {
    q: "Cơ chế ghép nối Desktop App hoạt động thế nào?",
    a: "Desktop App tạo một phiên desktop_flow kèm mã HWID phần cứng, mở trình duyệt tới /desktop-auth để bạn xác nhận, sau đó nhận JWT và đồng bộ gói license tự động.",
  },
  {
    q: "Tôi có thể dùng giọng đọc Vbee hoặc chạy offline không?",
    a: "Có. AI Gateway hỗ trợ Vbee TTS, Edge-TTS và chế độ mock/offline để thử nghiệm quy trình dựng phim trước khi gắn API key sản xuất.",
  },
];

export default function SupportPage() {
  return (
    <div className="mx-auto max-w-4xl px-6 py-20">
      <p className="font-mono-tech text-xs uppercase tracking-[0.25em] text-amber-300">Support &amp; FAQ</p>
      <h1 className="mt-2 font-display-cinema text-4xl font-bold text-white">Trung tâm hỗ trợ Erlang Shen</h1>

      <div className="mt-10 space-y-4">
        {FAQS.map((item) => (
          <div key={item.q} className="rounded-2xl border border-white/10 bg-[#101015] p-6">
            <h2 className="text-base font-semibold text-white">{item.q}</h2>
            <p className="mt-2 text-sm leading-relaxed text-zinc-400">{item.a}</p>
          </div>
        ))}
      </div>

      <div className="mt-10 rounded-2xl border border-amber-300/30 bg-amber-400/10 p-6 text-sm text-amber-100">
        Cần hỗ trợ thêm? Liên hệ <span className="font-mono-tech">support@erlangshen.app</span> hoặc mở{" "}
        <Link href="/portal" className="underline">
          Studio Portal
        </Link>
        .
      </div>
    </div>
  );
}
