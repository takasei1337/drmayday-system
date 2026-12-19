# Quy ước tương tác DrMayDay

Giữ Inter, Iconsax, màu thương hiệu và token hiện có trong uber-base-tokens.css. Các quy tắc bố cục tích hợp nằm ở index.css.

## Nhập và lưu

- Luôn có nhãn. Liên kết lỗi bằng aria-describedby và aria-invalid. Báo lỗi khi rời trường hoặc khi gửi, xóa lỗi khi hợp lệ. Khi gửi lỗi, đưa focus đến trường cần sửa.
- Dùng autocomplete đúng ngữ cảnh, tel cho điện thoại và inputMode phù hợp. Chuẩn hóa khoảng trắng theo validation hiện hành.
- Dữ liệu lâm sàng chưa nhập dùng null hoặc chuỗi rỗng theo kiểu trường. Phân biệt điểm 0, câu trả lời không và dữ liệu thiếu. Khi đổi ngày chỉ hiển thị bản ghi của ngày đang chọn.
- Khi lưu, khóa nút gửi và chặn gửi lặp trong handler. Dùng useFormSubmit cho nhóm hộp thoại loại trừ nhau. Giữ dữ liệu khi lỗi, phân biệt thành công một phần và thành công toàn bộ.
- Giữ cảnh báo khẩn cấp cùng hành động trực tiếp. Không mô tả cuộc gọi là đã thực hiện chỉ dựa trên thao tác chọn hoặc kết quả ghi nhận.

## Điều hướng và bàn phím

- Menu di động và hộp thoại nhận focus khi mở, giữ Tab trong vùng đang mở và hoàn lại focus khi đóng. Escape xử lý lớp trên cùng trước. Không đặt lại focus khi gõ.
- TabBar dùng trái, phải, Home, End để di chuyển, Enter hoặc Space để chọn. Nút thao tác dùng tên gắn với đối tượng. Giữ chỉ báo focus-visible và tôn trọng prefers-reduced-motion.
- Trong bố cục đăng nhập, dùng usePagePosition cho vùng main. Không lưu vị trí hoặc dữ liệu hồ sơ vào bộ nhớ bền vững bằng hook này.

## Danh sách

- Dùng base-table-container bao ngoài base-table responsive-list cho bảng phẳng. Mỗi td dữ liệu có data-field trùng tiêu đề cột. Khi vùng chứa không quá 54rem, dùng hàng có nhãn, giữ đủ thông tin và thao tác. Bảng cây được phép cuộn ngang để giữ cấp bậc.
- Tìm phía máy chủ chờ 300 ms khi gõ. Enter cho phép gửi ngay. Tìm trong tập đã tải giữ nguyên tiêu chí và thứ tự nghiệp vụ. Khi đổi bộ lọc, về trang đầu. Phân biệt trống, không khớp, lỗi và thiếu quyền.
- Chỉ giữ gợi ý tìm kiếm gần đây trong phiên tab, xóa khi đăng xuất hoặc đổi tài khoản. Không đưa thông tin định danh vào thông báo thành công. Chỉ giữ dữ liệu khi tải lại cùng phạm vi nếu không làm sai hành động.

## Bổ sung v2.1 — giảm tải nhận thức

- Component mới tuân thủ DESIGN_SYSTEM.md; REVIEW_CHECKLIST.md là điều kiện nghiệm thu. CSS được import tập trung, không inject khi render.
- Search giữ chiều rộng ổn định; ưu tiên không gian nhập. Hint chỉ bật khi cần, dạng text. Không làm search history che chức năng chính; filter/sort gom vào FilterPanel khi nhiều tùy chọn.
- Filter panel dùng draft/applied, reset draft, cancel không commit, apply về page đầu. Không thay đổi mức UAS7 hay default nghiệp vụ.
- Focus input độc lập hoặc indicator ở wrapper (composite search), không cả hai; action nội bộ giữ focus riêng.
- Field error khi blur/submit theo nghiệp vụ. Không đếm chữ số điện thoại, không dùng cảnh báo riêng cho trạng thái chưa nhập đủ. Không áp đặt chuẩn dữ liệu ở shared Input.
