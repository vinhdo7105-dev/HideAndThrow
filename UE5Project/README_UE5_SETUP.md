# Hide & Throw — Hướng dẫn mở và dựng Project trên Unreal Engine 5 (UE 5.4 / 5.5)

Project này được thiết kế theo phong cách **art tối giản sạch + animation 60 FPS kết hợp procedural** (lấy cảm hứng từ *just volleyball*) và bố cục đấu trường **CS Solo đối xứng 4 người chơi** (Free-For-All + AI Bot).

---

## 1. Yêu cầu môi trường trên máy mở UE5
- **Unreal Engine 5.4** hoặc **5.5** (cài từ Epic Games Launcher).
- **Visual Studio 2022** (chọn workload **Game development with C++** + Windows 10/11 SDK).

---

## 2. Các bước mở & dựng map tự động (4 bước)

1. **Sao chép nguyên thư mục cha `HideAndThrow/`** (bao gồm cả `Shared/` và `UE5Project/` để giữ đúng đường dẫn tới `arena_layout.json` và `game_constants.json`).
2. **Mở `UE5Project/HideAndThrow.uproject`:**
   - Nhấp đúp file `.uproject` (hoặc chuột phải → *Generate Visual Studio project files* → mở `.sln` và nhấn **Build** trong Visual Studio).
   - Nếu UE5 hỏi *"Would you like to rebuild HideAndThrow?"*, chọn **Yes**.
3. **Chạy script tự dựng Map & Material stylized:**
   - Trong Unreal Editor, vào menu **Tools → Execute Python Script...**
   - Chọn file `UE5Project/Scripts/build_ue5_project.py`.
   - Script sẽ tự tạo:
     - Material stylized sạch + Fresnel Rim (`/Game/Materials/M_StylizedClean`) và toàn bộ bảng màu vật liệu.
     - Map đấu hoàn chỉnh `/Game/Maps/L_ArenaSolo` (25 vật cản nấp cao/thấp, 4 góc `PlayerStart`, 10 bãi đá `AHTRockPickup`, ánh sáng sạch khóa Exposure/tắt Motion Blur, và `NavMeshBoundsVolume` cho Bot AI).
4. **Nhấn Play (PIE) để chơi ngay:**
   - **Test 1 người + 3 Bot AI:** Nhấn **Play** trực tiếp (`AHTGameMode` tự điền 3 Bot AI có chiến thuật nhặt đá, tìm vật cản nấp và lấp ló ném đá).
   - **Test Multiplayer tối đa 4 người:** Nhấp dấu `...` bên cạnh nút Play → đặt **Number of Players = 4**, **Net Mode = Play As Listen Server** → nhấn **Play**.

---

## 3. Điều khiển mặc định
| Phím | Chức năng |
|---|---|
| `W / A / S / D` | Di chuyển |
| `Space` | Nhảy (kèm co giãn *squash & stretch*) |
| `C` (bật/tắt) hoặc giữ `Left Ctrl` | Cúi nấp kín sau thùng/tường thấp |
| `Q / E` | Nghiêng người lấp ló (*Peek*) trái/phải đồng bộ camera |
| `V` | Đổi vai camera TPS (trái / phải) |
| Giữ `Chuột trái (LMB)` → Thả | Gồng lực ném đá (hiện vạch cong quỹ đạo 3D + vòng điểm rơi) → Ném |
| `Chuột phải (RMB)` | Hủy gồng ném |
| `F` | Nhặt đá nhanh (cũng tự động nhặt khi đi qua bãi đá) |
| `R` | Chơi lại ván mới |

---

## 4. Nâng cấp lên SkeletalMesh Blender + Control Rig sau này
Hiện `AHTCharacter` đã tích hợp sẵn bộ **nhân vật Mii-like procedural** để chơi được ngay không cần asset ngoài. Khi bạn làm xong model nhân vật thấp đa giác ở Blender:
1. Import SkeletalMesh (rig xương chuẩn hoặc đơn giản gồm `pelvis`, `spine`, `head`, `arm_l/r`, `hand_r`, `leg_l/r`) và các anim keyframe 60 FPS (Idle, Run, Crouch, Jump, Throw).
2. Tạo Animation Blueprint kế thừa từ lớp C++ **`UHTAnimInstance`** (`Source/HideAndThrow/Animation/HTAnimInstance.h`).
3. Nối các biến procedural đã tính sẵn trong **AnimGraph**:
   - `GroundSpeed`, `MoveDirectionDeg`, `bIsCrouching`, `bIsInAir` → vào **State Machine / BlendSpace 2D** (để Blend Time `0.06s` cho cảm giác *snappy*).
   - `MoveLeanPitch`, `MoveLeanRoll`, `PeekLeanAlpha` → đưa vào **Transform (Modify) Bone** trên xương `spine_01`.
   - `LookAtLocation` → đưa vào node **Look At** cho xương `head`.
   - `RightHandIKTarget`, `ThrowChargeAlpha`, `ThrowReleasePulse` → đưa vào **Layered Blend per Bone** + **Two Bone IK** / **Control Rig** cho tay cầm đá.
   - `SquashStretchZ` → scale xương `root` theo trục Z (trục X/Y = `1 / sqrt(Z)`).
