# agent-harness-kit

[English](README.md) | Tiếng Việt

Một bộ khung nhỏ, có phiên bản, dành cho các agent viết mã. Cài vào bất kỳ repo nào
và dùng chung cho Claude Code, Codex và Antigravity.

Bộ khung cho agent vài quy tắc rõ ràng, một cách làm việc chung, và các lệnh kiểm
biết nói thẳng khi chưa có gì được kiểm. Bạn giữ một nguồn duy nhất; bộ khung sinh ra
các tệp mà từng công cụ cần.

- **Quy tắc chung** về quyền hạn, kiểm chứng và báo cáo trung thực.
- **Bốn skill:** `plan-work`, `implement`, `review`, `orchestrate`.
- **Năm vai trò:** `architect`, `designer`, `developer`, `qa`, `reviewer`.
- **Kiểm thật:** `verify` chạy lệnh kiểm của chính dự án và không bao giờ báo đạt khi
  chưa chạy gì. `check` kiểm liên kết, task, trần dung lượng và các tệp được sinh ra.
- **Nhắc cuối lượt:** agent đã sửa mã thì không thể lặng lẽ kết thúc khi mã đó chưa
  được kiểm. Nó được nhắc một lần: chạy kiểm, hoặc nói rõ là chưa kiểm.
- **Nâng cấp an toàn:** tệp của bạn không bị ghi đè; phần sửa tay làm bản nâng cấp
  dừng lại thay vì bị mất.

Cần Node.js 20 trở lên. Không phụ thuộc gói npm nào. Đây là bản phát hành sớm.

Quy tắc, skill và thông báo lệnh viết bằng tiếng Anh. Agent trả lời theo ngôn ngữ của
người dùng, trừ khi `AGENTS.md` của dự án quy định khác.

## Cài đặt hoặc nâng cấp

Từ bản clone của repo này:

```bash
bash install.sh --target /path/to/project --profile lite
```

```powershell
.\install.ps1 -Target C:\path\to\project -Profile lite
```

Hoặc cài trực tiếp:

```bash
curl -fsSL https://raw.githubusercontent.com/myloveit191/agent-harness-kit/main/install.sh | bash -s -- --target /path/to/project
```

| Tùy chọn | Ý nghĩa |
|---|---|
| `--profile lite\|product` | Chỉ dùng lần cài đầu. `lite` hợp với dự án nhỏ hoặc làm một mình; `product` thêm quy trình có vai trò và các chốt duyệt |
| `--clients claude,codex,antigravity` | Chỉ dùng lần cài đầu. Mặc định: cả ba |
| `--dry-run` | Xem trước thay đổi, không ghi gì |
| `--check` | Kiểm một bản đã cài |
| `--force` | Thay các tệp của bộ khung đã bị sửa tay, sau khi sao lưu |
| `--yes` | Bỏ qua bước xác nhận |

Chạy lại đúng lệnh đó để nâng cấp. Sau khi cài, làm task `T-001` trong dự án: mô tả dự
án và khai báo lệnh kiểm.

## Lệnh hằng ngày

```bash
node .agent-harness/harness.mjs verify   # chạy lệnh kiểm của dự án
node .agent-harness/harness.mjs check    # kiểm hồ sơ và bộ khung
node .agent-harness/harness.mjs task     # liệt kê việc đang mở
node .agent-harness/harness.mjs sync     # sinh lại skill, vai trò và hook
```

## Phần nào thuộc về ai

| Đường dẫn trong dự án | Thuộc về | Khi nâng cấp |
|---|---|---|
| `.agent-harness/` | bộ khung | được thay; nếu bị sửa tay thì dừng nâng cấp |
| Skill và vai trò trong `.claude/`, `.codex/`, `.agents/` | do `sync` sinh ra | được sinh lại; nếu bị sửa tay thì dừng nâng cấp |
| Mục hook trong `.claude/settings.json`, `.codex/hooks.json`, `.agents/hooks.json` | dùng chung | chỉ phần của bộ khung thay đổi |
| `AGENTS.md`, `CLAUDE.md`, `.project/` | dự án | không bao giờ bị ghi đè |

Skill, vai trò và thiết lập riêng của dự án đặt trong `.project/`; xem
[core/README.md](core/README.md) (tiếng Anh).

## Mức hỗ trợ từng công cụ

Đã thử với Claude Code 2.1.308, codex-cli 0.179.0 và agy 1.6.2:

| | Claude Code | Codex | Antigravity |
|---|---|---|---|
| Nhận skill | có | có | có |
| Gọi vai trò làm agent con | có | có, khi dự án đã được tin cậy | có |
| Tuân theo nhắc cuối lượt | có | có, khi dự án đã được tin cậy | có |

Codex bỏ qua vai trò và hook của dự án cho đến khi bạn tin cậy dự án đó, và yêu cầu
duyệt hook bằng `/hooks`. Muốn tắt phần nhắc, đặt `"hooks": false` trong
`.project/harness.json` rồi chạy `sync`.

## Giới hạn đã biết

- Ngoài phần nhắc cuối lượt, các quy tắc chỉ là chỉ dẫn. Chưa có hook chặn lệnh nguy
  hiểm.
- Phần nhắc làm lộ ra thay đổi chưa được kiểm; nó không thể bắt agent phải trung thực.
- Kết quả của agent phụ do agent điều phối kiểm, chưa có công cụ kiểm tự động.
- Chưa có skill cho khám phá ý tưởng, thiết kế, phát hành và vận hành.

## Phát triển

```text
core/        được cài thành .agent-harness/ (lệnh, quy tắc, skill, vai trò)
profiles/    tệp dự án tạo ở lần cài đầu
installer/   phần cài đặt và nâng cấp
tests/       node --test tests/*.test.mjs
```

## Giấy phép

[MIT](LICENSE)
