# DrMayDay · Design System v2.1

**Trạng thái:** Đề xuất chuẩn triển khai mới trên bộ component được cung cấp. Phải kiểm thử tích hợp trước khi merge vào ứng dụng.
**Phạm vi:** Web responsive, các vai trò bệnh nhân, bác sĩ và quản trị; không thay đổi nghiệp vụ, API, dữ liệu hoặc phân loại lâm sàng.

## 1. Nguyên tắc thiết kế

DrMayDay là công cụ hoàn thành nghiệp vụ y tế, không phải trang quảng cáo. Mỗi màn hình phải ưu tiên nhiệm vụ hiện tại, giảm thời gian tìm chức năng, sai sót và tải nhận thức. Giữ logo, Inter, Iconsax, màu navy #091F5B, semantic status và UAS7. Không bổ sung gradient, shadow trang trí, số thứ tự trang trí, card hoặc chip không có mục đích.

- **Hierarchy:** một tiêu đề trang H1; section H2; nhóm chi tiết H3/H4. Vai trò nội dung quyết định kiểu chữ, không chọn theo cảm giác.
- **Proximity:** khoảng cách giữa thành viên cùng nhóm nhỏ hơn giữa nhóm; dùng khoảng trắng trước khi thêm đường kẻ.
- **Alignment:** cùng một trục trái cho tiêu đề, label và nội dung. Các control trong một hàng cùng kích thước chuẩn; số liệu và đơn vị căn tương thích.
- **Progressive disclosure:** thao tác chính luôn thấy; tùy chọn phụ xuất hiện khi được mở. Không giấu cấp cứu, cảnh báo an toàn hay hành động thường dùng.
- **Error prevention:** hệ thống hỗ trợ trước khi bắt người dùng sửa lỗi. Chỉ ngăn ký tự chắc chắn không hợp lệ theo nghiệp vụ; không cắt dữ liệu nhận dạng, tiền tố quốc tế hay nội dung lâm sàng.
- **Quiet feedback:** dùng text hoặc cập nhật tại chỗ; thông báo nổi cho sự kiện cần xác nhận ngoài ngữ cảnh. Không tự sinh helper/count/error ở mọi field.

## 2. Token architecture và quản trị

Nguồn chuẩn runtime là `uber-base-tokens.css`, gồm palette → semantic roles → component/rhythm aliases. `tokens.js` là mirror tương thích cho code JS (giữ tên export cũ), không phải nguồn tạo bộ màu thứ hai. Không đọc các màu primitve legacy trực tiếp cho component mới. CSS cascade cố định: `uber-base-tokens.css` → `component-styles.css` → các layout/rules ở `src/index.css`. Các component không tạo thẻ style trong render. Không chèn CSS riêng theo page để chữa lỗi component chung. Các alias cũ chưa xóa để giảm breaking change; không thêm cách đặt tên thứ ba.

| Token semantic | Giá trị mặc định | Ý nghĩa |
|---|---:|---|
| --color-bg-page | #F5F8FD | Nền trang |
| --color-bg-surface | #FFFFFF | Bề mặt |
| --color-text-primary | #0F172A | Nội dung chính |
| --color-text-secondary | #334155 | Nội dung phụ |
| --color-text-muted | #475569 | Chú thích có thể đọc |
| --hospital-navy | #091F5B | Brand, CTA |
| --hospital-blue | #244A96 | Link |
| --ds-control-border | #64748B | Ranh giới trường có thể thao tác |
| --ds-focus-color | #3967B5 | Focus indicator |
| --base-semantic-*-text | semantic text | Status/validation có chữ |

Đừng dùng màu như thông tin duy nhất; status và level lâm sàng có label. Bề mặt màu trắng cho trường chỉnh sửa; chỉ disabled dùng nền subdued; readonly có kiểu riêng, vẫn đọc/sao chép được. Giữ giá trị phân loại trong utils/uas7.js và mapping nghiệp vụ Badge. Night mode tồn tại trong code cũ nhưng chưa được chứng nhận; không khai báo hỗ trợ dark mode hoàn chỉnh trước khi audit toàn diện.

