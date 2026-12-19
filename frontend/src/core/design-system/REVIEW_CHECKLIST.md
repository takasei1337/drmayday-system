# Checklist thiết kế & nghiệm thu DrMayDay v2.1

Mỗi dòng phải có Pass / Fail / N/A + màn hình, viewport, bước tái hiện và evidence. Fail P0/P1 không merge. Các ngưỡng dưới là quy chuẩn dự án, không phải tuyên bố đã đạt chứng nhận accessibility.

## Foundations & composition
- [ ] Sử dụng semantic token thay vì hex/px riêng; alias cũ chỉ dành tương thích.
- [ ] Cùng H1/H2/H3 được áp dụng đúng vai trò, không có nhiều H1 visual cạnh tranh.
- [ ] Label 14/20, body role-based, caption không chứa thông tin an toàn thiết yếu; văn bản dài không bị cắt.
- [ ] 4/8/12/16/20/24/32 px dùng đúng quan hệ; không có margin + gap cộng dồn.
- [ ] Controls ngang cùng baseline hoặc top alignment khi có label; không rung bố cục khi focus.
- [ ] Radius 10 control / 12 card-popover / 16 dialog; pill có lý do.
- [ ] Cards tĩnh không nhiều lớp shadow; elevation chỉ overlay.
- [ ] Một CTA chính mỗi ngữ cảnh. Icon trang trí dư thừa đã bỏ.
- [ ] Search mở rộng theo không gian còn lại; filter/sort gom nhóm nếu phù hợp; trạng thái áp dụng nhìn thấy.
- [ ] Filter: mở, sửa, hủy/Esc, reset draft, apply và clear; query/tab không bị reset ngoài nghiệp vụ.
- [ ] Không có nested card hoặc toolbar xuống dòng lẻ; không cắt label khi còn chiều rộng.

## Interaction
- [ ] Default/hover/focus/error/readonly/disabled kiểm tra đủ; focus ở mỗi control thấy được, không lặp ring.
- [ ] Navigate keyboard toàn flow, Tab/Shift+Tab, Enter/Space, Esc; focus trả về trigger.
- [ ] Input điện thoại gõ/paste/autofill/IME: không chặn định dạng hợp lệ, không tự báo đỏ khi đang nhập.
- [ ] Error sau blur/submit phù hợp; message cụ thể; không lặp count/tooltip/alert; dữ liệu còn nguyên.
- [ ] Không submit nhiều lần; loading không làm mất context; lỗi server có retry.
- [ ] Empty/no-match/error/forbidden riêng; không hiện thông tin định danh không cần thiết.
- [ ] Action y tế quan trọng thấy trực tiếp; clinical status và severity textual label; xác nhận rủi ro vẫn tồn tại.

## Responsive & accessibility
- [ ] Test 320, 375/390, 640, 768, 1024, 1280, 1440, 1920px; sidebar và panel hẹp; 200% zoom.
- [ ] Touch targets 44px, patient primary 48px; đo actual bounding box.
- [ ] No page-level horizontal overflow (bảng có kiểm soát ngoại lệ); bảng responsive có đủ data-field.
- [ ] Screen reader: labels, role, name, error association, tab/dialog; DOM reading order.
- [ ] Contrast kiểm tra actual foreground/background (text thường, text lớn, UI indicator); không chỉ eyeballing.
- [ ] Reduced motion; không ẩn action quan trọng sau hover.
- [ ] Focus không bị sticky header, scrollbar, overlay, container overflow che.
- [ ] Nếu có dark mode, audit từng trạng thái và semantic màu độc lập.

## Regression & release
- [ ] Dùng dữ liệu dài/thiếu/0, tiếng Việt có dấu, trạng thái đang khám, chưa nhập điểm; không nhầm 0 và thiếu.
- [ ] Giữ API, request/response schema, HTTP method, permission, route và mapping UAS7.
- [ ] Build/lint/test repository đầy đủ, browser interaction + visual regression.
- [ ] Khớp preview và React runtime; ghi rõ phần chưa xác minh.
- [ ] Cập nhật token mirror, tài liệu, ví dụ; không tạo thêm giá trị tùy ý.
