# KHO TÀI LIỆU XEM ONLINE – Hướng dẫn cài đặt

Trang cho người xem đọc tài liệu Drive của cô dạng từng trang ảnh: **không có nút tải về, không có link Drive, không in, không chuột phải**, mỗi trang có dấu chìm tên người xem + msminhthu.com. Ai vào xem cũng phải có **mã truy cập** do cô cấp.

## Cách hoạt động
- File trên Drive vẫn để **riêng tư** (không bật "Bất kỳ ai có đường liên kết"). Chỉ máy chủ Apps Script (chạy bằng tài khoản cô) đọc được.
- Mỗi **thư mục con** trong thư mục gốc = **1 gói tài liệu**. Trong gói có thể có thư mục con nữa.
- Xem được: PDF, Google Docs/Slides/Sheets, Word (.docx/.doc), PowerPoint (.pptx/.ppt). Word/PPT được tự chuyển sang PDF lần đầu mở (chậm hơn vài giây), lần sau mở nhanh.
- Tên file/thư mục bắt đầu bằng dấu `_` sẽ bị ẩn.

## Bước 1 – Tạo máy chủ (làm 1 lần, ~10 phút)
1. Vào https://script.google.com → **Dự án mới**. Đặt tên "Kho tài liệu xem online".
2. Xoá nội dung `Mã.gs`, dán toàn bộ file `apps-script/xem-tai-lieu.gs`.
3. Bấm ⚙️ **Cài đặt dự án** → tích **"Hiển thị tệp kê khai appsscript.json"**. Quay lại Trình chỉnh sửa, mở `appsscript.json`, dán đè nội dung file `apps-script/appsscript.json`.
4. Chọn hàm **caiDatLanDau** → **Chạy** → cấp quyền (Nâng cao → Đi tới dự án → Cho phép).
   Xem **Nhật ký thực thi**: có 2 link — thư mục **KHO TÀI LIỆU XEM ONLINE** và bảng tính **QUYỀN XEM TÀI LIỆU**.
5. **Triển khai → Tùy chọn triển khai mới → Ứng dụng web**: Thực thi với tư cách **Tôi**, Ai có quyền truy cập **Bất kỳ ai** → Triển khai → chép link `…/exec`.
6. Gửi link `…/exec` cho Claude để gắn vào trang (dòng `API_URL` trong `app.js`).

## Bước 2 – Bỏ tài liệu vào
- Trong thư mục **KHO TÀI LIỆU XEM ONLINE**, tạo thư mục con cho từng gói, ví dụ `BỘ TEST GK1 – GLOBAL 11`, rồi kéo file vào. Không cần chia sẻ gì thêm.

## Bước 3 – Cấp mã cho người xem (bảng tính QUYỀN XEM TÀI LIỆU, trang QuyenXem)
| Mã truy cập | Họ tên | Gói được xem | Hạn dùng | Ghi chú |
|---|---|---|---|---|
| lan11a | Nguyễn Lan | BỘ TEST GK1 – GLOBAL 11 | 30/06/2027 | |
| gvhuong | Cô Hương | BỘ TEST GK1 – GLOBAL 11, ĐỀ THI THỬ THPT 2027 | | đã chuyển khoản |
| thu123 | Ms. Minh Thư | * | | |

- **Gói được xem**: gõ đúng tên thư mục gói (không phân biệt hoa thường, có dấu hay không đều được), nhiều gói cách bằng dấu phẩy; `*` = tất cả gói.
- **Hạn dùng** để trống = không hạn. Hết hạn thì người xem không đăng nhập được.
- Muốn khoá ai: xoá dòng hoặc đổi mã. (Người đang xem sẽ bị thoát khi hết phiên, tối đa 6 giờ.)
- Mỗi mã chỉ xem **1 máy cùng lúc**: đăng nhập máy mới thì máy cũ bị thoát → hạn chế chia sẻ mã. Muốn bỏ: sửa `MOT_MAY: false` trong Apps Script rồi triển khai lại.
- Trang **NhatKy** ghi lại ai đăng nhập, ai mở file nào, lúc nào.

## Sửa Apps Script sau này
Sửa code xong phải **Triển khai → Quản lý các bản triển khai → ✏️ → Phiên bản: Phiên bản mới → Triển khai** (giữ nguyên link `/exec`).

## Giới hạn cần biết (nói thật)
- Không web nào chặn được **chụp màn hình** hay người rành kỹ thuật cố trích dữ liệu. Trang này chặn mọi cách tải thông thường, và dấu chìm tên người xem giúp truy ra ai làm lộ.
- File PDF > 40 MB nên tách nhỏ (mở sẽ chậm trên điện thoại).