## 3. Spacing và nhịp dọc

Thang 4px: 0, 4, 8, 12, 16, 20, 24, 32, 40, 48, 56, 64. Các số 1–2px dành cho border/indicator; optical alignment phải có lý do, không dùng tùy ý. Kích thước typography và min-width theo nội dung có thể khác thang spacing.

| Ngữ cảnh | Chuẩn | Token |
|---|---:|---|
| Label → control → helper/error | 4px | --ds-field-gap |
| Icon ↔ text | 8px (4 khi chip) | --spacing-2 |
| Padding control ngang | 12px; button 16px | --spacing-3/4 |
| Giữa control trong toolbar/action group | 8px | --ds-toolbar-gap |
| Tiêu đề → mô tả đi kèm | 4–8px | --spacing-1/2 |
| Tiêu đề section → nội dung | 16px | --spacing-4 |
| Giữa field trong form | 16px clinician, 20px patient | --ds-form-gap |
| Giữa nhóm field / block liên quan | 24px | --ds-group-gap |
| Giữa section độc lập | 32px | --ds-section-gap |
| Card padding | 20px mặc định, 24px patient, 16px mobile | --ds-card-padding |
| Dialog padding | 24px desktop, 16px mobile | --ds-dialog-padding |
| Page inset | 24px desktop, 16px mobile | --layout-content-inset |

Áp dụng .ds-stack (section), .ds-group (nhóm), .ds-form / .ds-form-grid (field), .ds-action-group (action). Không dùng margin và gap trùng nhau khiến khoảng cách cộng dồn; spacing thuộc container quản lý quan hệ giữa children. Không dành một ô trống cố định cho mọi error; ưu tiên error inline trong flow, tránh kéo lệch hàng controls chung. Không ép chữ nhỏ hơn để vừa.

## 4. Typography và hierarchy

Inter là font chính; fallback hệ thống nếu không tải được. Khi cần chạy offline hoàn toàn, cung cấp Inter nội bộ có license. Tất cả heading phải theo thứ tự ngữ nghĩa; lớp visual độc lập khỏi tag. Chữ số UAS7, ID và thống kê dùng tabular-nums. Không dùng in hoa cả câu, letter spacing quá rộng và bold toàn đoạn.

| Vai trò | Mặc định size / line-height | Weight | Khi dùng |
|---|---|---:|---|
| Display | 36/44 | 700 | Tiêu đề nổi bật hiếm |
| H1 | 28/36 | 700 | Tên trang |
| H2 | 24/32 | 600 | Section |
| H3 | 20/28 | 600 | Nhóm nội dung |
| H4 | 18/24 | 600 | Card/dialog |
| Body lớn | 16/24 | 400 | Nội dung đọc, patient |
| Body | 14/20 | 400 | Clinician/admin |
| Label | 14/20 | 600 | Tên trường/action |
| Caption | 12/16 | 400 | Metadata phụ, helper |
| Button | 14/20 | 600 | CTA |

Density patient: body 16/24, H1 28/36, H2 22/30, H3 18/26. Clinician: body 14/20, H1 24/32, H2 18/26, H3 16/24. Không buộc bệnh nhân dùng text 12px cho nội dung cần đọc. Không cho phép caption chứa cảnh báo y tế duy nhất. Khi 200% zoom, cho phép wrap, không cắt thông tin.

## 5. Geometry, surface, motion

Control (button/input/select/search) radius **10px**; card/popover **12px**; dialog **16px**. Pill chỉ cho badge, avatar hay icon button tròn có chủ đích. Hình học giống nhau trong cùng nhóm hành động. Card dùng viền nhẹ hoặc không viền nếu grouping đã rõ; không shadow mặc định. Popover/modal mới cần elevation để phân biệt lớp. Tách rõ border trang trí và border control.

