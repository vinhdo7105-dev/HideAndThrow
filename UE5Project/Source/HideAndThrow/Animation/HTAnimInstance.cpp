#include "Animation/HTAnimInstance.h"
#include "Character/HTCharacter.h"
#include "GameFramework/CharacterMovementComponent.h"

void UHTAnimInstance::NativeInitializeAnimation()
{
	Super::NativeInitializeAnimation();
	OwningHTCharacter = Cast<AHTCharacter>(TryGetPawnOwner());
}

void UHTAnimInstance::NativeUpdateAnimation(float DeltaSeconds)
{
	Super::NativeUpdateAnimation(DeltaSeconds);

	if (!OwningHTCharacter)
	{
		OwningHTCharacter = Cast<AHTCharacter>(TryGetPawnOwner());
	}
	if (!OwningHTCharacter || DeltaSeconds <= KINDA_SMALL_NUMBER)
	{
		return;
	}

	const FVector Velocity = OwningHTCharacter->GetVelocity();
	const FVector HorizontalVel(Velocity.X, Velocity.Y, 0.0f);
	GroundSpeed = HorizontalVel.Size();

	if (const UCharacterMovementComponent* MoveComp = OwningHTCharacter->GetCharacterMovement())
	{
		bIsInAir = MoveComp->IsFalling();
		bIsCrouching = MoveComp->IsCrouching();
	}

	// Compute local movement direction for snappy 8-way blendspace
	if (GroundSpeed > 10.0f)
	{
		const FRotator VelRot = HorizontalVel.Rotation();
		const FRotator ActorRot = OwningHTCharacter->GetActorRotation();
		MoveDirectionDeg = FMath::FindDeltaAngleDegrees(ActorRot.Yaw, VelRot.Yaw);
	}
	else
	{
		MoveDirectionDeg = 0.0f;
	}

	// Compute snappy acceleration-driven procedural lean (just volleyball feel)
	const FVector Accel = (HorizontalVel - PreviousVelocity) / FMath::Max(DeltaSeconds, 0.008f);
	PreviousVelocity = HorizontalVel;

	const FVector LocalAccel = OwningHTCharacter->GetActorTransform().InverseTransformVectorNoScale(Accel);
	const float TargetLeanPitch = FMath::Clamp(LocalAccel.X * 0.0065f, -14.0f, 14.0f);
	const float TargetLeanRoll = FMath::Clamp(LocalAccel.Y * 0.008f, -16.0f, 16.0f);

	MoveLeanPitch = FMath::FInterpTo(MoveLeanPitch, TargetLeanPitch, DeltaSeconds, 14.0f);
	MoveLeanRoll = FMath::FInterpTo(MoveLeanRoll, TargetLeanRoll, DeltaSeconds, 14.0f);

	// Sync procedural combat & peek signals from character
	PeekLeanAlpha = OwningHTCharacter->GetSmoothedPeekAlpha();
	ThrowChargeAlpha = OwningHTCharacter->GetThrowChargeAlpha();
	ThrowReleasePulse = OwningHTCharacter->GetThrowReleasePulse();
	SquashStretchZ = OwningHTCharacter->GetSquashStretchZ();

	const FRotator ControlRot = OwningHTCharacter->GetBaseAimRotation();
	const FRotator DeltaAim = (ControlRot - OwningHTCharacter->GetActorRotation()).GetNormalized();
	AimPitch = FMath::Clamp(DeltaAim.Pitch, -55.0f, 55.0f);
	AimYaw = FMath::Clamp(DeltaAim.Yaw, -70.0f, 70.0f);

	const FVector EyeLoc = OwningHTCharacter->GetPawnViewLocation();
	const FVector AimDir = ControlRot.Vector();
	LookAtLocation = EyeLoc + AimDir * 600.0f;
	RightHandIKTarget = OwningHTCharacter->GetThrowMuzzleLocation() + AimDir * 120.0f;
}
