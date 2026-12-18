#pragma once

#include "CoreMinimal.h"
#include "AIController.h"
#include "HTAIController.generated.h"

class AHTCharacter;
class AHTRockPickup;

UENUM()
enum class EHTBotState : uint8
{
	SeekRocks,
	TakeCover,
	PeekAndThrow,
	Reposition
};

UCLASS()
class HIDEANDTHROW_API AHTAIController : public AAIController
{
	GENERATED_BODY()

public:
	AHTAIController();

	virtual void Tick(float DeltaSeconds) override;

protected:
	AHTCharacter* FindBestEnemy(const AHTCharacter* SelfChar) const;
	AHTRockPickup* FindBestRockPile(const AHTCharacter* SelfChar) const;
	bool HasLineOfSightTo(const AHTCharacter* SelfChar, const AHTCharacter* TargetChar) const;
	bool ComputeBallisticDirection(const FVector& Start, const FVector& TargetPos, const FVector& TargetVel, float ThrowSpeed, FVector& OutDir) const;
	FVector FindTacticalCoverPoint(const AHTCharacter* SelfChar, const AHTCharacter* ThreatChar) const;

	EHTBotState CurrentState = EHTBotState::SeekRocks;
	float DecisionTimer = 0.0f;
	float AimChargeTimer = 0.0f;
	float DesiredChargeTime = 0.55f;
	float PeekDirection = 1.0f;
	FVector CurrentMoveGoal = FVector::ZeroVector;
};
