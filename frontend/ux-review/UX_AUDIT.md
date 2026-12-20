# DrMayDay · Rà soát trải nghiệm ngày 18/12/2026

Đã sửa frontend cho ba vai trò, trang xác thực và sàng lọc công khai. Giữ nguyên hợp đồng API, xác thực, cơ sở dữ liệu, quy tắc chuyên môn, điểm số và nhận diện. Căn cứ đối chiếu gồm BAN_GIAO_FRONTEND.md, NGHIEP_VU_THONG_NHAT.md, AppRoutes.jsx và bộ token hiện có.

## Ưu tiên, nguyên nhân và thay đổi

| Mức | Quan sát và tác động | Xử lý | Nghiệm thu |
|---|---|---|---|
| P0 | Kết quả sàng lọc báo đã kích hoạt quy trình cấp cứu dù ứng dụng chỉ ghi nhận và cung cấp liên kết gọi. Nhãn dài đẩy nội dung khỏi màn hình. | Nêu rõ ứng dụng chưa gọi, giữ nút gọi trực tiếp, cho chữ xuống dòng, đưa focus về kết quả. | 320 px tràn 138 → 0 px. Hai nhánh đều đưa focus tới H1. Không gọi điện thật. |
| P0 | Nhật ký có lựa chọn mặc định, AAS giữ câu trả lời khi đổi ngày. Ảnh có sẵn vị trí và điểm. Có thể ghi nhầm dữ liệu. | Để trống đến khi có câu trả lời hoặc bản ghi đúng ngày. Giữ điểm 0. Yêu cầu xác nhận với ảnh mẫu. | UAS từ 2 lựa chọn mặc định về 0. UCT từ 10/16 về chưa chấm. AAS đổi ngày không giữ lựa chọn cũ. |
| P0 | Tạo bệnh nhân mặc định nữ, 30 tuổi, mạn tính. Một số bảng quy dữ liệu thiếu thành nam hoặc cấp tính. | Chọn rõ giới tính, tuổi và thể bệnh. Thông tin thiếu có trạng thái riêng. Không gán phòng mặc định. | Mở form thấy tuổi trống và hai ô chờ chọn. Test dữ liệu thiếu và UAS bằng 0 đạt. |
| P1 | Nhấp nhãn trạng thái tài khoản có thể khóa ngay. Form tạo và sửa chưa có khóa gửi đồng bộ. | Xác nhận thay đổi trạng thái, khóa gửi khi chờ, giữ form khi lỗi và báo đúng trường hợp chỉ tạo được tài khoản. | Hai submit tạo mẫu liên tiếp, trễ 650 ms, lỗi 500, chỉ 1 yêu cầu. Giữ tên đã nhập và không hiện chi tiết Prisma. Chưa khóa tài khoản thật. |
| P1 | Bộ lọc ca khám neo bên trái gây tràn, hàng rộng và phụ thuộc chuột. | Neo sát mép phải, giới hạn theo màn hình, có nút Xong. Chuyển bảng phẳng sang hàng có nhãn theo chiều rộng vùng chứa. Mã hồ sơ mở được bằng bàn phím. | 320 px, bộ lọc từ x = −216 đến x = 32, rộng 256. Bảng từ 1.220 về 288 px. Kiểm tra phím mũi tên, Enter, Escape. |
| P1 | Mỗi ký tự kích hoạt truy vấn. Admin tải lại toàn bộ vai trò khi đổi từ khóa. | Chờ 300 ms và cho phép Enter. Admin dùng lại tập dữ liệu khi tiếp tục tìm trong cùng vai trò, tải lại sau thay đổi. | Gõ Nguyen cách 70 ms, 6 → 1 yêu cầu tìm bệnh nhân. Với 111 tài khoản mẫu, 2 yêu cầu lần đầu, 0 khi đổi từ khóa, tìm thấy người thứ 101. |
| P1 | Hộp thoại đặt lại focus khi callback thay đổi. Menu di động mở nhưng bàn phím ở nền. | Quản lý focus theo vòng đời, khóa nền, đóng từng lớp, bỏ qua lựa chọn bị khóa. | Chrome 320 × 500, gõ liên tục, Tab, Escape, trả focus và chọn bằng bàn phím đạt. |
| P1 | Thiếu liên kết lỗi với trường điện thoại, báo lệch mật khẩu quá sớm. Lỗi lấy câu trả lời bị coi như trống. | Liên kết lỗi với trường, đợi blur, tập trung trường chẩn đoán, thêm thử lại cho câu trả lời. | 0/3 → 3/3 trang xác thực liên kết lỗi, hết lỗi sau số hợp lệ có khoảng trắng. |
| P1 | Lịch sử tìm kiếm có thể lộ tên, SĐT trên máy chung. Lỗi máy chủ có thể lộ chi tiết kỹ thuật. | Chuyển lịch sử sang phiên tab và dọn khi đăng xuất hoặc đổi người dùng. Giảm định danh trong toast, lọc thông báo lỗi kỹ thuật. | Test bộ nhớ phiên, dọn khóa cũ và giữ khóa không liên quan đạt. Từ khóa trên URL còn là rủi ro riêng. |
| P2 | Quay lại danh sách dài mất vị trí. Tải lại thông báo làm mất nội dung khi chờ. | Ghi nhớ tối đa 24 vị trí trong bộ nhớ giao diện, chờ nội dung đạt chiều cao. Giữ danh sách thông báo trong lúc làm mới cùng bộ lọc. | Trở về đúng 1.486 px trên danh sách ca. Thông báo 0, 1, 10, 11, 25 mục ở ba vai trò đạt. |
| P3 | Hướng dẫn tìm kiếm dài, nút biểu tượng nhỏ và nhãn chưa nhất quán. | Rút ngắn từ khóa gợi ý, tăng vùng nhấn, dùng tên theo ngữ cảnh, giảm thông báo lặp. | Rà soát ảnh và thử ở các độ rộng bên dưới. |

