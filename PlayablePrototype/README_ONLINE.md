# Hide & Throw — Hướng dẫn chơi App Desktop & Online (Tối đa 4 người)

## 1. Chơi như App Desktop ngay trên máy
- Nhấp đúp shortcut **`Hide & Throw.lnk`** ở thư mục gốc `HideAndThrow\` (bạn có thể copy/kéo shortcut này ra **Desktop** hoặc ghim vào Taskbar).
- Hoặc chạy **`PlayablePrototype\Run_HideAndThrow_App.vbs`**.
- Cửa sổ game mở độc lập không thanh địa chỉ/tab trình duyệt, **không hiện cửa sổ CMD đen**, nhấn **`F11`** để bật/tắt Toàn màn hình (Fullscreen). Khi đóng cửa sổ game, server ngầm tự tắt theo.

---

## 2. Chơi Online tối đa 4 người

### Cách A: Chơi cùng mạng LAN / Wi-Fi / Quán Net
1. Mở game (hoặc chạy `PlayablePrototype\Host_Online_Server.bat`).
2. Vào tab **Chơi Online (Tối đa 4P)** → bấm **COPY LINK MỜI BẠN** (link tự điền sẵn địa chỉ LAN IP của máy bạn, ví dụ `http://192.168.12.17:8765/?room=SOLO`).
3. Gửi link đó cho tối đa 3 người bạn cùng mạng → bạn bè mở link và bấm **VÀO PHÒNG ONLINE** là vào chung phòng ngay.

### Cách B: Chơi qua Internet với bạn ở xa (không cần mở port Router)
1. Nhấp đúp **`PlayablePrototype\Share_Internet_Tunnel.bat`**.
2. Chờ vài giây sẽ hiện ra một link công khai dạng `https://xxxxx.lhr.life` (tự hỗ trợ cả `https://` lẫn `wss://` WebSocket).
3. Mở link đó trên máy bạn hoặc vào tab **Chơi Online**, nhập địa chỉ `https://xxxxx.lhr.life` vào ô **Địa chỉ Server**, bấm **COPY LINK MỜI BẠN** gửi cho bạn bè ở xa là chơi được tối đa 4 người ngay!

### Cách C: Đưa lên Cloud miễn phí 24/7 (Render / Railway / Fly.io)
Toàn bộ server nằm gọn trong 1 file Python chuẩn `PlayablePrototype/online_server.py` (không cần cài thư viện `pip` ngoài), tự nhận biến môi trường `PORT`. Bạn chỉ cần đẩy thư mục `Shared/` + `PlayablePrototype/` lên host Python chạy lệnh:
```bash
python PlayablePrototype/online_server.py
```
