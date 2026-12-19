# DrMayDay v2.1 · Tích hợp frontend ngày 18/12/2026

Quy tắc hiện hành nằm trong DESIGN_SYSTEM.md, INTERACTION.md và REVIEW_CHECKLIST.md. AUDIT.md ghi nhận đánh giá trên gói đầu vào. HTML là minh họa độc lập đi kèm gói v2.1. Mã React trong dự án là nơi kiểm tra hành vi thực tế.

- CSS được nạp theo thứ tự uber-base-tokens.css, component-styles.css, index.css. Các component UI không chèn style lúc render. Token JS dùng cho các thành phần cần giá trị trong JavaScript.
- Ba layout dùng thanh điều hướng 272 px, thanh trên 64 px, vùng nội dung tối đa 1440 px, lề trong 16 hoặc 24 px. Bệnh nhân dùng mật độ patient, bác sĩ và quản trị dùng clinician.
- Thanh công cụ dùng ds-toolbar và ds-toolbar-search ở ca khám, đơn thuốc, xét nghiệm, ảnh tổn thương, quản lý người dùng và cơ sở. Hàng đợi dùng FilterPanel. Thay đổi mức UAS7 hoặc thứ tự chỉ cập nhật URL khi áp dụng. Giữ từ khóa và tab, trả về trang đầu. Nút đặt lại chỉ sửa lựa chọn tạm.
- Trang đăng nhập giữ tiêu đề căn giữa cùng logo, rút gọn thành “Đăng nhập” dưới 640 px. Cảnh báo cấp cứu vẫn là liên kết riêng.
- Đạt 30/30 bài kiểm thử Node, build Vite và git diff --check trong frontend. Kiểm tra 26 URL với API cô lập ở 320, 375, 390, 640, 768, 1024, 1280, 1440 và 1920 px. Không thấy tràn ngang vùng main trong lần đo. Đã thử Select trong Modal, Escape, Hủy, Đặt lại, Áp dụng, xóa lọc và trả focus ở 320 và 1440 px. Nút chính trang thông báo bệnh nhân đo được 48 px. Kiểm tra riêng đăng nhập, lỗi nhập và ẩn hiện mật khẩu ở Chrome.
- Chưa xác nhận toàn bộ checklist bằng thiết bị thật, screen reader, dark mode, mọi độ tương phản hoặc dữ liệu thật. Dự án không có script lint và typecheck. Một số trang còn dùng lớp tiện ích riêng.
