# Kế hoạch DevOps cho Erlang Shen

Mục tiêu: một demo nhỏ, chạy thật, để đưa vào CV xin việc DevOps. Không phải sản phẩm thương mại.

File này nói **làm gì, theo thứ tự nào và dừng ở đâu**. Mục chưa đánh dấu `[x]` là chưa có trong repo.
Khi làm xong một mục, đánh dấu nó trong cùng thay đổi.

## Làm đến đâu là đủ?

| Mốc | Gồm | Ý nghĩa |
| :--- | :--- | :--- |
| **Mốc 1: Nộp CV được** | Bước 1 đến 4 | Có link chạy thật, tự triển khai, có giám sát, có tài liệu xử lý sự cố |
| **Mốc 2: Đủ, dừng lại** | Thêm bước 5 và 6 | Chạy được trên Kubernetes và dựng lại hạ tầng bằng mã |

Đạt mốc 1 thì **bắt đầu nộp CV ngay** và làm mốc 2 song song. Sau mốc 2 thì dừng thêm công nghệ: thời gian
còn lại nên dành cho Linux, mạng và luyện giải thích những gì đã làm.

Một bước chỉ tính là xong khi đạt đủ ba điều:

1. Người khác làm lại được từ README.
2. CI hoặc một lệnh kiểm tra chứng minh nó hoạt động.
3. Bạn tự giải thích được vì sao chọn cách đó và nó hỏng thì xử lý thế nào.

## Hiện trạng (31/12/2026)

- [x] 5 service backend chạy bằng Docker Compose, image nhiều giai đoạn, không chạy bằng root
- [x] CI kiểm tra mọi nhánh được push: test, build, chạy cả stack, quét lỗ hổng
- [x] Service từ chối khởi động khi thiếu secret; cổng nội bộ không mở ra ngoài
- [x] Quy trình nhánh, worktree và merge trong `AGENTS.md`
- [ ] Lưu dữ liệu: PostgreSQL và Redis có chạy trong Compose nhưng **chưa service nào dùng**. Dữ liệu nằm
      trong RAM, khởi động lại là mất
- [ ] Gửi email: chưa có, nên đăng ký tài khoản chưa dùng được ở chế độ production
- [ ] Triển khai (CD), HTTPS, giám sát, sao lưu, Kubernetes, Terraform

## Mốc 1: Nộp CV được

### Bước 1: Dữ liệu thật

Phải làm trước, vì triển khai, sao lưu và rollback đều vô nghĩa khi dữ liệu mất sau mỗi lần khởi động lại.

- [ ] `auth-service`, `license-service`, `catalog-service` lưu vào PostgreSQL, mỗi service một schema
- [ ] Mỗi service một tài khoản database, chỉ có quyền trên schema của mình
- [ ] Migration có phiên bản, chạy tự động trước khi service nhận request
- [ ] Gửi email qua SMTP; Compose dùng Mailpit (hộp thư giả) để thử ở máy
- [ ] Bỏ Redis khỏi Compose, vì chưa có gì cần tới nó. Thêm lại ở bước 5 nếu chạy nhiều bản gateway
- [ ] Sửa sơ đồ trong README cho khớp thực tế

**Xong khi:** CI đăng ký một tài khoản, tạo lại toàn bộ container, rồi vẫn đăng nhập được.

### Bước 2: Triển khai tự động (CD)

- [ ] Dockerfile cho `apps/web`; healthcheck cho mọi service trong Compose
- [ ] Merge vào `main` và CI đạt thì đẩy image lên GitHub Container Registry, gắn thẻ bằng mã commit
- [ ] Một máy chủ Linux nhỏ chạy Compose, cấu hình bằng script nằm trong repo
- [ ] Caddy đứng trước, tự cấp HTTPS cho domain
- [ ] GitHub Actions triển khai đúng image đã qua CI, sau đó kiểm tra sức khỏe; hỏng thì quay về bản trước
- [ ] Email thật qua một nhà cung cấp có gói miễn phí, xác thực domain bằng SPF, DKIM và DMARC

**Xong khi:** sửa một dòng, merge, và thay đổi tự xuất hiện trên domain; cố ý đưa lên bản hỏng thì hệ thống
tự quay về bản cũ.

### Bước 3: Giám sát

