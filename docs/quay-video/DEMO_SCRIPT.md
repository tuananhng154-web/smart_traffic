# KỊCH BẢN DEMO

Smart Traffic · Nhóm 02 · Học phần IT4735

Tab **Demo** trên web chạy 7 kịch bản nối tiếp nhau, tổng cộng khoảng 2 phút. Mỗi câu thuyết minh chỉ hiện ra sau khi dữ liệu từ thiết bị xác nhận sự việc đã xảy ra, nên danh sách "Đạt" cũng là kết quả nghiệm thu trực tiếp.

![Màn hình Demo](../images/demo_run.png)

## 1. Chọn cách chạy

| | Thiết bị giả lập | Wokwi |
|---|---|---|
| Khi nào dùng | Chắc chắn nhất, không cần Internet | Muốn cho xem mạch điện và firmware thật |
| Ai tạo xe, quẹt thẻ | Web tự làm | Người demo gạt công tắc, bấm nút theo dòng chữ vàng trên web |
| Lệnh chạy | `npm.cmd start` | `npm.cmd run wokwi` |
| Địa chỉ | http://127.0.0.1:3000/#demo | http://127.0.0.1:3001/#demo |

Cả hai lệnh chạy trong thư mục `smart_traffic\webapp`, mỗi lệnh một cửa sổ PowerShell. Có thể mở **cả hai cùng lúc**: demo bằng Wokwi, nếu mạng trục trặc thì chuyển sang tab giả lập.

> Dùng `127.0.0.1`, không dùng `localhost`: nếu máy đang chạy một web khác cũng ở cổng 3000 thì `localhost` có thể mở nhầm web đó.

## 2. Chuẩn bị (5 phút trước giờ trình bày)

1. Cắm sạc máy tính. Máy hết pin sẽ tự ngủ, khi đó web và Wokwi đều dừng.
2. Mở web ở tab Demo. Góc phải trên phải có hai chấm xanh **Server** và **Thiết bị**.
3. Bấm thử kịch bản 1 một lần.

Nếu demo bằng Wokwi, làm thêm trước bước 2:

- Mở Wokwi, bấm **Play**, đợi Serial Monitor hiện `[MQTT] Ket noi thanh cong!`.
- Gạt cả 3 công tắc IR sang **phải** (không có xe).
- Đặt cửa sổ Wokwi và cửa sổ web cạnh nhau. Trình duyệt làm chậm tab bị che khuất, nên không để Wokwi chìm phía sau.

## 3. Bảy kịch bản

Cột "Thao tác trên Wokwi" chỉ dành cho người demo bằng Wokwi. Với thiết bị giả lập, chỉ cần bấm **Chạy tất cả** rồi nói.

| # | Kịch bản | Thao tác trên Wokwi | Người xem thấy | Gợi ý lời nói |
|---|---|---|---|---|
| 1 | Chu kỳ đèn khi đường vắng | Không cần, nếu cả 3 công tắc đã ở bên phải | A xanh 12 giây → vàng 3 giây → B xanh 12 giây. Bảng số chỉ sáng khi còn 8 giây | "Đường vắng, đèn chạy chu kỳ cố định 30 giây." |
| 2 | Làn A đông, thêm giờ xanh | IR1, IR2 sang trái. Sau khi web báo 18 giây: gạt lại sang phải | Xe xanh dương xếp hàng ở làn A. Pha đèn ghi "Làn A xanh (+6 giây)" | "Hàng xe làn A dài 32 cm, làn B trống. Cứ hơn 5 cm được thêm 1 giây, tối đa 6 giây." |
| 3 | Cả hai làn cùng tắc | Cả 3 công tắc sang trái. Bấm vào cảm biến siêu âm, kéo về 3 cm | Cảnh báo "Cả hai làn đang ùn tắc". Pha tiếp theo vẫn 12 giây, không cộng | "Hai làn đông như nhau thì không ưu tiên bên nào, để không làn nào phải chờ mãi." |
| 4 | Nhường đường xe 115 | Cả 3 công tắc sang phải. **Ngay khi làn B vừa xanh**, bấm nút xanh dương `115 den`. Khi web báo "đồng hồ dừng đếm", bấm nút xanh lá `115 qua` | Đèn đỏ làn A rút còn 8 giây, sau đó giữ xanh tới khi xe qua, rồi đếm lại từ 3 giây | "RFID đầu đường nhận ra xe cứu thương. RFID ở vạch dừng xác nhận xe đã qua." |
| 5 | Xe vượt đèn đỏ | Khi làn A đỏ, bấm nút đỏ `Xe thuong` | Xe đỏ có gắn biển số chạy qua vạch. Web báo số bản ghi vừa lưu | "Hệ thống đọc biển số qua thẻ RFID và lưu ngay vào cơ sở dữ liệu." |
| 6 | Điều khiển từ xa | Không cần, web tự gửi lệnh | Nháy vàng → giữ xanh làn B → vàng 3 giây → xanh làn A. Đèn trên Wokwi đổi theo | "Web gửi lệnh qua MQTT. Khi trở về tự động, đèn luôn qua đủ 3 giây vàng." |
| 7 | Xem lại lịch sử | Không cần | Web tự mở mục Lịch sử: biểu đồ 5 phút qua, rồi nhật ký vi phạm vừa ghi | "Mọi số đo vừa rồi đều đã lưu và tải được ra CSV." |

