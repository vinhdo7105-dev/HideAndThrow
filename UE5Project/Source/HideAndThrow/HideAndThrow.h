#pragma once

#include "CoreMinimal.h"

DECLARE_LOG_CATEGORY_EXTERN(LogHideAndThrow, Log, All);

namespace HTConstants
{
	// Mirrors Shared/game_constants.json in Unreal Engine centimeters
	inline constexpr int32 MaxPlayers = 4;
	inline constexpr int32 TargetScore = 10;
	inline constexpr int32 MaxHealth = 3;
	inline constexpr int32 MaxRocks = 3;
	inline constexpr int32 StartingRocks = 1;

	inline constexpr float WalkSpeedCm = 640.0f;
	inline constexpr float CrouchSpeedCm = 350.0f;
	inline constexpr float ChargeMoveMultiplier = 0.68f;
	inline constexpr float JumpVelocityCm = 680.0f;
	inline constexpr float PeekOffsetCm = 58.0f;
	inline constexpr float PeekLeanDeg = 24.0f;

	inline constexpr float MaxChargeTimeSec = 0.85f;
	inline constexpr float FullChargeThreshold = 0.85f;
	inline constexpr float MinThrowSpeedCm = 1250.0f;
	inline constexpr float MaxThrowSpeedCm = 2650.0f;
	inline constexpr float ThrowGravityCm = 1600.0f;
	inline constexpr float ThrowCooldownSec = 0.32f;
	inline constexpr float RespawnDelaySec = 3.0f;
	inline constexpr float SpawnProtectionSec = 1.2f;
}
