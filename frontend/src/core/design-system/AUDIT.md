# Audit Design System DrMayDay — 18/12/2026

## Kết luận

Snapshot có hệ thống màu, Inter, Iconsax, spacing scale 4px và nhiều shared components tốt. Tuy nhiên nhiều nguồn định nghĩa khác nhau, các component riêng lẻ có CSS runtime, và thiếu quy tắc composition theo tác vụ. Vì vậy "cùng Design System" không bảo đảm cùng giao diện.
Đánh giá từ 59 file trong ZIP (không phải toàn bộ app) và các lỗi UI đã trao đổi. Mức ưu tiên định tính dựa trên nguy cơ UX/maintenance, không chấm điểm giả định.

| ID | Ưu tiên | Phát hiện (file gốc) | Điều chỉnh v2.1 |
|---|---|---|---|
| DS-01 | P1 | tokens.js radius button 6px/card 8px/modal 10px; CSS pill/16px/20px | 10/12/16, pill badge/icon ngoại lệ; JS mirror và CSS alias |
| DS-02 | P1 | Layout JS 272/80/20/1200 và CSS legacy 248/64/24/1200, CSS mới 272/80/20/1440 | Chọn 272/64/24/1440, nối alias |
| DS-03 | P1 | Input/select 40px, search 44px, nút 32/40/48, density không truyền cùng nhau | md 44, patient 48, compact 36 desktop; coarse/mobile ưu tiên 44 |
| DS-04 | P1 | SearchForm input focus utility nhưng global outline và wrapper shadow đồng thời; width thay theo focus | Focus input chỉ ở wrapper, nút riêng có indicator; search không thay width khi nhập |
| DS-05 | P1 | Input có inset xanh, border alpha 8%, shadow focus, Textarea/DatePicker nền trắng | Control editable trắng; viền control rõ; error/focus không lặp shadow; readonly/disabled khác nhau |
| DS-06 | P2 | Label CSS token 12/16, component 13px; tab label 13px, badge 11px | Label 14/20, body theo role; tab/badge chuẩn 14/12, không ép font nhỏ để vừa |
| DS-07 | P2 | Card dùng --space-* chưa định nghĩa, divider header/footer mặc định | Semantic spacing hợp lệ, header/footer tách theo khoảng cách |
| DS-08 | P1 | Search hint kỹ thuật dựng nền + icon và history panel; bộ lọc màn hình tách dropdown | Hint opt-in plain text; FilterPanel controlled, grouping sort/filter (chưa tích hợp route) |
| DS-09 | P1 | 15 shared component có style injection trong render, thứ tự phụ thuộc mount | CSS import tập trung, thứ tự rõ; giữ props và handler cũ |
| DS-10 | P2 | Shadow nhiều tầng cho card, control, status; padding lẻ; tab wrap tự do | Surface nhẹ, elevation overlay; nhịp dọc, bố cục list và role density |
| DS-11 | P1 | Dark mode token có nhưng nhiều màu hardcoded; chưa có runtime app để test | Ghi rõ chưa xác minh dark mode; không tự tuyên bố đạt WCAG |
| DS-12 | P1 | Snapshot thiếu screen routes, src/main.jsx, tests, dữ liệu thật | Cung cấp checklist tích hợp và preview; không thay đổi business logic |

## Những quyết định cần PO/lead duyệt
- Chuẩn hóa geometry thay vì giữ pill cho mọi control; dùng radius 10/12/16 để đồng bộ.
- Topbar 64px để ưu tiên content; max width 1440px để phù hợp bảng nhiều cột; form dùng giới hạn nhỏ hơn.
- Control desktop 44px, patient 48px, label 14px: ưu tiên readability hơn density tuyệt đối.
- Đổi hint mặc định để giảm thuật ngữ. Không tự động thay validation số điện thoại trong shared component; mẫu HTML dùng quy tắc 10 chữ số chỉ minh họa.
- Không áp dụng filter UI vào route chưa có nguồn, không đổi UAS7/mặc định nghiệp vụ.
- Không sửa ánh xạ trạng thái, code API, hooks hoặc xử lý lâm sàng.

## Verification
- Kiểm tra tĩnh token JS/CSS, hợp lệ ZIP, không còn style injection trong shared UI, mapping file nghiệp vụ không đổi.
- Preview là HTML minh họa, không render React thực. Chrome/Chromium executable của môi trường thiếu binary; Playwright launch thất bại. Chưa xác nhận visual, responsive, accessibility, keyboard, portal hoặc build ứng dụng. Các mục phải được chạy tại repo thực tế.
- Thiếu app entry và screen code, dependency chưa được cài; chưa đo được tỷ lệ giảm click hay tác động usability thực tế.
