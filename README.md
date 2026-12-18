# Hide & Throw

Game đấu trường 3D nấp & ném đá 4 người chơi (**Free-For-All + AI Bot**), gồm bản chơi thử **Three.js + Server Online 4 người** và mã nguồn **C++ Unreal Engine 5**.

A 4-player 3D arena hide-and-throw rock combat game featuring a playable **Three.js + 4P online prototype** and an **Unreal Engine 5 C++ project**.

---

## Cấu trúc thư mục / Repository Structure

- **`PlayablePrototype/`**: Bản chơi thử 3D bằng Three.js, launcher ứng dụng Desktop và server WebSocket Python không phụ thuộc thư viện ngoài (`online_server.py`). Xem hướng dẫn chi tiết tại [PlayablePrototype/README_ONLINE.md](PlayablePrototype/README_ONLINE.md).
- **`Shared/`**: Cấu hình bố cục đấu trường (`arena_layout.json`) và hằng số gameplay (`game_constants.json`) dùng chung cho cả bản PlayablePrototype và UE5Project.
- **`UE5Project/`**: Project C++ Unreal Engine 5.4/5.5 (`HideAndThrow.uproject`, `Source/`, `Config/`) kèm script tự dựng Map & Material (`Scripts/build_ue5_project.py`). Xem hướng dẫn tại [UE5Project/README_UE5_SETUP.md](UE5Project/README_UE5_SETUP.md).

---

## Chạy nhanh / Quick Start

### 1. Chơi thử & Host Server Online (Three.js + Python)
Chạy trực tiếp server (không cần cài `pip` ngoài):

```bash
python PlayablePrototype/online_server.py
```

Hoặc trên Windows, xem các script khởi chạy và hướng dẫn chơi LAN / Internet tại [PlayablePrototype/README_ONLINE.md](PlayablePrototype/README_ONLINE.md).

### 2. Mở Project Unreal Engine 5 (UE 5.4 / 5.5)
1. Mở `UE5Project/HideAndThrow.uproject` (đảm bảo có Visual Studio 2022 với workload *Game development with C++*).
2. Trong Unreal Editor, chạy **Tools → Execute Python Script...** và chọn `UE5Project/Scripts/build_ue5_project.py` để tự dựng map và material.
3. Nhấn **Play** để test ngay cùng Bot AI hoặc Multiplayer. Xem chi tiết tại [UE5Project/README_UE5_SETUP.md](UE5Project/README_UE5_SETUP.md).
