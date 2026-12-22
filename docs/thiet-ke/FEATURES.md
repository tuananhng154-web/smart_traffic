# MÔ TẢ CHỨC NĂNG WEB DASHBOARD

Smart Traffic · Nhóm 02 · Học phần IT4735

Web giúp người điều phối **nhìn thấy** ngã tư, **điều khiển** đèn từ xa và **xem lại** dữ liệu đã lưu. Web có ba màn hình: **Giám sát**, **Demo** và **Lịch sử**.

## Khởi động

```powershell
cd smart_traffic\webapp
npm.cmd install     # chỉ cần lần đầu
npm.cmd start
```

Mở http://127.0.0.1:3000 (nên dùng địa chỉ này thay cho `localhost`, vì `localhost` có thể mở nhầm web khác trên máy cũng dùng cổng 3000). Mặc định hệ thống chạy với thiết bị giả lập nên không cần mạch. Cách nối Wokwi hoặc mạch thật nằm ở mục 6 của [SYSTEM_DESIGN.md](SYSTEM_DESIGN.md).

---

## A. Màn hình Giám sát

![Màn hình Giám sát](../images/dashboard_live.png)

### 1. Ngã tư 3D

Mô hình 3D của sa bàn, cập nhật theo dữ liệu thiết bị gửi về. Kéo chuột để xoay góc nhìn.

| Hình ảnh | Ý nghĩa | Dữ liệu dùng |
|---|---|---|
| Xe xanh dương / xe cam | Xe đang ở làn A / làn B, tối đa 4 xe mỗi làn | `queueACm`, `queueBCm` |
| Cột đèn và số bên trên | Màu đèn, số giây còn lại (chỉ hiện khi ≤ 8 giây) | `aRed`…`bGreen`, `dispA`, `dispB` |
| Tia IR1, IR2, IR3, Siêu âm chuyển vàng | Cảm biến đang phát hiện xe | `irA1`, `irA2`, `irB`, `usDistBCm` |
| Xe trắng chớp đèn, nhãn "XE 115" | Xe ưu tiên đang đến | `emergencyActive` |
| Xe đỏ có biển số | Xe vừa vượt đèn đỏ | Sự kiện `VIOLATION` |

**Quy tắc hiển thị xe**
1. Cảm biến báo có xe → xe xuất hiện ở đầu đường và chạy tới xếp sau vạch dừng. Cứ khoảng 8 cm hàng chờ tương ứng một xe.
2. Đèn xanh → xe đầu hàng lần lượt chạy qua ngã tư. Nếu cảm biến vẫn báo có xe, xe mới tiếp tục vào hàng.
3. Cảm biến hết báo xe → xe biến mất khỏi làn.

> Hình 3D là **minh họa dựng lại từ cảm biến**, không phải camera. Cảm biến chỉ cho biết độ dài hàng xe, nên số xe, màu sơn và tốc độ là ước lượng.

![Xe vượt đèn đỏ](../images/dashboard_violation.png)

### 2. Pha đèn hiện tại
Đồng hồ cung tròn cho biết pha đang chạy và số giây còn lại. Cung màu xanh hoặc vàng theo đèn. Nếu pha được thêm giờ vì đông xe, tên pha ghi kèm, ví dụ "Làn A xanh (+6 giây)". Khi giữ xanh cố định, nháy vàng ban đêm hoặc chờ xe 115, đồng hồ hiện dấu "–" vì không đếm ngược.

### 3. Chế độ điều khiển

| Nút | Tác dụng |
|---|---|
| Tự động | Đèn chạy theo chu kỳ và mật độ xe. Nếu làn B đang xanh, đèn qua vàng 3 giây rồi mới đổi |
| Ban đêm | Cả hai làn nháy vàng |
| Xanh làn A / Xanh làn B | Giữ xanh cố định một làn cho tới khi chọn chế độ khác |

Nút sáng là chế độ thiết bị đang thực sự chạy, không chỉ là nút vừa bấm.

### 4. Giả lập giao thông
Thẻ này chỉ hiện khi dùng thiết bị giả lập.

| Thao tác | Tác dụng |
|---|---|
| Công tắc Tự động | Bật: lượng xe thay đổi ngẫu nhiên. Tắt: tự chọn bằng tay |
| Làn A, làn B: Trống / Vừa / Tắc | Đặt giá trị cảm biến của làn đó và tắt Tự động |
| Xe vượt đèn đỏ | Tạo một vi phạm. Chỉ bấm được khi làn A đang đỏ, và chỉ được ghi nhận khi đèn đã đỏ ít nhất 0,5 giây |
| Gọi xe 115 / Xe 115 đã qua | Bấm lần một: xe đến. Bấm lần hai: xe đã qua. Sau 25 giây hệ thống tự kết thúc |