- [ ] Log dạng JSON, có mã request đi xuyên qua các service, không chứa PIN hay token
- [ ] `/metrics` cho từng service, chỉ truy cập được trong mạng nội bộ
- [ ] Prometheus và một dashboard Grafana: số request, tỉ lệ lỗi, độ trễ, CPU, RAM, đĩa
- [ ] Hai cảnh báo: service ngừng chạy và tỉ lệ lỗi cao
- [ ] Một dịch vụ kiểm tra uptime từ bên ngoài, vì giám sát đặt cùng máy sẽ chết theo máy

**Xong khi:** tắt một service thì nhận được cảnh báo và chỉ ra được nguyên nhân từ dashboard và log.

### Bước 4: Vận hành và trình bày

- [ ] Sao lưu PostgreSQL hằng ngày ra ngoài máy chủ, và **khôi phục thử thật**
- [ ] `docs/runbook.md`: triệu chứng, cách kiểm tra, cách sửa cho các lỗi hay gặp
- [ ] Hai hoặc ba báo cáo sự cố ngắn. Đã có sẵn chất liệu: Dockerfile không build được và CVE trong image,
      đều do CI phát hiện
- [ ] README: sơ đồ đúng thực tế, link demo, ảnh dashboard, lý do chọn từng công nghệ
- [ ] Thay các ảnh phim có bản quyền ở trang chủ, vì repo công khai
- [ ] Bật bảo vệ `main` theo cách không chặn quy trình merge trong `AGENTS.md`

**Xong khi:** một người lạ đọc README trong vài phút là hiểu hệ thống làm gì và được vận hành ra sao.

**→ Nộp CV từ đây.**

## Mốc 2: Đủ, dừng lại

### Bước 5: Kubernetes và Helm (chạy trên máy cá nhân)

- [ ] Cluster `kind`, một Helm chart cho cả hệ thống
- [ ] Readiness và liveness probe, giới hạn CPU/RAM, secret không nằm trong repo
- [ ] Thử rolling update và rollback, ghi lại lệnh và kết quả
- [ ] CI dựng cluster tạm, cài chart và kiểm tra sức khỏe

Demo công khai vẫn chạy bằng Compose. Năm service nhỏ không cần Kubernetes; đây là phần chứng minh kỹ năng,
và nên nói thẳng như vậy khi phỏng vấn.

**Xong khi:** một lệnh dựng được cả hệ thống trên cluster trống, và cập nhật phiên bản không làm rớt request.

### Bước 6: Terraform

- [ ] Mô tả máy chủ, firewall và DNS của bước 2 bằng Terraform
- [ ] State để ở nơi lưu từ xa có khóa, không commit state hay `.tfvars`
- [ ] CI chạy `terraform fmt -check` và `terraform validate`

**Xong khi:** xóa máy chủ rồi dựng lại được từ repo và bản sao lưu, không cần thao tác tay trên web.

**→ Dừng ở đây.**

## Không làm

| Không làm | Lý do |
| :--- | :--- |
| Service mesh, Kafka, nhiều cluster, nhiều vùng | Hệ thống quá nhỏ, không có vấn đề nào cần tới chúng |
| Kubernetes trả phí trên cloud | Tốn tiền hằng tháng, `kind` đã đủ để chứng minh |
| Tách repo hoặc gộp service | Monorepo nhiều service đang phù hợp |
| Thanh toán thật, thêm tính năng AI hay video | Không chứng minh thêm kỹ năng DevOps |
| Jenkins hay GitLab CI chạy song song | Hai pipeline phải bảo trì. Chỉ học riêng nếu tin tuyển dụng yêu cầu |

Lỗi có sẵn trong phần xuất video (MP4 mất tiếng, thiếu cảnh cuối) nằm ngoài kế hoạch này. Nếu chưa sửa thì
đừng quảng cáo tính năng đó trong CV.

## Cần chủ dự án quyết định

| Trước bước | Quyết định | Đề xuất |
| :--- | :--- | :--- |
| 1 | Thêm thư viện PostgreSQL và SMTP cho Node | Đồng ý; tự viết hai thứ này rủi ro hơn |
| 2 | Máy chủ đặt ở đâu, ngân sách bao nhiêu | Gói miễn phí nếu đăng ký được, nếu không thì một VPS nhỏ. Đọc lại giá và điều khoản lúc làm |
| 2 | Nhà cung cấp email | Gói miễn phí, vì chỉ gửi vài email mỗi ngày |
| 2 | Tên miền phụ cho demo | `demo.` hoặc `app.` trên domain đã có |

Tạo tài khoản, đổi DNS và mọi việc tốn tiền đều phải hỏi trước, theo `AGENTS.md`.
