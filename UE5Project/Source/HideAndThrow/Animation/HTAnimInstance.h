#pragma once

#include "CoreMinimal.h"
#include "Animation/AnimInstance.h"
#include "HTAnimInstance.generated.h"

class AHTCharacter;

/**
 * Drives the just volleyball-inspired hybrid animation pipeline:
 * 60 FPS snappy keyframe locomotion + real-time procedural lean, peek,
 * look-at, squash & stretch, and throwing hand IK targets for Control Rig / AnimGraph.
 */
UCLASS()
class HIDEANDTHROW_API UHTAnimInstance : public UAnimInstance
{
	GENERATED_BODY()

public:
	virtual void NativeInitializeAnimation() override;
	virtual void NativeUpdateAnimation(float DeltaSeconds) override;

	UPROPERTY(BlueprintReadOnly, Category = "HideAndThrow|Locomotion")
	float GroundSpeed = 0.0f;

	UPROPERTY(BlueprintReadOnly, Category = "HideAndThrow|Locomotion")
	float MoveDirectionDeg = 0.0f;

	UPROPERTY(BlueprintReadOnly, Category = "HideAndThrow|Locomotion")
	bool bIsCrouching = false;

	UPROPERTY(BlueprintReadOnly, Category = "HideAndThrow|Locomotion")
	bool bIsInAir = false;

	UPROPERTY(BlueprintReadOnly, Category = "HideAndThrow|Procedural")
	float PeekLeanAlpha = 0.0f;

	UPROPERTY(BlueprintReadOnly, Category = "HideAndThrow|Procedural")
	float MoveLeanPitch = 0.0f;

	UPROPERTY(BlueprintReadOnly, Category = "HideAndThrow|Procedural")
	float MoveLeanRoll = 0.0f;

	UPROPERTY(BlueprintReadOnly, Category = "HideAndThrow|Procedural")
	float AimPitch = 0.0f;

	UPROPERTY(BlueprintReadOnly, Category = "HideAndThrow|Procedural")
	float AimYaw = 0.0f;

	UPROPERTY(BlueprintReadOnly, Category = "HideAndThrow|Combat")
	float ThrowChargeAlpha = 0.0f;

	UPROPERTY(BlueprintReadOnly, Category = "HideAndThrow|Combat")
	float ThrowReleasePulse = 0.0f;

	UPROPERTY(BlueprintReadOnly, Category = "HideAndThrow|Procedural")
	FVector RightHandIKTarget = FVector::ZeroVector;

	UPROPERTY(BlueprintReadOnly, Category = "HideAndThrow|Procedural")
	FVector LookAtLocation = FVector::ZeroVector;

	UPROPERTY(BlueprintReadOnly, Category = "HideAndThrow|Procedural")
	float SquashStretchZ = 1.0f;

protected:
	UPROPERTY(Transient)
	TObjectPtr<AHTCharacter> OwningHTCharacter = nullptr;

	FVector PreviousVelocity = FVector::ZeroVector;
};