Control md **44px**; patient **48px**; sm **36px** chỉ dùng nhóm thao tác phụ trên desktop; lg **48px**. Khi pointer coarse hoặc viewport hẹp, vùng bấm tối thiểu theo thiết kế 44px (patient 48px cho tác vụ chính). Không ép tất cả label vào một hàng khi chữ dài; min-height thay height. Icons 16/20px, hành động icon-only phải có accessible name và vùng bấm tương ứng.

Motion mặc định 150ms cho màu, border, opacity. Không `transition: all` mới, translate/scale làm bố cục nhảy hoặc animation lặp lại không cần. Tôn trọng prefers-reduced-motion. Các tín hiệu cảnh báo lâm sàng hiện có không tự ý thay đổi; review riêng nếu có nhấp nháy.

## 6. Composition patterns

### Page layout
- Sidebar desktop 272px, topbar 64px; content tối đa 1440px. `ds-page` áp dụng inset theo viewport. Form đọc dài có thể giới hạn 640–760px để dễ nhìn; bảng được tận dụng chiều ngang có chủ đích.
- Sidebar không thu hẹp nội dung bằng fixed min-width. Cho phép nội dung co bằng min-width:0. Khi thiếu chỗ, chuyển navigation sang dạng phù hợp với app đang có.
- Heading + mô tả + primary action cùng nhóm; action phụ cạnh đối tượng, không lặp lại CTA ở nhiều vị trí.
- Mỗi vùng thao tác một primary button; primary là hành động chính, secondary là lựa chọn thay thế, tertiary là ít nổi bật; destructive chỉ cho thao tác có hậu quả.

### List toolbar: search + filter
- Tabs là điều hướng trạng thái, không phải filter chung; luôn hiện và có tên, không lặp icon nếu label rõ.
- Dùng `ds-toolbar`, `ds-toolbar-search` (flex:1, min-width:0) và `ds-toolbar-actions`. Màn hình rộng được đặt cùng hàng; mật độ cao hoặc vùng hẹp tách tabs thành hàng riêng; mobile search full width. Không tạo width animation khi focus.
- Dùng `ExpandableSearchForm` (API cũ giữ nguyên; compactWidth là kích thước ổn định, expandedWidth không còn điều khiển độ rộng). Search có label truy cập được và nút Tìm/Enter. Hint opt-in, câu ngắn, không alert; nếu không có sự khác biệt đáng kể thì bỏ.
- Dùng `FilterPanel` cho bộ lọc nâng cao + sort. Khi nhiều field, dialog trên desktop và bottom-sheet trên mobile. Khi chỉ một lựa chọn nhanh, dropdown đơn có thể tốt hơn. Đếm **điều kiện khác mặc định** (không đếm tab hoặc query), áp dụng/đặt lại/hủy rõ ràng, luôn thấy điều kiện đang áp dụng hoặc khả năng xóa.
- Parent giữ applied và draft; mở = copy; reset chỉ về mặc định draft; hủy = không thay đổi applied; áp dụng = commit cùng transaction và về trang 1. Không đổi API, tiêu chí, thứ tự ưu tiên lâm sàng, hoặc tự tạo giá trị mặc định mới.
- Search history mang định danh cần được quản lý trong scope phiên/tài khoản; không thêm lịch sử mới mặc định, dùng chính sách đang có.

### Form, dialog
Field control luôn có label, ví dụ placeholder không phải label. Label sát control, không dùng card bao từng field. Với field liên quan đặt cạnh nhau chỉ nếu dễ hiểu; nếu nhiều trường thì dùng nhóm có heading. Chú thích yêu cầu đặt trước, lỗi ngay dưới field, summary ở đầu form chỉ khi nhiều lỗi. Không liệt kê độ dài điện thoại trong quá trình nhập. Validation blur/submit; sau khi lỗi thì cập nhật theo change phù hợp, không lọc ký tự nếu có thể làm mất nghĩa. Dữ liệu lâm sàng 0 khác thiếu. Giữ nguyên dữ liệu nhập khi lỗi mạng. Nhập số/Tel dùng inputmode và autocomplete theo ngữ nghĩa; không đặt maxlength hay quy tắc 10 chữ số toàn cục.