### 5. Hàng xe làn A, làn B
Độ dài hàng xe (0–35 cm) trên thang màu, kèm mức đánh giá bằng chữ.

| Mức | Làn A | Làn B |
|---|---|---|
| Thông thoáng | 0 cm | 0 cm |
| Đông vừa | 22 cm | 6 đến dưới 29 cm |
| Tắc dài | 32 cm | từ 29 cm |

Làn A chỉ có ba giá trị vì đo bằng hai cảm biến IR. Làn B đo liên tục bằng siêu âm. Làn dài hơn làn kia từ 5 cm trở lên được cộng 1 giây xanh cho mỗi 5 cm, tối đa 6 giây.

### 6. Mật độ chung
Phần trăm lấp đầy của cả hai làn: `(hàng xe A + hàng xe B) / 70 cm`.

### 7. Vi phạm hôm nay
Số lần vượt đèn đỏ ở làn A tính từ 0 giờ và biển số gần nhất. Biển số tra từ thẻ RFID; xe 115 được miễn.

### 8. Xe ưu tiên hôm nay
Số lượt xe 115 đã qua (gồm cả lượt tự kết thúc sau 25 giây) và trạng thái có xe đang đến hay không.

### 9. Hoạt động gần đây
Bốn sự kiện mới nhất. Rê chuột lên một dòng để xem nội dung đầy đủ.

### 10. Trạng thái kết nối
Góc trên bên phải. **Server** đỏ: web mất kết nối server. **Thiết bị** đỏ: quá 6 giây không nhận được dữ liệu.

---

## B. Màn hình Lịch sử

![Màn hình Lịch sử](../images/dashboard_history.png)

### 11. Biểu đồ độ dài hàng xe
So sánh hai làn trong 5 phút, 15 phút, 1 giờ hoặc 24 giờ. Rê chuột để xem giá trị từng thời điểm. Đoạn đứt là lúc không có dữ liệu.

### 12. Nhật ký sự kiện
Lọc theo loại, tìm theo biển số hoặc nội dung. Bảng hiện tối đa 200 dòng mới nhất.

### 13. Tải dữ liệu CSV
Tải dữ liệu cảm biến hoặc nhật ký sự kiện, tối đa 5000 dòng mới nhất mỗi loại, mở được bằng Excel có dấu tiếng Việt.

### 14. Lưu trữ
Dữ liệu nằm trong thư mục `webapp/data`, không mất khi tắt web, tự xóa sau 7 ngày. Mỗi nguồn dữ liệu một tệp riêng: `traffic.db` (giả lập), `wokwi.db`, `mach_that.db`.

---

## C. Màn hình Demo

![Màn hình Demo](../images/demo_run.png)

### 15. Kịch bản demo
Bảy kịch bản trình diễn có thuyết minh, chạy nối tiếp khoảng 2 phút hoặc chạy riêng từng cái.

| Thành phần | Tác dụng |
|---|---|
| Danh sách kịch bản | Bấm một dòng để chạy riêng, bấm **Chạy tất cả** để chạy từ đầu. Mỗi dòng hiện kết quả Đạt, Bỏ qua hoặc Chưa đạt |
| Thanh thuyết minh dưới hình 3D | Câu giải thích việc đang diễn ra. Câu chỉ hiện sau khi dữ liệu thiết bị xác nhận |
| Dòng chữ vàng | Việc cần làm trên Wokwi hoặc mạch thật. Với thiết bị giả lập, web tự làm nên không có dòng này |
| Tạm dừng, Bước tiếp, Dừng | Điều khiển nhịp trình bày. Khi dừng, thiết bị trở về chế độ tự động |

Hướng dẫn trình bày, thao tác trên Wokwi và xử lý sự cố: [DEMO_SCRIPT.md](../quay-video/DEMO_SCRIPT.md).

---

## D. Giới hạn
- Chưa có đăng nhập, vì vậy server mặc định chỉ cho truy cập từ chính máy đang chạy.
- Phạt nguội và ưu tiên xe 115 chỉ áp dụng cho làn A.
- Cần trình duyệt hỗ trợ WebGL. Nếu không có, phần 3D hiện thông báo, các phần khác vẫn dùng được.