![Web hướng dẫn thao tác trên Wokwi](../images/demo_wokwi.png)

## 4. Điều khiển trong lúc chạy

| Nút | Tác dụng |
|---|---|
| Chạy tất cả | Chạy cả 7 kịch bản từ đầu |
| Bấm vào tên kịch bản | Chỉ chạy kịch bản đó |
| Tạm dừng / Chạy tiếp | Giữ nguyên câu thuyết minh để nói thêm. Đèn vẫn chạy bình thường |
| Bước tiếp | Đang đọc: sang bước sau ngay. Đang chờ: bỏ qua bước đó |
| Dừng | Kết thúc, đưa thiết bị về chế độ tự động |

Kết quả từng kịch bản: **Đạt** (mọi bước đều được dữ liệu xác nhận), **Bỏ qua** (có bước bị bấm Bước tiếp), **Chưa đạt** (thiết bị giả lập không phản ứng sau 45 giây).

## 5. Xử lý sự cố

| Hiện tượng | Cách xử lý |
|---|---|
| Web báo "Không nhận được dữ liệu từ Wokwi" | Bấm Play trên Wokwi và để cửa sổ đó luôn hiện. Có dữ liệu lại thì kịch bản tự chạy tiếp |
| Bấm `115 den` muộn, không thấy đèn đỏ rút ngắn | Bình thường: đèn đỏ còn từ 8 giây trở xuống thì hệ thống đếm tiếp. Chạy lại kịch bản 4 nếu muốn cho xem cảnh rút ngắn |
| Quên bấm `115 qua` | Sau 25 giây hệ thống tự kết thúc ưu tiên. Đây cũng là một tính năng an toàn có thể giới thiệu |
| Làn B luôn báo "Tắc dài" dù siêu âm để xa | Dán lại `wokwi/web/sketch.ino` bản mới vào Wokwi. Bản cũ đọc siêu âm sai trên Wokwi, luôn báo khoảng 1 cm |
| Mất Internet | Chuyển sang tab giả lập http://127.0.0.1:3000/#demo |
| Trang mở ra trống hoặc không có tab Demo | Server đang chạy bản cũ. Bấm Ctrl+C trong cửa sổ PowerShell rồi chạy lại lệnh |

## 6. Khi có mạch thật

Kịch bản dùng được với mạch thật, web tự đổi hướng dẫn sang xếp xe và quẹt thẻ.

1. Đặt `MQTT_BASE_TOPIC` trong `webapp/mach_that.env` trùng với `CFG_MQTT_BASE_TOPIC` trong `include/config.h`. Topic không được chứa chữ `wokwi`, vì web dựa vào chữ đó để chọn lời hướng dẫn.
2. Trong thư mục `smart_traffic\webapp`, chạy `npm.cmd run real` rồi mở http://127.0.0.1:3002/#demo.

## 7. Kiểm chứng

- `npm.cmd test` chạy thử từng kịch bản ở nhiều thời điểm khác nhau trong chu kỳ đèn, với người thao tác nhanh và chậm, và kiểm tra mỗi câu thuyết minh có khớp với trạng thái đèn lúc đó hay không.
- Đã chạy trọn 7 kịch bản trên trình duyệt với thiết bị giả lập, và với một thiết bị đóng vai Wokwi nối qua broker ngoài.
- Chưa chạy trọn 7 kịch bản trên wokwi.com và trên mạch thật.