Dialog cho tác vụ ngắn có ràng buộc hoặc xác nhận, không nhồi trang chi tiết. Nội dung cuộn riêng, footer luôn tiếp cận; nút đóng có tên. Hủy, Esc, focus restoration theo Modal hiện có. Select và Dropdown dùng keyboard behavior hiện có; kiểm tra portal và focus trap khi lồng dialog.

### Table
- Header size 14/20, dữ liệu 14/20 mặc định, padding 12px dọc/16px ngang. Số liệu căn phải nếu so sánh. Dữ liệu định danh và trạng thái không bị lẫn.
- Không ép width/nowrap cho mọi cột; label dài có wrap, mã định danh và số liệu ngắn có thể nowrap. Giữ actions dễ tìm; khi ít không gian, menu ngữ cảnh cho action phụ.
- Với bảng phẳng `responsive-list`, container 54rem trở xuống hiện nhãn và hàng dạng record; mọi td dữ liệu có data-field. Không ẩn dữ liệu quan trọng khi thu nhỏ. Bảng phức tạp được cuộn ngang có chủ đích.
- Empty/no match/unauthorized/network error phải phân biệt; đưa hành động phù hợp, retry và giữ scope phép truy cập. Không ghi dữ liệu bệnh nhân vào log hoặc toast.

## 7. State matrix

| State | Quy ước |
|---|---|
| Default / Filled | Cùng kích thước, nền trắng, chữ dễ đọc |
| Hover | Thay đổi màu nền/viền nhẹ; không nâng card tĩnh |
| Focus | Một indicator rõ; search wrapper nhận outline cho input, button nội bộ có focus riêng |
| Selected | Màu nhấn + text hoặc indicator/tick, không chỉ màu |
| Error | Border đỏ + text cụ thể; khi focus vẫn outline focus, không thêm shadow đỏ |
| Disabled | Nền neutral, lý do thấy được ở ngữ cảnh; không bắt đoán |
| Readonly | Có thể focus/copy, phân biệt visually, không giả disabled |
| Loading | Giữ kích thước và nội dung hữu ích, aria-busy, ngăn submit lặp |
| Success | Phản hồi đúng phạm vi, chỉ xác nhận khi server thật sự thành công |
| Empty | Một câu và hành động tiếp theo, tránh illustration/nội dung thừa |

Focus ring 2px, offset 2px; trong toolbar/tab vùng cuộn dùng inset/outlines không bị clip. Keyboard navigation, semantic label và aria-describedby phải giữ nguyên. Kiểm tra contrast thực tế trên nền sử dụng, không suy luận từ palette. Không tuyên bố đáp ứng WCAG chỉ vì đã có token; dùng automated scan + kiểm thử thủ công.

## 8. Governance / Definition of Done

Trước khi thêm component: (1) kiểm tra component/shared pattern sẵn có; (2) chọn semantic token; (3) dùng spacing container; (4) kiểm thử trạng thái và viewport; (5) document exception có lý do. Không thay đổi API endpoint/HTTP methods, request/response, schema DB, quyền, clinical rules hoặc flash message bảo mật. Trong cải tiến y tế: an toàn > thẩm mỹ > mật độ.

PR phải có evidence checklist (AUDIT.md và REVIEW_CHECKLIST.md). Nếu skill/agent đề xuất đổi branding, cấp bậc lâm sàng hoặc nghiệp vụ, dừng ở đề xuất riêng cần phê duyệt. Chỉ merge sau khi chạy integration build, lint/typecheck/tests theo repo thật và kiểm thử browser.