### Ca khám trên màn hình 320 px

Ảnh chụp Chrome với dữ liệu kiểm thử. Bảng mới hiển thị nhiều thông tin cho mỗi ca nên cần cuộn dọc nhiều hơn.

| Trước | Sau |
|---|---|
| ![Trước](ux/queue-before.png) | ![Sau](ux/queue-after.png) |

## Phạm vi mã nguồn

Các đường dẫn sau tính từ frontend/src. Danh sách tập trung vào các tệp chỉnh trong vòng rà soát này.

- Hệ thống giao diện gồm index.css, core/design-system/INTERACTION.md và components/ui/{Input,Textarea,PasswordRequirements,ChangePasswordModal,DatePicker,Dropdown,Modal,Select,Tabs,SearchForm,Badge}.jsx.
- Điều hướng và trạng thái dùng chung gồm layouts/{Admin,Doctor,Patient}Layout.jsx, hooks/{useNavigationMenu,usePagePosition,useList,useFormSubmit}.js, components/common/{Records,LoadState,Notifications}.jsx.
- Xác thực và dữ liệu gồm pages/auth/{LoginPage,RegisterPage,ForgotPasswordPage}.jsx, services/{apiClient,doctorService}.js và utils/searchUtils.js.
- Bệnh nhân gồm pages/patient/{EmergencyTriage,ScreeningForm,Uas7Tracker,LesionTracker}.jsx.
- Bác sĩ gồm pages/doctor/{DoctorQueue,Patients,DoctorPrescription,DoctorLabRequests,DoctorLesionReview}.jsx.
- Quản trị gồm pages/admin/{UserManagement,TopologyManagement,FormBuilder}.jsx. Tổng quan và các màn hình dùng chung được hưởng thay đổi từ layout, tab, form và bộ lọc.
- Hồi quy gồm frontend/tests/{workflows,uxUtils}.test.mjs. Các kịch bản Chrome chạy tạm thời ngoài repo.

## Kiểm thử và checklist

- [x] npm test đạt 28/28, tăng 3 bài. npm run build và git diff --check trong frontend đạt. package.json không có script lint hoặc typecheck.
- [x] Kiểm tra Chrome tại 320, 390, 640, 768, 1024, 1440 và 1920 px trên 26 URL nội bộ và 4 trang công khai. Không phát hiện tràn ngang ở vùng nội dung chính trong bộ kiểm tra này. Không suy rộng kết quả sang mọi thành phần con.
- [x] Kiểm tra riêng khi phóng to bằng mô phỏng cử chỉ 200% ở 9 URL. Chữ gốc 125% với tên dài và thông báo dài tại 320, 768, 1440 px. Bảng bác sĩ 1440 px còn cuộn ngang nội bộ khoảng 100 px với dữ liệu dài.
- [x] Thử trang xác thực thật trên Vite, chặn gửi thông tin. Sàng lọc có và không có cảnh báo khi chặn ghi mạng. Các bài thử đã đăng nhập sử dụng phản hồi API cô lập, không thay dữ liệu ứng dụng đang chạy.
- [x] Thử gửi hồ sơ, nhận ca, xung đột nhận ca, tái khám, chỉ định, lưu đơn một lần, đóng đợt và xem lịch sử. Kiểm tra hai bệnh nhân, liên kết sau đăng nhập, 403/404, lỗi mạng và thử lại. Admin lưu và hủy ở trang 21.
- [ ] Chưa xác nhận xuyên suốt bằng tài khoản và dữ liệu thật. Chưa gửi OTP, gọi điện, thay đổi hồ sơ thật hay kiểm thử mọi tổ hợp quyền và dữ liệu bất thường.
- [ ] Chưa kiểm tra trình đọc màn hình, Safari, Firefox, thiết bị thật, zoom desktop nguyên bản hoặc đo toàn bộ tương phản WCAG 2.2 AA. Chưa có bộ visual regression tự động hoặc chỉ số Core Web Vitals đủ tin cậy.

## Cần quyết định riêng

1. Xác minh cơ chế khôi phục mật khẩu. Hiện frontend xử lý reset_token trả về trong luồng demo. Đề nghị rà soát cách cấp và gửi OTP trước khi triển khai thật.
2. Cân nhắc hỗ trợ tìm kiếm và phân trang người dùng trên máy chủ. Tìm kiếm đầu tiên vẫn cần tải các trang cùng vai trò. Hàng đợi bác sĩ còn giới hạn 200 ca.
3. Quyết định chính sách bảo mật từ khóa trong URL và ảnh mẫu. Hiện URL giữ bộ lọc để hỗ trợ Back và tải lại. Ảnh mẫu còn được phép lưu sau xác nhận. Chưa thay đổi quy tắc này.
4. Đề nghị xác nhận nghiệp vụ chống tranh chấp nhận ca ở máy chủ, kết thúc riêng phiên khám và bảo vệ bản nháp khi rời trang. Chưa có cơ chế phục hồi toàn bộ bản nháp sau tải lại.
5. Đề nghị bộ phận chuyên môn duyệt nội dung kết quả sàng lọc và ý nghĩa cờ xác nhận muốn gọi. Giao diện hiện cung cấp liên kết điện thoại. Không có bằng chứng ứng dụng đã điều phối cấp cứu.
