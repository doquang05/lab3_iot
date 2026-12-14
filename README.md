# SmartFarm Lab 3.1 - Web App

## 1. Chạy ứng dụng
- Giải nén thư mục.
- Mở thư mục bằng VS Code.
- Mở `index.html` bằng Live Server (hoặc mở trực tiếp trên trình duyệt).
- Máy tính cần có Internet để tải MQTT.js từ CDN và kết nối HiveMQ.

## 2. Kết nối với ESP32
Web App dùng MQTT over WebSocket:
- URL: `ws://broker.hivemq.com:8000/mqtt`
- Topic gốc: `smartfarm/kma3f92d71`

ESP32 hiện tại dùng TCP `broker.hivemq.com:1883`. Hai đầu vẫn giao tiếp qua cùng broker.
**Quan trọng:** `TOPIC_ROOT` trong `app.js` phải giống hệt `TOPIC_ROOT` trong code ESP32.

## 3. Những chức năng
- Dashboard: nhiệt độ, độ ẩm không khí, độ ẩm đất, ánh sáng, mực nước, khoảng cách.
- Thiết bị: pump, fan, lamp, mist.
- Chế độ AUTO/MANUAL.
- Điều khiển servo mái che.
- Tưới theo thời gian: gửi `{"water":30}`; hủy bằng `{"water":0}`.
- Cấu hình ngưỡng: gửi `{"cfg":{...}}`.
- Cảnh báo và nhật ký từ topic event/online.

## 4. Lưu ý về logic ESP32 hiện tại
- Lệnh điều khiển thiết bị thủ công tự chuyển ESP32 sang MANUAL.
- Lệnh AUTO/MANUAL được xử lý bởi ESP32.
- Bơm bị khóa khi mực nước thấp hơn `tankMin`.
- Trình duyệt không kết nối trực tiếp TCP port 1883; nó dùng WebSocket port 8000.

## 5. Bảo mật
HiveMQ public broker là broker công cộng, topic có thể bị người khác đọc/ghi nếu biết tên. Chỉ dùng cho mô phỏng và demo. Không gửi dữ liệu riêng tư. Khi demo nhóm, đổi `TOPIC_ROOT` thành chuỗi riêng và cập nhật giống nhau trong cả `app.js` và sketch ESP32.
